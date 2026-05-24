import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const links = sqliteTable('links', {
  id: text('id').primaryKey(), // the slug (e.g. "google")
  destinationUrl: text('destination_url').notNull(),
  title: text('title').notNull(),
  createdAt: text('created_at').default(sql`(CURRENT_TIMESTAMP)`),
  isActive: integer('is_active', { mode: 'boolean' }).default(true)
});
