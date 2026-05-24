import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { eq } from 'drizzle-orm';
import { getDb } from './db';
import { links } from './db/schema';

export interface Env {
  DB: D1Database;
  LINKS_KV: KVNamespace;
  ANALYTICS: AnalyticsEngineDataset;
  X_API_KEY: string;
  CF_ACCOUNT_ID?: string;
  CF_API_TOKEN?: string;
}

const app = new Hono<{ Bindings: Env }>();

// Enable CORS for dashboard interactions
app.use('/api/*', cors({
  origin: '*',
  allowHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  exposeHeaders: ['Content-Length'],
  maxAge: 600,
  credentials: true,
}));

// API Key Authentication Middleware for management routes
app.use('/api/*', async (c, next) => {
  if (c.req.method === 'OPTIONS') {
    return await next();
  }
  const apiKey = c.req.header('x-api-key');
  if (!apiKey || apiKey !== c.env.X_API_KEY) {
    return c.json({ error: 'Unauthorized: Invalid API Key' }, 401);
  }
  await next();
});

// 1. REDIRECT ROUTER (The Fast Path)
app.get('/:slug', async (c) => {
  const slug = c.req.param('slug');
  const env = c.env;

  // Skip favicon/API requests
  if (slug === 'favicon.ico' || slug.startsWith('api/')) {
    return c.text('Not Found', 404);
  }

  let destinationUrl: string | null = null;

  try {
    // Check KV Cache
    destinationUrl = await env.LINKS_KV.get(slug);

    if (!destinationUrl) {
      // Cache miss: query D1 database via Drizzle
      const db = getDb(env.DB);
      const results = await db
        .select()
        .from(links)
        .where(eq(links.id, slug))
        .where(eq(links.isActive, true))
        .limit(1);

      if (results.length > 0) {
        destinationUrl = results[0].destinationUrl;
        // Populate KV cache with 1 hour expiration
        await env.LINKS_KV.put(slug, destinationUrl, { expirationTtl: 3600 });
      }
    }
  } catch (error) {
    console.error('Error during lookup:', error);
  }

  if (destinationUrl) {
    // Record click log asynchronously to Analytics Engine
    try {
      if (env.ANALYTICS) {
        const country = c.req.raw.cf?.country || c.req.header('cf-ipcountry') || 'Unknown';
        const userAgent = c.req.header('user-agent') || 'Unknown';
        const referrer = c.req.header('referer') || c.req.header('referrer') || 'Direct';

        env.ANALYTICS.writeDataPoint({
          blobs: [slug, country, userAgent, referrer],
          doubles: [],
          indexes: [slug]
        });
      }
    } catch (e) {
      console.error('Failed logging to Analytics Engine:', e);
    }

    // Standard redirect
    return c.redirect(destinationUrl, 302);
  }

  return c.text('Short Link Not Found', 404);
});

// 2. MANAGEMENT API (The Control Path)

// List links
app.get('/api/links', async (c) => {
  try {
    const db = getDb(c.env.DB);
    const allLinks = await db.select().from(links).all();
    return c.json(allLinks);
  } catch (error: any) {
    return c.json({ error: error.message || 'Database error' }, 500);
  }
});

// Create/Update link
app.post('/api/links', async (c) => {
  try {
    const { slug, destinationUrl, title } = await c.req.json();

    if (!slug || !destinationUrl || !title) {
      return c.json({ error: 'Missing required fields: slug, destinationUrl, title' }, 400);
    }

    // Validate URL structure
    try {
      new URL(destinationUrl);
    } catch (e) {
      return c.json({ error: 'Invalid destination URL format' }, 400);
    }

    const db = getDb(c.env.DB);

    // Save to relational D1 Database
    await db
      .insert(links)
      .values({
        id: slug,
        destinationUrl,
        title,
        isActive: true
      })
      .onConflictDoUpdate({
        target: links.id,
        set: { destinationUrl, title, isActive: true }
      });

    // Write to KV Cache
    await c.env.LINKS_KV.put(slug, destinationUrl, { expirationTtl: 3600 });

    return c.json({ success: true, link: { id: slug, destinationUrl, title } });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to create link' }, 500);
  }
});

// Delete link
app.delete('/api/links/:slug', async (c) => {
  try {
    const slug = c.req.param('slug');
    const db = getDb(c.env.DB);

    // Delete from D1 Database
    await db.delete(links).where(eq(links.id, slug));

    // Remove from KV Cache
    await c.env.LINKS_KV.delete(slug);

    return c.json({ success: true, message: `Link ${slug} deleted successfully` });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to delete link' }, 500);
  }
});

// Fetch analytics aggregated logs
app.get('/api/analytics/:slug', async (c) => {
  const slug = c.req.param('slug');
  const env = c.env;

  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) {
    // If credentials are not configured, return empty state as approved
    return c.json({
      totalClicks: 0,
      clicksByDate: [],
      clicksByCountry: [],
      clicksByReferrer: []
    });
  }

  try {
    const query = `
      SELECT
        toStartOfDay(timestamp) AS click_date,
        blob2 AS country,
        blob4 AS referrer,
        count() AS clicks
      FROM LINK_CLICKS
      WHERE index1 = '${slug}' AND timestamp > NOW() - INTERVAL '7' DAY
      GROUP BY click_date, country, referrer
      ORDER BY click_date ASC
    `;

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.CF_API_TOKEN}`,
          'Content-Type': 'text/plain',
        },
        body: query,
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return c.json({ error: `Cloudflare SQL API error: ${errText}` }, response.status);
    }

    const resJson: any = await response.json();
    const rows: any[] = resJson.data || [];

    // Aggregate results in-memory
    let totalClicks = 0;
    const dateMap = new Map<string, number>();
    const countryMap = new Map<string, number>();
    const referrerMap = new Map<string, number>();

    for (const row of rows) {
      const clicks = Number(row.clicks) || 0;
      totalClicks += clicks;

      // Group by Date
      const dateStr = new Date(row.click_date).toISOString().split('T')[0];
      dateMap.set(dateStr, (dateMap.get(dateStr) || 0) + clicks);

      // Group by Country
      const country = row.country || 'Unknown';
      countryMap.set(country, (countryMap.get(country) || 0) + clicks);

      // Group by Referrer
      const referrer = row.referrer || 'Direct';
      referrerMap.set(referrer, (referrerMap.get(referrer) || 0) + clicks);
    }

    return c.json({
      totalClicks,
      clicksByDate: Array.from(dateMap.entries()).map(([date, clicks]) => ({ date, clicks })),
      clicksByCountry: Array.from(countryMap.entries())
        .map(([country, clicks]) => ({ country, clicks }))
        .sort((a, b) => b.clicks - a.clicks),
      clicksByReferrer: Array.from(referrerMap.entries())
        .map(([referrer, clicks]) => ({ referrer, clicks }))
        .sort((a, b) => b.clicks - a.clicks),
    });
  } catch (error: any) {
    return c.json({ error: error.message || 'Analytics query failed' }, 500);
  }
});

export default app;
