# LinkEdge: Cloudflare Link Shortener & Analytics Dashboard

A high-performance, edge-native link shortener and visual analytics dashboard built entirely on the Cloudflare developer stack.

## Architecture Stack

*   **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Shadcn UI + Recharts.
*   **Routing & APIs**: Hono framework running inside a Cloudflare Edge Worker.
*   **Source of Truth**: Cloudflare D1 serverless relational SQL database (SQLite).
*   **Edge Cache**: Workers KV namespace for sub-millisecond redirect speed.
*   **Telemetry**: Cloudflare Workers Analytics Engine for non-blocking log writes.
*   **ORM**: Drizzle ORM + Drizzle Kit for typesafe DB schemas and migrations.
*   **Monorepo Tooling**: pnpm workspaces.

---

## Local Development Setup

### 1. Prerequisites
Ensure you have the following installed on your local machine:
*   Node.js (>= 20)
*   `pnpm` package manager (>= 10)

### 2. Install Workspace Dependencies
Clone the repository and install dependencies at the root:
```bash
pnpm install
```

### 3. Initialize the Database & Run Migrations
Run the Drizzle generator to compile TypeScript schema files into raw SQL, and then apply those migrations to your local Wrangler simulator database:
```bash
# Generate SQL migration file
pnpm --filter link-shortener-worker db:generate

# Apply migrations to the local D1 simulator database
pnpm --filter link-shortener-worker db:migrate
```

### 4. Configure Local Secrets
Wrangler uses `.dev.vars` to read local secrets. Create a file at `apps/worker/.dev.vars`:
```env
X_API_KEY=dev-secret-key
CF_ACCOUNT_ID=
CF_API_TOKEN=
```
*(If `CF_ACCOUNT_ID` or `CF_API_TOKEN` is blank, analytics graphs will gracefully display as empty or loading fallbacks locally).*

### 5. Launch the Local Development Stack
You can start both the Hono Worker backend and the React dashboard simultaneously using:
```bash
# Start worker backend (runs on http://localhost:8787)
pnpm dev:worker

# Start Vite dashboard dev server (runs on http://localhost:5173)
pnpm dev:dashboard
```
*Note: Press the `d` key in the browser tab to quickly toggle the dashboard between Light and Dark mode.*

---

## Cloudflare Manual Deployment

To deploy this project to production on Cloudflare, set up D1 and KV instances first:

### 1. Create D1 Database and KV Namespaces
Run the following commands using the Wrangler CLI:
```bash
# Create the production D1 database
npx wrangler d1 create link_shortener_db

# Create the production KV Namespace cache
npx wrangler kv namespace create LINKS_KV
```

### 2. Update Bindings
Update the database IDs and namespace IDs returned from the commands above inside your `apps/worker/wrangler.jsonc`:
```jsonc
  "kv_namespaces": [
    {
      "binding": "LINKS_KV",
      "id": "your_kv_namespace_id" // Insert KV ID here
    }
  ],
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "link_shortener_db",
      "database_id": "your_d1_database_id", // Insert D1 ID here
      "migrations_dir": "drizzle"
    }
  ],
```

### 3. Apply Production Database Migrations
Run the migrations command targetting the `--remote` production binding:
```bash
npx wrangler d1 migrations apply DB --remote
```

### 4. Deploy the Backend Worker
Configure your production `X_API_KEY` secret on Cloudflare:
```bash
npx wrangler secret put X_API_KEY
```
Deploy the worker files:
```bash
pnpm --filter link-shortener-worker deploy
```

---

## Deploying React Dashboard via Cloudflare Pages Git Integration

You can connect your GitHub repository directly to Cloudflare Pages for automatic frontend deployments:

1. Go to the **Cloudflare Dashboard** -> **Workers & Pages** -> **Create** -> **Pages (Connect to Git)**.
2. Select your GitHub repository.
3. Configure the build settings for the monorepo:
   - **Framework Preset**: `Vite` (or None)
   - **Build Command**: `pnpm --filter link-shortener-dashboard build`
   - **Build Output Directory**: `apps/dashboard/dist`
   - **Root Directory**: Leave blank (monorepo root)
4. Add the following **Environment Variables** in the Pages project setup:
   - `VITE_API_URL`: The production URL of your deployed Worker backend (e.g. `https://link-shortener-worker.yourname.workers.dev`).
   - `VITE_X_API_KEY`: The API key token used to authenticate management requests (must match the `X_API_KEY` secret set on your worker).
5. Click **Save and Deploy**. Cloudflare Pages will build and deploy the dashboard on every push to your repository.
