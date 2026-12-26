# Plan: Multi-Tenant Inventory, Order & Supplier Management SaaS (MVP)

- Date: 2026-12-25
- Status: plan only — no implementation started
- Workspace: `/home/aditya/dev/projects`
- Project root: `/home/aditya/dev/projects/stockpulse-saas`
- Plan file: `.hermes/plans/2026-12-25_113317-stockpulse-saas.md`

> Note (2026-12-26): the demo seed and its credentials were removed. Workspaces are created by sign-up or Google sign-in. Do not use any password listed in this historical plan.

## 1. Goal

Build a Dockerized, multi-tenant SaaS MVP where a retailer, e-commerce seller, wholesaler, or manufacturer can create an organization, give users roles (Owner/Manager/Staff), manage products and suppliers, record stock movements, take customer sales orders, and see low-stock/reorder alerts — using React, Node.js/TypeScript, PostgreSQL, and a tested API + UI.

## 2. Current context / assumptions

- The workspace contains only an unrelated `real-estates/` single-page app. This is a new greenfield project; do not modify `real-estates/`.
- Available in the planning environment: Node `v26.15.1`, npm `11.21.3`, `curl`, `jq`. **Docker and PostgreSQL are not installed.** The implementer must install Docker + PostgreSQL (or Docker Desktop/Postgres locally) before the database and Docker tasks can run. If that is impossible, stop and report the blocker; do not substitute a fake/in-memory database for integration tests.
- Browser automation is available for final UI verification.
- Assumptions locked in for this MVP:
  - One repo, two independent apps (`server`, `web`), npm scripts, no workspace hoisting. Each app has its own `package.json`/`package-lock.json`, which keeps Docker builds simple.
  - TypeScript on both sides. Backend: Express 4, `pg`, Zod, Argon2, DB-backed opaque sessions in httpOnly cookies. No JWT.
  - One user belongs to one organization in MVP; email is globally unique. Multi-org membership is phase 2.
  - "Order" means a customer sales order. Purchase orders are out of scope. Supplier management = supplier records, lead times, and optional assignment to products; procurement/purchase orders are phase 2.
  - "AI" = rule-based reorder intelligence (demand over lead time + safety stock) plus an optional LLM explanation. No ML forecasting and no external LLM call in the default path. Tests use a fake provider.
  - Money is PostgreSQL `numeric(12,2)` and is returned in JSON as strings (e.g. `"19.99"`) to avoid floating-point errors. Requests accept decimal strings.
  - Stock quantities in `stock_movements` are **signed**: `IN` positive, `OUT` negative, `ADJUSTMENT` signed. `products.current_stock` is denormalized and updated in the same transaction as the movement, so `sum(stock_movements.quantity) = products.current_stock` from zero.
  - Local development/demo only. No payments, production deployment, email delivery, or audit-grade compliance in this plan.
  - Tests use a separate database `inventory_test`.
  - The plan environment lacks Docker/Postgres, so any task that needs them is marked “requires Docker/Postgres” and must be run by the implementer on a suitable machine. Commands that only touch files/Node still run here.

## 3. Architecture / proposed approach

A modular monolith: a Node/Express TypeScript REST API owns all authorization and tenant scoping (every query is filtered by `req.user.orgId`, never by a client-supplied org id), backed by PostgreSQL with org-scoped foreign keys, composite uniques, and transactional stock/order updates. A React + Vite single-page app talks to `/api` through a dev proxy so cookies are same-origin; production serves the built SPA and `/api` from one nginx origin. Ship one vertical slice end to end (auth → products → stock → orders → dashboard) before adding breadth, and keep reorder/AI logic in pure, tested services so it can later be replaced by an LLM or forecasting engine without touching the data layer.

## 4. Scope

In scope for this MVP:

- Organization signup (create org + Owner), email/password login, logout, current user/org.
- Roles: `owner` (all), `manager` (products, suppliers, orders, stock adjustments), `staff` (view catalog/orders, create sales orders; cannot edit products/suppliers or adjust stock).
- Products: create/read/update/deactivate, SKU uniqueness per org, supplier link, low-stock flag.
- Suppliers: create/read/update/deactivate, unique email per org, lead time.
- Stock movements: IN / OUT / ADJUSTMENT with signed quantities, notes, optional unit cost; atomic stock update; no negative stock.
- Sales orders: draft creation with line items and price snapshot, confirm (atomic decrement + OUT movements), cancel (draft or confirmed with reversal), list/detail.
- Dashboard: active product count, stock value, low-stock/stockout counts, units sold today, recent movements, low-stock list.
- Reorder suggestions: rule-based, using 30-day OUT velocity, supplier lead time, reorder point, and a 7-day review buffer.
- Optional AI explanation behind `AI_ENABLED=true`; falls back to rule text on any error.
- React UI: login/register, dashboard, products list/detail, suppliers, orders list/new/detail.
- Docker Compose for `db`, `api`, `web`; migrations on API startup; seed for a demo org.
- Integration tests with real PostgreSQL and a Playwright smoke test.

Explicitly out of scope: purchase orders/POs, barcode scanning, multi-warehouse locations, inventory counts/audits, billing/subscription enforcement, email notifications, file uploads, mobile apps, SSO, advanced forecasting, production hardening (RLS, WAF, SOC2), and real deployment.

## 5. Repo layout

Create this tree exactly:

```text
stockpulse-saas/
├─ package.json                     # root scripts only (concurrently)
├─ .gitignore
├─ README.md
├─ docker-compose.yml
├─ server/
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ tsconfig.json
│  ├─ .env.example
│  ├─ .env.test.example
│  ├─ db/
│  │  ├─ migrations/
│  │  │  └─ 001_init.sql
│  │  └─ seed.ts
│  ├─ src/
│  │  ├─ index.ts
│  │  ├─ app.ts
│  │  ├─ config.ts
│  │  ├─ types/express.d.ts
│  │  ├─ db/
│  │  │  ├─ pool.ts
│  │  │  └─ migrate.ts
│  │  ├─ auth/
│  │  │  ├─ password.ts
│  │  │  ├─ session.ts
│  │  │  ├─ middleware.ts
│  │  │  └─ routes.ts
│  │  ├─ http/
│  │  │  ├─ errors.ts
│  │  │  └─ validate.ts
│  │  ├─ products/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  ├─ suppliers/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  ├─ movements/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  ├─ orders/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  ├─ dashboard/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  ├─ reorder/
│  │  │  ├─ service.ts
│  │  │  └─ routes.ts
│  │  └─ ai/
│  │     └─ explainer.ts
│  └─ tests/
│     ├─ globalSetup.ts
│     ├─ setup.ts
│     ├─ helpers.ts
│     ├─ auth.test.ts
│     ├─ products.test.ts
│     ├─ stock-movements.test.ts
│     ├─ orders.test.ts
│     ├─ reorder.test.ts
│     └─ tenant-isolation.test.ts
└─ web/
   ├─ package.json
   ├─ package-lock.json
   ├─ tsconfig.json
   ├─ tsconfig.node.json
   ├─ vite.config.ts
   ├─ index.html
   ├─ playwright.config.ts
   ├─ src/
   │  ├─ main.tsx
   │  ├─ App.tsx
   │  ├─ styles.css
   │  ├─ api/client.ts
   │  ├─ auth/AuthContext.tsx
   │  ├─ auth/RequireAuth.tsx
   │  └─ pages/
   │     ├─ Login.tsx
   │     ├─ Register.tsx
   │     ├─ Dashboard.tsx
   │     ├─ Products.tsx
   │     ├─ ProductDetail.tsx
   │     ├─ Suppliers.tsx
   │     ├─ Orders.tsx
   │     ├─ NewOrder.tsx
   │     └─ OrderDetail.tsx
   └─ e2e/
      └─ smoke.spec.ts
```

## 6. Data model (exact `server/db/migrations/001_init.sql`)

Use PostgreSQL 16. `gen_random_uuid()` is built in. This schema deliberately adds three things requested by the product need: `products.supplier_id` (for lead-time/reorder suggestions), `stock_movements.reference_type/reference_id` (trace stock to an order), and a `sessions` table (revocable httpOnly sessions). It also keeps every tenant table scoped by `org_id` and uses composite uniques.

Important: `server/src/db/migrate.ts` wraps each `.sql` file in a transaction. **Do not add `begin;`/`commit;` to the migration files**; write the statements only. The DDL below shows the wrapper for readability, but the actual file should contain just the statements (or the implementer can remove the wrapper before writing).

```sql
begin;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  plan_tier text not null default 'starter'
    check (plan_tier in ('starter','growth','scale')),
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial','active','past_due','canceled')),
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  email text not null
    check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  role text not null check (role in ('owner','manager','staff')),
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- One user = one org in MVP, so email is globally unique (case-insensitive).
create unique index users_email_lower_unique on users (lower(email));
create index users_org_idx on users (org_id);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  contact_email text
    check (contact_email is null or contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  lead_time_days integer not null default 7
    check (lead_time_days >= 0 and lead_time_days <= 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index suppliers_org_email_unique
  on suppliers (org_id, lower(contact_email))
  where contact_email is not null;
create index suppliers_org_idx on suppliers (org_id, active);

create table products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  sku text not null check (sku ~ '^[A-Za-z0-9._-]{1,64}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  supplier_id uuid references suppliers(id) on delete set null,
  cost_price numeric(12,2) not null check (cost_price >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  current_stock integer not null default 0 check (current_stock >= 0),
  reorder_point integer not null default 0 check (reorder_point >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- SKUs are never reused after deactivation; keep the simple global-per-org unique.
  unique (org_id, sku)
);

create index products_org_active_idx on products (org_id, active) where active;
create index products_org_supplier_idx on products (org_id, supplier_id);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  type text not null check (type in ('IN','OUT','ADJUSTMENT')),
  -- SIGNED: IN > 0, OUT < 0, ADJUSTMENT != 0. This makes sum(quantity) == current_stock.
  quantity integer not null,
  unit_cost numeric(12,2) check (unit_cost is null or unit_cost >= 0),
  reference_type text check (reference_type is null or reference_type in ('ORDER','ORDER_CANCELLATION','MANUAL')),
  reference_id uuid,
  note text check (note is null or length(note) <= 500),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint stock_movements_signed_quantity check (
    (type = 'IN' and quantity > 0) or
    (type = 'OUT' and quantity < 0) or
    (type = 'ADJUSTMENT' and quantity <> 0)
  )
);

create index stock_movements_org_product_time_idx
  on stock_movements (org_id, product_id, created_at desc);
create index stock_movements_org_time_idx
  on stock_movements (org_id, created_at desc);

create table sales_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  order_number text not null
    check (order_number ~ '^ORD-[0-9]{8}-[A-F0-9]{8}$'),
  customer_name text not null check (length(btrim(customer_name)) between 1 and 120),
  customer_email text
    check (customer_email is null or customer_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  status text not null default 'DRAFT'
    check (status in ('DRAFT','CONFIRMED','CANCELLED')),
  notes text check (notes is null or length(notes) <= 1000),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  unique (org_id, order_number)
);

create index sales_orders_org_created_idx on sales_orders (org_id, created_at desc);
create index sales_orders_org_status_idx on sales_orders (org_id, status);

create table sales_order_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  order_id uuid not null references sales_orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  quantity integer not null check (quantity > 0 and quantity <= 1000000),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null
    generated always as (quantity * unit_price) stored,
  unique (order_id, product_id)
);

create index sales_order_items_order_idx on sales_order_items (order_id);
create index sales_order_items_product_idx on sales_order_items (product_id);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  user_agent text,
  ip inet
);

create index sessions_user_idx on sessions (user_id);
create index sessions_expires_idx on sessions (expires_at);

commit;
```

Schema decisions and invariants:

- `org_id` is present on every tenant-owned table, including order items, so orphaned rows cannot escape the tenant boundary even if a parent is missing.
- Money is `numeric(12,2)`; the app converts to integer cents only for JS arithmetic and formats with two decimals.
- `current_stock >= 0` is a DB backstop. The service also checks before decrementing, and uses `SELECT ... FOR UPDATE` on the product row.
- Deactivating a product (`active = false`) is not a hard delete, preserving order history. Hard deletes are not exposed in the API.
- `stock_movements` is append-only. Corrections are new ADJUSTMENT rows, never updates/deletes.
- Order confirmation is idempotent at the API level only by returning `409 order_already_confirmed`; a client retry must not double-decrement. (A production system would add an idempotency key; note this in open questions.)

## 7. API contract

Base URL: `http://localhost:4000/api` (dev), `/api` behind nginx in Docker. All errors are:

```json
{ "error": { "code": "insufficient_stock", "message": "Not enough stock for Widget", "details": { "productId": "..." } } }
```

Success payloads are shown compactly; field names are camelCase in JSON, snake_case in SQL.

| Method | Path | Body / notes | Success |
|---|---|---|---|
| POST | `/auth/register` | `{organizationName, name, email, password}` | 201 `{user, organization}` + `Set-Cookie: sid=…` |
| POST | `/auth/login` | `{email, password}` | 200 `{user, organization}` + cookie |
| POST | `/auth/logout` | none; requires auth | 204, clears cookie |
| GET | `/auth/me` | requires auth | 200 `{user, organization}` |
| GET | `/dashboard` | requires auth | 200 metrics + lowStock[] + recentMovements[] |
| GET | `/products` | query: `search`, `lowStock=true|false`, `limit` (default 50, max 200), `offset` | 200 `{items[], total, limit, offset}` |
| POST | `/products` | `{sku, name, costPrice, sellingPrice, reorderPoint, supplierId?, active?}` | 201 product |
| GET | `/products/:id` | requires auth | 200 product + `movements[]` (latest 50) |
| PATCH | `/products/:id` | any of `name, sku, costPrice, sellingPrice, reorderPoint, supplierId, active` | 200 product |
| POST | `/products/:id/stock-movements` | `{type: "IN"\|"OUT"\|"ADJUSTMENT", quantity: integer, note?, unitCost?}` | 201 movement; updates `currentStock` |
| GET | `/suppliers` | requires auth | 200 `{items[]}` |
| POST | `/suppliers` | `{name, contactEmail?, leadTimeDays}` | 201 supplier |
| PATCH | `/suppliers/:id` | any of `name, contactEmail, leadTimeDays, active` | 200 supplier |
| GET | `/orders` | query: `status=DRAFT\|CONFIRMED\|CANCELLED` | 200 `{items[]}` |
| POST | `/orders` | `{customerName, customerEmail?, notes?, items:[{productId, quantity}]}` | 201 draft order |
| GET | `/orders/:id` | requires auth | 200 order + `items[]` + `movements[]` |
| POST | `/orders/:id/confirm` | requires auth; manager+ | 200 confirmed order; decrements stock |
| POST | `/orders/:id/cancel` | requires auth; manager+ | 200 cancelled order; reverses if confirmed |
| GET | `/reorder/suggestions` | optional `explain=true` | 200 `{engine:"rules", items[]}` |

Authorization matrix (enforced in services/middleware, not just UI):

| Action | owner | manager | staff |
|---|---|---|---|
| View dashboard/products/suppliers/orders | yes | yes | yes |
| Create/edit/deactivate products | yes | yes | no |
| Create/edit/deactivate suppliers | yes | yes | no |
| Adjust stock manually | yes | yes | no |
| Create sales order (draft) | yes | yes | yes |
| Confirm/cancel order | yes | yes | no |
| View/edit own org profile | yes | no | no |

Conventions:

- Tenant: `req.user.orgId` from the session. Never read `orgId` from body/query/path. Cross-tenant access returns `404` (not `403`) to avoid leaking existence.
- Validation: Zod; malformed body → `400 validation_failed` with `details` per field. Unknown fields are ignored (not rejected) for MVP.
- Not found → `404 not_found`. Conflict → `409` with a specific code (`sku_exists`, `insufficient_stock`, `order_already_confirmed`, `order_cancelled`, `supplier_email_exists`).
- Money in JSON strings; quantities integers.
- Cookie: `sid`, `HttpOnly`, `Secure` when `COOKIE_SECURE=true`, `SameSite=Lax`, `Path=/`, 7 days. State-changing requests require an `Origin` matching `APP_ORIGIN` (CSRF defense; tests send the header).
- Rate limiting: auth routes 10 requests / 15 min per IP; other API 300 / 15 min. Disabled when `NODE_ENV=test`.

## 8. Step-by-step implementation plan

Execution rules:

- Work in `/home/aditya/dev/projects/stockpulse-saas`.
- Every behavior task is TDD: write the failing test, run it and record the failure, implement the minimum, run it and record the pass, then commit. If a task has no natural unit test (scaffold/CSS), verify with the exact command shown and commit.
- Keep commits small and use the listed message. Do not commit `.env`, `node_modules`, `dist`, or Playwright artifacts.
- If a task runs past 20 minutes, stop and split it; if a test fails for a reason the plan does not predict, write the actual error into the plan's “Unexpected results” section at the bottom before fixing.
- `npm` commands from the repo root use `npm --prefix <app> ...` so each app keeps its own lockfile.
- Expected Vitest output is abbreviated. A passing suite looks like `Test Files 1 passed (1)` / `Tests 1 passed (1)`; a failing one shows `failed` and the assertion/error.
- Treat each 2–5 minute increment as one loop: write one failing assertion/test, run it, implement the minimum, run it, commit. A bold task may contain several such increments; if any single increment exceeds 5 minutes, split that task before continuing. The listed minute estimates are step ceilings, not permission to skip the test/commit loop.

### Phase 0 — Scaffold and local baseline (no database yet)

**Task 0.1 — Create the repo, git, and root scripts (5 min)**
Files: `/home/aditya/dev/projects/stockpulse-saas/package.json`, `.gitignore`.

Create `package.json`:

```json
{
  "name": "inventory-saas",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "dev": "concurrently -k -n server,web -c blue,green \"npm --prefix server run dev\" \"npm --prefix web run dev\"",
    "build": "npm --prefix server run build && npm --prefix web run build",
    "test": "npm --prefix server run test",
    "db:migrate": "npm --prefix server run db:migrate",
    "db:seed": "npm --prefix server run db:seed",
    "e2e": "npm --prefix web exec playwright test"
  },
  "devDependencies": {
    "concurrently": "^9.1.0"
  }
}
```

Create `.gitignore`:

```gitignore
node_modules/
dist/
coverage/
playwright-report/
test-results/
.env
.env.local
.env.test
*.log
.DS_Store
```

Run:

```bash
cd /home/aditya/dev/projects
mkdir -p stockpulse-saas/server/src/{auth,db,http,products,suppliers,movements,orders,dashboard,reorder,ai,types} \
         stockpulse-saas/server/db/migrations \
         stockpulse-saas/web/src/{auth,pages} \
         stockpulse-saas/web/e2e
cd stockpulse-saas
git init
npm install
```

Expected: `Initialized empty Git repository in ...`; `npm install` ends with `added 1 package`. Verify:

```bash
git status --short
npm run
```

Expected: the script list includes `dev`, `build`, `test`, `db:migrate`, `db:seed`, `e2e`.

Commit: `git add . && git commit -m "chore: add monorepo root scripts"`.

**Task 0.2 — Server skeleton, health endpoint, and TypeScript (10 min)**
Files: `server/package.json`, `server/tsconfig.json`, `server/.env.example`, `server/src/config.ts`, `server/src/db/pool.ts`, `server/src/index.ts`.

Create `server/package.json`:

```json
{
  "name": "inventory-server",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "test": "vitest run",
    "db:migrate": "tsx src/db/migrate.ts",
    "db:migrate:prod": "node dist/db/migrate.js",
    "db:seed": "tsx src/db/seed.ts"
  },
  "dependencies": {
    "argon2": "^0.41.1",
    "cookie-parser": "^1.4.7",
    "dotenv": "^16.4.7",
    "express": "^4.21.2",
    "express-rate-limit": "^7.4.1",
    "helmet": "^8.0.0",
    "pg": "^8.13.1",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@types/cookie-parser": "^1.4.8",
    "@types/express": "^4.17.21",
    "@types/node": "^22.10.2",
    "@types/pg": "^8.11.10",
    "@types/supertest": "^6.0.2",
    "supertest": "^7.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

Create `server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "types": ["node"]
  },
  "include": ["src/**/*.ts"]
}
```

Create `server/.env.example`:

```bash
NODE_ENV=development
PORT=4000
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory
APP_ORIGIN=http://localhost:5173
COOKIE_SECURE=false
SESSION_TTL_DAYS=7
AI_ENABLED=false
# OPENAI_API_KEY=
```

Create `server/src/config.ts`. Note the boolean pitfall: do **not** use `z.coerce.boolean()`, because `"false"` becomes `true`. Parse the string and transform it:

```ts
import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  COOKIE_SECURE: z.string().default('false').transform((v) => v === 'true'),
  COOKIE_NAME: z.string().default('sid'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  AI_ENABLED: z.string().default('false').transform((v) => v === 'true'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

export const config = schema.parse(process.env);
```

Create `server/src/db/pool.ts`:

```ts
import { Pool, type PoolClient } from 'pg';
import { config } from '../config.js';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
});

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; rowCount: number }> {
  return pool.query<T>(text, params as any[]);
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}
```

Create `server/src/index.ts` (health only for now; routes are mounted later):

```ts
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { pool } from './db/pool.js';

const app = express();
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable' });
  }
});

app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});
```

Run:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
cd server
npm install
npm run build
npm run dev
```

Expected: build exits 0; dev logs `API listening on http://localhost:4000`. In another terminal:

```bash
curl -s http://localhost:4000/health
```

Expected (then, once Postgres is available and `DATABASE_URL` points at it): `{"status":"ok","db":"ok"}`. Before Postgres exists this correctly returns HTTP 503 `{"status":"error","db":"unavailable"}`; do not “fix” that by removing the DB check.

Commit: `git add . && git commit -m "feat(server): add TypeScript skeleton and health endpoint"`.

**Task 0.3 — Web scaffold, router, and dev proxy (10 min)**
Files: `web/` (Vite React-TS), `web/vite.config.ts`, `web/package.json` dependency addition.

From the project root:

```bash
npm create vite@latest web -- --template react-ts
cd web
npm install
npm install react-router-dom
```

Replace `web/vite.config.ts` with:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: false },
    },
  },
});
```

Verify the scaffold builds and the proxy does not break the default page:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
npm --prefix web run build
npm --prefix web run dev
```

Expected: build exits 0; dev logs `Local: http://localhost:5173/`. Open it and confirm the Vite + React + TS page renders with no console errors. Leave the dev server running.

Commit: `git add . && git commit -m "feat(web): add Vite React scaffold and API proxy"`.

**Task 0.4 — Docker Compose and containerfiles (10 min; requires Docker)**
Files: `docker-compose.yml`, `server/Dockerfile`, `web/Dockerfile`, `web/nginx.conf`, `server/.dockerignore`, `web/.dockerignore`.

Create `docker-compose.yml`:

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: inventory
      POSTGRES_PASSWORD: inventory
      POSTGRES_DB: inventory
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U inventory -d inventory"]
      interval: 5s
      timeout: 3s
      retries: 10

  api:
    build: ./server
    environment:
      NODE_ENV: production
      PORT: "4000"
      DATABASE_URL: postgres://inventory:inventory@db:5432/inventory
      APP_ORIGIN: http://localhost:8080
      COOKIE_SECURE: "false"
      SESSION_TTL_DAYS: "7"
      AI_ENABLED: "false"
    ports:
      - "4000:4000"
    depends_on:
      db:
        condition: service_healthy
    command: sh -c "npm run db:migrate:prod && npm run start"
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:4000/health || exit 1"]
      interval: 10s
      timeout: 3s
      retries: 5

  web:
    build: ./web
    ports:
      - "8080:80"
    depends_on:
      - api

volumes:
  pgdata:
```

Create `server/Dockerfile` (build context is `server/`):

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY db ./db
EXPOSE 4000
CMD ["node", "dist/index.js"]
```

Create `web/Dockerfile` (build context is `web/`):

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
```

Create `web/nginx.conf`:

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  index index.html;

  location /api/ {
    proxy_pass http://api:4000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

Create `server/.dockerignore` and `web/.dockerignore`:

```text
node_modules
dist
.env
.env.*
!*.example
coverage
```

Verification (only on a machine with Docker):

```bash
docker compose config
docker compose build
```

Expected: `docker compose config` prints a resolved config with services `db`, `api`, `web`; `docker compose build` finishes with `naming to ...` for both images. If Docker is unavailable, record that and continue with local dev; do not claim container verification.

Commit: `git add . && git commit -m "chore: add Docker Compose and container builds"`.

**Task 0.5 — README and first full commit (5 min)**
File: `README.md`.

Include: what it is; prerequisites (Node 20+, Docker or PostgreSQL); local dev commands (`cp server/.env.example server/.env`, `cp server/.env.test.example server/.env.test`, `npm install`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`); API base; test commands; demo credentials after seeding; and a “Known limitations” section listing the out-of-scope items from §4.

Run:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
git status --short
git add . && git commit -m "docs: add README with local setup"
```

Expected: commit succeeds; `git status --short` is clean (ignore untracked plan files outside this project if any).

### Phase 1 — PostgreSQL schema, migrations, seed, test harness (requires PostgreSQL)

**Task 1.1 — Migration runner and `schema_migrations` (5 min)**
Files: `server/src/db/migrate.ts`, `server/db/migrations/001_init.sql` (placeholder first).

Create `server/src/db/migrate.ts`:

```ts
import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from './pool.js';

const migrationsDir = path.resolve(import.meta.dirname, '../../db/migrations');

async function main() {
  await pool.query(`
    create table if not exists schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const applied = await pool.query<{ version: string }>('select version from schema_migrations');
  const done = new Set(applied.rows.map((r) => r.version));
  let count = 0;

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    console.log(`applying ${file}`);
    await pool.query('begin');
    try {
      await pool.query(sql);
      await pool.query('insert into schema_migrations (version) values ($1)', [file]);
      await pool.query('commit');
      count += 1;
    } catch (err) {
      await pool.query('rollback');
      throw err;
    }
  }

  console.log(`migrations complete: ${count} applied, ${files.length - count} already applied`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

Create `server/db/migrations/001_init.sql` with a single safe statement so the runner is testable (no `begin`/`commit`; the runner supplies the transaction):

```sql
create table if not exists _migration_probe (id serial primary key, note text);
```

Create `server/.env.test.example` (copy to `.env.test` locally; do not commit real secrets):

```bash
NODE_ENV=test
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory_test
APP_ORIGIN=http://localhost:5173
COOKIE_SECURE=false
SESSION_TTL_DAYS=7
AI_ENABLED=false
```

Run against a reachable Postgres (e.g. `docker compose up -d db`, then `npm run db:migrate` from the project root with `server/.env` set):

```bash
npm run db:migrate
npm run db:migrate
```

Expected first run: `applying 001_init.sql` then `migrations complete: 1 applied, 0 already applied`. Second run: `migrations complete: 0 applied, 1 already applied`. Verify:

```bash
psql "$DATABASE_URL" -c '\dt'
```

Expected: `schema_migrations` and `_migration_probe` listed. (The probe table is removed in Task 1.4 when the real migration replaces this file.)

Commit: `git add . && git commit -m "feat(server): add idempotent SQL migration runner"`.

**Task 1.2 — Real schema, part 1: organizations, users, suppliers (10 min)**
File: `server/db/migrations/001_init.sql` (replace the probe with the first half of the DDL from §6).

Paste the `organizations`, `users`, and `suppliers` table definitions from §6, including the `users_email_lower_unique` and `suppliers_org_email_unique` indexes. Do not add `begin;`/`commit;`; the migration runner wraps the file in a transaction.

Because Task 1.1 recorded the probe migration as `001_init.sql`, do **not** just re-run on the same database: drop the local database and recreate it (or drop the schema and `schema_migrations`) so the real `001_init.sql` applies cleanly. Example with Docker:

```bash
docker compose down -v
docker compose up -d db
# wait for the db healthcheck, then re-run migrations against the fresh database
```

If you use a local Postgres instead of Docker: `dropdb --if-exists inventory && createdb inventory` (and the same for `inventory_test` if needed).

Then run:

```bash
npm run db:migrate
```

Expected: `applying 001_init.sql` then `migrations complete: 1 applied, 0 already applied`. If you prefer not to reset, add `002_real_schema.sql` instead and adjust the later counts; resetting is simpler and safe in local dev. Verify:

```bash
psql "$DATABASE_URL" -c '\d users' -c '\d suppliers'
```

Expected: `users` has `org_id`, `role` check, `password_hash`; `suppliers` has `lead_time_days` check and the partial unique email index. Also verify the email uniqueness behavior:

```bash
psql "$DATABASE_URL" -c "insert into organizations (name) values ('Tenant A') returning id;"
```

Note the UUID, then try inserting a second user with a duplicate email after creating a user in SQL; expect a unique violation. (If you prefer, cover this in the auth test in Phase 2 instead.)

Commit: `git add . && git commit -m "db: add organizations, users, and suppliers"`.

**Task 1.3 — Real schema, part 2: products and stock movements (10 min)**
File: `server/db/migrations/001_init.sql` (append the `products` and `stock_movements` definitions from §6 before the final `commit;`; if the file already has `commit`, restructure to keep one transaction).

Run `npm run db:migrate`; since the file changed but the version is recorded, either delete this migration and re-run on a clean database (acceptable in local dev) or add `002_products.sql` with the same definitions. Preferred: add `002_products_stock.sql` so migrations are append-only. Verify:

```bash
psql "$DATABASE_URL" -c '\d products' -c '\d stock_movements'
```

Expected: `products.current_stock` has `check (current_stock >= 0)`; `stock_movements` has the signed-quantity check and the two time indexes. Insert a product and an IN movement, then run the consistency query:

```sql
select p.id, p.current_stock, coalesce(sum(m.quantity), 0) as movement_sum
from products p left join stock_movements m on m.product_id = p.id
group by p.id, p.current_stock
having p.current_stock <> coalesce(sum(m.quantity), 0);
```

Expected: zero rows.

Commit: `git add . && git commit -m "db: add products and stock movements"`.

**Task 1.4 — Real schema, part 3: orders, order items, sessions (10 min)**
File: `server/db/migrations/003_orders_sessions.sql` (new migration; append-only).

Paste `sales_orders`, `sales_order_items`, and `sessions` from §6. Run `npm run db:migrate`; expected `applying 003_orders_sessions.sql` and `2 applied, 0 already applied`. Verify:

```bash
psql "$DATABASE_URL" -c '\dt' -c '\d sales_order_items'
```

Expected: 8 user tables plus `schema_migrations`; `line_total` is a generated column. Check the order-number constraint by inserting an invalid number; expect a check violation.

Commit: `git add . && git commit -m "db: add sales orders, items, and sessions"`.

**Task 1.5 — Seed demo data and test database (10 min)**
Files: `server/db/seed.ts`, `server/tests/globalSetup.ts`, `server/tests/setup.ts`, `server/vitest.config.ts`, `server/tests/smoke.test.ts`.

Seed with fixed UUIDs so the demo is repeatable:

- org `11111111-1111-4111-8111-111111111111` name `Demo Retail`, plan `starter`, status `trial`.
- user `22222222-2222-4222-8222-222222222222`, email `demo@example.com`, name `Demo Owner`, role `owner`, password from a local-only `SEED_PASSWORD` value (no shared demo credential), hashed with Argon2id.
- suppliers `33333333-3333-4333-8333-333333333333` (Acme Supply, lead time 7) and `44444444-4444-4444-8444-444444444444` (Fast Parts, lead time 2).
- products: `55555555-5555-4555-8555-555555555555` SKU `WIDGET-01`, cost `10.00`, sell `19.99`, stock 25, reorder 10, supplier 1; `66666666-6666-4666-8666-666666666666` SKU `GADGET-02`, cost `5.00`, sell `12.50`, stock 3, reorder 8, supplier 1; `77777777-7777-4777-8777-777777777777` SKU `DOODAD-03`, cost `1.00`, sell `3.25`, stock 0, reorder 5, supplier 2; `88888888-8888-4888-8888-888888888888` SKU `THING-04`, cost `42.00`, sell `99.00`, stock 40, reorder 10, supplier 2.
- stock movements: 20 IN `WIDGET-01`, 5 IN `GADGET-02`, 0 for `DOODAD-03` (or 1 IN then 1 OUT to show zero), 10 IN `THING-04`; plus a few OUT movements over the last 30 days so reorder suggestions have velocity.
- one DRAFT sales order `ORD-20261225-ABCDEF12` for 2 × `WIDGET-01` at `19.99`, subtotal `39.98`.

Implementation: `server/db/seed.ts` uses `pg` and `argon2`; delete rows in reverse dependency order with fixed IDs (`on conflict (id) do nothing` for idempotency) or truncate demo IDs only. Run:

```bash
npm run db:seed
psql "$DATABASE_URL" -c "select count(*) from organizations;" -c "select count(*) from products;" -c "select count(*) from stock_movements;"
```

Expected: `1`, `4`, and a count greater than 4 (at least the seed movements plus any prior data). If re-running, counts should not duplicate demo rows.

Test harness: create `server/vitest.config.ts` with `test: { environment: 'node', setupFiles: ['./tests/setup.ts'], globalSetup: './tests/globalSetup.ts', pool: 'forks' }`. `tests/setup.ts` loads `.env.test` and exports `pool`/truncation helpers; `tests/globalSetup.ts` runs `npm run db:migrate` with `DATABASE_URL` pointed at `inventory_test`. `tests/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest';

describe('test harness', () => {
  it('runs against PostgreSQL', async () => {
    const { pool } = await import('../src/db/pool.js');
    const result = await pool.query('select 1 as ok');
    expect(result.rows[0].ok).toBe(1);
    await pool.end();
  });
});
```

Create the test database if needed:

```bash
createdb -U inventory inventory_test   # or: docker compose exec db createdb -U inventory inventory_test
npm test
```

Expected: `Test Files 1 passed (1)`, `Tests 1 passed (1)`. Commit: `git add . && git commit -m "test: add PostgreSQL harness and demo seed"`.

### Phase 2 — Authentication, sessions, and tenant context (requires PostgreSQL)

**Task 2.1 — Password hashing with Argon2id and its failing test (5 min)**
Files: `server/src/auth/password.ts`, `server/tests/password.test.ts`.

Create `server/src/auth/password.ts`:

```ts
import argon2 from 'argon2';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
```

Write the test **first** in `server/tests/password.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/auth/password.js';

describe('password hashing', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).not.toContain('correct horse battery');
    expect(await verifyPassword(hash, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(hash, 'wrong password')).toBe(false);
  });
});
```

Run the test before implementing the module (the file exists, the module does not):

```bash
cd /home/aditya/dev/projects/stockpulse-saas
npm --prefix server exec -- vitest run tests/password.test.ts
```

Expected first run: failure with `Cannot find module .../auth/password.js` or `Failed to resolve import`. Then create `password.ts` and rerun:

```bash
npm --prefix server exec -- vitest run tests/password.test.ts
```

Expected: `Test Files 1 passed (1)`, `Tests 1 passed (1)`.

Commit: `git add . && git commit -m "feat(auth): add Argon2id password hashing"`.

**Task 2.2 — Session tokens, typed request user, and shared errors (10 min)**
Files: `server/src/auth/session.ts`, `server/src/types/express.d.ts`, `server/src/http/errors.ts`, `server/src/http/validate.ts`, `server/src/auth/middleware.ts`, `server/tests/session.test.ts`.

Create `server/src/auth/session.ts`:

```ts
import { createHash, randomBytes } from 'node:crypto';

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
```

Create `server/src/http/errors.ts`:

```ts
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
```

Create `server/src/http/validate.ts`:

```ts
import type { ZodTypeAny } from 'zod';
import { HttpError } from './errors.js';

export function parseBody<T>(schema: ZodTypeAny, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, 'validation_failed', 'Invalid request body', parsed.error.flatten());
  }
  return parsed.data as T;
}
```

Create `server/src/types/express.d.ts`:

```ts
import type { AuthUser } from '../auth/middleware.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
```

Create `server/src/auth/middleware.ts`:

```ts
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { hashSessionToken } from './session.js';

export type AuthUser = {
  id: string;
  org_id: string;
  email: string;
  name: string;
  role: 'owner' | 'manager' | 'staff';
  organization_name: string;
  plan_tier: string;
  subscription_status: string;
};

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const token = req.cookies?.[config.cookieName] as string | undefined;
    if (!token) throw new HttpError(401, 'unauthorized', 'Authentication required');

    const result = await query<AuthUser>(
      `select u.id, u.org_id, u.email, u.name, u.role,
              o.name as organization_name, o.plan_tier, o.subscription_status
       from sessions s
       join users u on u.id = s.user_id
       join organizations o on o.id = u.org_id
       where s.token_hash = $1 and s.expires_at > now()`,
      [hashSessionToken(token)],
    );

    if (result.rowCount === 0) {
      throw new HttpError(401, 'unauthorized', 'Authentication required');
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
};
```

Create `server/tests/session.test.ts` (pure token test; no DB):

```ts
import { describe, expect, it } from 'vitest';
import { hashSessionToken, newSessionToken } from '../src/auth/session.js';

describe('session tokens', () => {
  it('produces opaque URLs-safe tokens and stable SHA-256 hashes', () => {
    const token = newSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token).toHaveLength(43);
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
    expect(hashSessionToken(token)).not.toBe(token);
  });
});
```

Run:

```bash
npm --prefix server exec -- vitest run tests/session.test.ts
```

Expected: `Test Files 1 passed (1)`, `Tests 1 passed (1)`.

Commit: `git add . && git commit -m "feat(auth): add opaque sessions and auth middleware"`.

**Task 2.3 — Register/login/logout/me routes (20 min; TDD in small increments)**
Files: `server/src/auth/routes.ts`.

Write this file with the implementation below, but first add one failing test for registration duplicate email (Task 2.4) so the route must exist. To keep the cycle small, implement the route file now, then let Task 2.4’s tests drive the edge cases. The route uses `parseBody`, `transaction`, Argon2, opaque sessions, and `requireAuth`.

```ts
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query, transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { parseBody } from '../http/validate.js';
import { hashPassword, verifyPassword } from './password.js';
import { requireAuth, type AuthUser } from './middleware.js';
import { hashSessionToken, newSessionToken } from './session.js';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(10).max(200);

const registerSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(1).max(80),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

const cookieOptions = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: config.sessionTtlDays * 24 * 60 * 60 * 1000,
};

function setSessionCookie(res: import('express').Response, token: string): void {
  res.cookie(config.cookieName, token, cookieOptions);
}

function publicUser(row: AuthUser) {
  return { id: row.id, email: row.email, name: row.name, role: row.role, orgId: row.org_id };
}

function publicOrganization(row: {
  id?: string;
  org_id?: string;
  name?: string;
  organization_name?: string;
  plan_tier: string;
  subscription_status: string;
}) {
  return {
    id: row.id ?? row.org_id,
    name: row.name ?? row.organization_name,
    planTier: row.plan_tier,
    subscriptionStatus: row.subscription_status,
  };
}

authRouter.post('/register', async (req, res, next) => {
  try {
    const input = parseBody(registerSchema, req.body);

    const result = await transaction(async (client) => {
      const org = await client.query(
        `insert into organizations (name) values ($1)
         returning id, name, plan_tier, subscription_status`,
        [input.organizationName],
      );

      const passwordHash = await hashPassword(input.password);
      const user = await client.query(
        `insert into users (org_id, email, name, role, password_hash)
         values ($1, $2, $3, 'owner', $4)
         returning id, org_id, email, name, role`,
        [org.rows[0].id, input.email, input.name, passwordHash],
      );

      const token = newSessionToken();
      const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);
      await client.query(
        `insert into sessions (user_id, token_hash, expires_at)
         values ($1, $2, $3)`,
        [user.rows[0].id, hashSessionToken(token), expiresAt],
      );

      return {
        user: user.rows[0] as AuthUser,
        organization: org.rows[0] as AuthUser,
        token,
      };
    });

    setSessionCookie(res, result.token);
    res.status(201).json({
      user: publicUser(result.user),
      organization: publicOrganization(result.organization),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = parseBody(loginSchema, req.body);

    const found = await query<AuthUser & { password_hash: string }>(
      `select u.id, u.org_id, u.email, u.name, u.role,
              o.name as organization_name, o.plan_tier, o.subscription_status, u.password_hash
       from users u
       join organizations o on o.id = u.org_id
       where u.email = $1`,
      [input.email],
    );

    const user = found.rows[0] as AuthUser & { password_hash: string };
    const valid = user ? await verifyPassword(user.password_hash, input.password) : false;
    if (!user || !valid) {
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password');
    }

    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);
    await query(
      `insert into sessions (user_id, token_hash, expires_at) values ($1, $2, $3)`,
      [user.id, hashSessionToken(token), expiresAt],
    );

    const publicUserRow: AuthUser = {
      id: user.id,
      org_id: user.org_id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization_name: user.organization_name,
      plan_tier: user.plan_tier,
      subscription_status: user.subscription_status,
    };

    setSessionCookie(res, token);
    res.json({
      user: publicUser(publicUserRow),
      organization: publicOrganization(publicUserRow),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.[config.cookieName] as string | undefined;
    if (token) {
      await query('delete from sessions where token_hash = $1', [hashSessionToken(token)]);
    }
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      path: '/',
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = req.user as AuthUser;
    res.json({
      user: publicUser(user),
      organization: publicOrganization(user),
    });
  } catch (err) {
    next(err);
  }
});
```

Run the build/typecheck to catch import/type errors before tests:

```bash
cd /home/aditya/dev/projects/stockpulse-saas/server
npm run build
```

Expected: TypeScript exits 0. If it errors, fix only types/imports; do not skip to tests.

Commit: `git add . && git commit -m "feat(auth): add register, login, logout, and me endpoints"`.

**Task 2.4 — Mount the app, error mapping, CSRF/origin guard, and rate limits (15 min)**
Files: `server/src/app.ts`, `server/src/index.ts` (mount app), `server/tests/auth.test.ts`.

Create `server/src/app.ts`:

```ts
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { config } from './config.js';
import { authRouter } from './auth/routes.js';
import { HttpError } from './http/errors.js';

export const app = express();

app.use(helmet());
app.use(express.json({ limit: '1mb' }));

app.use('/api/auth', authRouter);

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Not found' } });
});

// Central error mapping. Must be the last middleware with 4 arguments.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: 'validation_failed', message: 'Invalid request body', details: err.flatten() },
    });
  }

  const pgCode = (err as { code?: string })?.code;
  if (pgCode === '23505') {
    const constraint = (err as { constraint?: string }).constraint ?? '';
    const code =
      constraint === 'users_email_lower_unique'
        ? 'email_exists'
        : constraint === 'products_org_id_sku_key'
          ? 'sku_exists'
          : constraint === 'suppliers_org_email_unique'
            ? 'supplier_email_exists'
            : 'conflict';
    return res.status(409).json({ error: { code, message: 'Already exists', details: { constraint } } });
  }

  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Internal server error' } });
});
```

`index.ts` must import and call `app.listen`, not define its own routes. Replace the Task 0.2 `index.ts` body with:

```ts
import { app } from './app.js';
import { config } from './config.js';

app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});
```

For now this returns 404 on `/auth/me` because the router is mounted but `cookie-parser` is not yet installed; Task 2.5 adds it. If you prefer, add `cookie-parser` in this task and use it before `/auth`. The important part is the 4-arg error handler and 404 handler.

Write `server/tests/auth.test.ts` with these cases (the first run should fail on `/auth/register` 404 or missing cookie):

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

const agent = request.agent(app);

describe('auth', () => {
  beforeEach(async () => {
    // Truncate tenant tables in a stable order; sessions cascade via users.
    const { pool } = await import('../src/db/pool.js');
    await pool.query(
      'truncate table sales_order_items, sales_orders, stock_movements, products, suppliers, users, sessions, organizations restart identity cascade',
    );
  });

  it('registers an owner, sets an httpOnly cookie, and returns the org', async () => {
    const res = await agent
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({
        organizationName: 'Acme Retail',
        name: 'Ada Owner',
        email: 'ada@acme.test',
        password: 'correct-horse-battery',
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ada@acme.test', role: 'owner' });
    expect(res.body.organization).toMatchObject({ name: 'Acme Retail' });
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rejects duplicate emails with 409 email_exists', async () => {
    const body = {
      organizationName: 'Acme Retail',
      name: 'Ada Owner',
      email: 'dup@acme.test',
      password: 'correct-horse-battery',
    };

    await request(app).post('/api/auth/register').set('Origin', 'http://localhost:5173').send(body);
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({ ...body, organizationName: 'Other Org' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('email_exists');
  });

  it('logs in, returns /me, and logs out', async () => {
    const agent2 = request.agent(app);
    await agent2
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({
        organizationName: 'Acme Retail',
        name: 'Ada Owner',
        email: 'ada@acme.test',
        password: 'correct-horse-battery',
      });

    const me = await agent2.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ada@acme.test');

    await agent2.post('/api/auth/logout');
    const after = await agent2.get('/api/auth/me');
    expect(after.status).toBe(401);
  });
});
```

The paths above are `/api/auth/...`, and `app.ts` mounts the router at `/api/auth`; this is consistent. Do not mix `/auth` and `/api/auth`.

Run:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
npm --prefix server exec -- vitest run tests/auth.test.ts
```

Expected first run: failures for missing `/api/auth/register` (404) or cookie-parser. Fix `app.ts` to mount `/api/auth`, add `cookie-parser` in `index.ts`/`app.ts` before routes (`app.use(cookieParser())`), and add the origin guard below. Then rerun: `Tests 3 passed (3)` (or all assertions green).

Add the origin/CSRF guard before the auth router (state-changing only) and cookie parsing:

```ts
import cookieParser from 'cookie-parser';
app.use(cookieParser());

app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.get('origin');
  if (origin && origin !== config.APP_ORIGIN) {
    return res.status(403).json({ error: { code: 'bad_origin', message: 'Invalid origin' } });
  }
  next();
});
```

`config` exposes `APP_ORIGIN`, `NODE_ENV`, and `RATE_LIMIT_MAX` directly from the parsed Zod object; use those names.

Rate limiting: add `express-rate-limit` per route group in `app.ts` before `/api/auth` (10/15min) and before the rest (300/15min), skipped when `NODE_ENV === 'test'`:

```ts
import rateLimit from 'express-rate-limit';
const limiter = (max: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false });
if (config.NODE_ENV !== 'test') {
  app.use('/api/auth', limiter(10));
  app.use('/api', limiter(config.RATE_LIMIT_MAX));
}
```

Add `nodeEnv` and `rateLimitMax` to `config.ts` (`RATE_LIMIT_MAX` already parsed; expose them). Re-run the auth suite: all pass. Commit: `git add . && git commit -m "feat(auth): mount API, map errors, and add CSRF/rate-limit guards"`.

**Task 2.5 — Auth edge tests: weak password, bad login, unknown user, no cookie, expired session (15 min)**
File: `server/tests/auth-edge.test.ts` (add to the suite).

Add cases:

- Register with 9-character password → `400 validation_failed`.
- Login with wrong password → `401 invalid_credentials`.
- Login with unknown email → `401 invalid_credentials` (same code/message, no user enumeration).
- GET `/api/auth/me` without cookie → `401 unauthorized`.
- Delete the session row directly, then `/me` → `401` (revocation works).
- Expired session: insert a session with `expires_at = now() - interval '1 second'` for the user, set its token cookie, `/me` → `401`. To get the raw token, query `sessions`? The table stores only the hash, so create a token via `newSessionToken()`, insert its hash with the expired timestamp, and set the cookie with that token.
- Cross-origin state change: `POST /api/auth/logout` with `Origin: http://evil.test` → `403 bad_origin` (if the guard is active; allow the case only when the guard is implemented).

Run:

```bash
npm --prefix server exec -- vitest run tests/auth-edge.test.ts
```

Expected: all new cases pass; the full `npm --prefix server run test` still passes. Commit: `git add . && git commit -m "test(auth): cover validation, logout, and expiry"`.

### Phase 3 — Products, stock movements, and tenant isolation (requires PostgreSQL)

**Task 3.1 — Product creation validation and service (15 min)**
Files: `server/src/products/service.ts`, `server/tests/products.test.ts`.

Create `server/src/products/service.ts` with the shared mapper and create/list functions. This is the first real service; use `query`/`transaction` and `HttpError`.

```ts
import { z } from 'zod';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

export const productBaseSchema = z.object({
  sku: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/, 'SKU may contain letters, numbers, dot, underscore, or hyphen'),
  name: z.string().trim().min(1).max(200),
  costPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative decimal with up to 2 places'),
  sellingPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative decimal with up to 2 places'),
  reorderPoint: z.coerce.number().int().min(0).max(1_000_000),
  supplierId: z.string().uuid().nullable().optional(),
});

export const productInputSchema = productBaseSchema.extend({
  active: z.boolean().optional().default(true),
});

// Important: update must NOT inherit the `active` default, otherwise every PATCH
// would set active=true for clients that omit it.
export const updateProductSchema = productBaseSchema.partial();

export type ProductInput = z.infer<typeof productInputSchema>;

export function mapProduct(row: Record<string, any>) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    supplierId: row.supplier_id ?? null,
    supplierName: row.supplier_name ?? null,
    costPrice: row.cost_price,
    sellingPrice: row.selling_price,
    currentStock: row.current_stock,
    reorderPoint: row.reorder_point,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createProduct(orgId: string, input: ProductInput) {
  try {
    const result = await query<Record<string, any>>(
      `insert into products
         (org_id, sku, name, supplier_id, cost_price, selling_price, reorder_point, active)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id, sku, name, supplier_id, cost_price, selling_price,
                 current_stock, reorder_point, active, created_at, updated_at`,
      [
        orgId,
        input.sku.toUpperCase(),
        input.name,
        input.supplierId ?? null,
        input.costPrice,
        input.sellingPrice,
        input.reorderPoint,
        input.active,
      ],
    );
    return mapProduct(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'products_org_id_sku_key') {
      throw new HttpError(409, 'sku_exists', `SKU ${input.sku} already exists in this organization`);
    }
    throw err;
  }
}

export async function listProducts(
  orgId: string,
  filters: { search?: string; lowStock?: boolean; limit: number; offset: number },
) {
  const where: string[] = ['p.org_id = $1'];
  const params: unknown[] = [orgId];
  let idx = 2;

  if (filters.search) {
    where.push(`(p.sku ilike $${idx} or p.name ilike $${idx})`);
    params.push(`%${filters.search}%`);
    idx += 1;
  }
  if (filters.lowStock !== undefined) {
    where.push('(p.current_stock <= p.reorder_point) = $1'.replace('$1', `$${idx}`));
    params.push(filters.lowStock);
    idx += 1;
  }

  const whereSql = where.join(' and ');
  const [items, total] = await Promise.all([
    query<Record<string, any>>(
      `select p.*, s.name as supplier_name
       from products p
       left join suppliers s on s.id = p.supplier_id
       where ${whereSql}
       order by p.name asc
       limit $${idx} offset $${idx + 1}`,
      [...params, filters.limit, filters.offset],
    ),
    query<{ count: string }>(
      `select count(*)::text as count from products p where ${whereSql}`,
      params,
    ),
  ]);

  return {
    items: items.rows.map(mapProduct),
    total: Number(total.rows[0].count),
    limit: filters.limit,
    offset: filters.offset,
  };
}

export async function getProduct(orgId: string, productId: string) {
  const result = await query<Record<string, any>>(
    `select p.*, s.name as supplier_name
     from products p
     left join suppliers s on s.id = p.supplier_id
     where p.id = $1 and p.org_id = $2`,
    [productId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, 'product_not_found', 'Product not found');
  }
  return mapProduct(result.rows[0]);
}

export async function updateProduct(orgId: string, productId: string, input: Partial<ProductInput>) {
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  const set = (column: string, value: unknown) => {
    sets.push(`${column} = $${idx}`);
    params.push(value);
    idx += 1;
  };

  if (input.name !== undefined) set('name', input.name);
  if (input.sku !== undefined) set('sku', input.sku.toUpperCase());
  if (input.costPrice !== undefined) set('cost_price', input.costPrice);
  if (input.sellingPrice !== undefined) set('selling_price', input.sellingPrice);
  if (input.reorderPoint !== undefined) set('reorder_point', input.reorderPoint);
  if (input.supplierId !== undefined) set('supplier_id', input.supplierId);
  if (input.active !== undefined) set('active', input.active);

  if (sets.length === 0) {
    return getProduct(orgId, productId);
  }

  params.push(productId, orgId);
  try {
    const result = await query<Record<string, any>>(
      `update products
       set ${sets.join(', ')}, updated_at = now()
       where id = $${idx} and org_id = $${idx + 1}
       returning id, sku, name, supplier_id, cost_price, selling_price,
                 current_stock, reorder_point, active, created_at, updated_at`,
      params,
    );
    if (result.rowCount === 0) {
      throw new HttpError(404, 'product_not_found', 'Product not found');
    }
    return mapProduct(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'products_org_id_sku_key') {
      throw new HttpError(409, 'sku_exists', `SKU ${input.sku} already exists in this organization`);
    }
    throw err;
  }
}

export async function deactivateProduct(orgId: string, productId: string) {
  return updateProduct(orgId, productId, { active: false });
}
```

Write a first failing test in `server/tests/products.test.ts` for creation and duplicate SKU:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { truncateAll, registerOrg } from './helpers.js';

describe('products', () => {
  beforeEach(truncateAll);

  it('creates a product and returns stock/reorder fields', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const res = await agent.post('/api/products').set('Origin', 'http://localhost:5173').send({
      sku: 'widget-01',
      name: 'Blue Widget',
      costPrice: '10.00',
      sellingPrice: '19.99',
      reorderPoint: 5,
    });

    expect(res.status).toBe(201);
    expect(res.body.sku).toBe('WIDGET-01');
    expect(res.body.currentStock).toBe(0);
    expect(res.body.costPrice).toBe('10.00');
  });

  it('rejects a duplicate SKU in the same org with 409 sku_exists', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const body = { sku: 'DUP-01', name: 'Dup', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 };
    await agent.post('/api/products').set('Origin', 'http://localhost:5173').send(body);
    const res = await agent.post('/api/products').set('Origin', 'http://localhost:5173').send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('sku_exists');
  });
});
```

Create `server/tests/helpers.ts`:

```ts
import request from 'supertest';
import type { app as AppType } from '../src/app.js';
import { pool } from '../src/db/pool.js';

export async function truncateAll() {
  await pool.query(
    'truncate table sales_order_items, sales_orders, stock_movements, products, suppliers, users, sessions, organizations restart identity cascade',
  );
}

export async function registerOrg(
  app: AppType,
  organizationName: string,
  email: string,
  password = 'correct-horse-battery',
) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .set('Origin', 'http://localhost:5173')
    .send({ organizationName, name: 'Test User', email, password });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}
```

Run the new test before creating the routes (expected failure: `/api/products` 404). Then create `server/src/products/routes.ts` and mount it in `app.ts` at `/api/products` with `requireAuth`.

`products/routes.ts` (create/list/get/patch; stock movement comes in 3.3):

```ts
import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { parseBody } from '../http/validate.js';
import {
  createProduct,
  listProducts,
  updateProduct,
  productInputSchema,
  updateProductSchema,
} from './service.js';

export const productsRouter = Router();
productsRouter.use(requireAuth);

productsRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const lowStock =
      req.query.lowStock === undefined
        ? undefined
        : req.query.lowStock === 'true'
          ? true
          : req.query.lowStock === 'false'
            ? false
            : undefined;
    const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
    const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);
    const result = await listProducts(req.user!.org_id, { search, lowStock, limit, offset });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

productsRouter.post('/', async (req, res, next) => {
  try {
    const input = parseBody(productInputSchema, req.body);
    const product = await createProduct(req.user!.org_id, input);
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
});

productsRouter.get('/:id', async (req, res, next) => {
  try {
    const { getProduct } = await import('./service.js');
    res.json(await getProduct(req.user!.org_id, req.params.id));
  } catch (err) {
    next(err);
  }
});

productsRouter.patch('/:id', async (req, res, next) => {
  try {
    const input = parseBody(updateProductSchema, req.body);
    res.json(await updateProduct(req.user!.org_id, req.params.id, input));
  } catch (err) {
    next(err);
  }
});
```

In `app.ts`, add `import { productsRouter } from './products/routes.js';` and `app.use('/api/products', productsRouter);` after the auth router. Add `requireManager` to `auth/middleware.ts` now (owner/manager only; staff get `403 forbidden`) and apply it to `POST /` and `PATCH /:id` so staff can read but not edit products; keep `GET /` and `GET /:id` staff-readable. Re-run the two product tests: expected `Tests 2 passed (2)`.

Commit: `git add . && git commit -m "feat(products): add product CRUD and scoped list"`.

**Task 3.2 — Product detail with movements, patch, and deactivate (10 min)**
Files: `server/src/products/service.ts` (add `getProductDetail`), `server/src/products/routes.ts` (wire detail/movements), `server/tests/products.test.ts` (add cases).

Add to `products/service.ts`:

```ts
export async function getProductDetail(orgId: string, productId: string) {
  const product = await getProduct(orgId, productId);
  const movements = await query<Record<string, any>>(
    `select id, type, quantity, unit_cost, note, reference_type, reference_id, created_by, created_at
     from stock_movements
     where org_id = $1 and product_id = $2
     order by created_at desc, id desc
     limit 50`,
    [orgId, productId],
  );
  return { product, movements: movements.rows };
}
```

In `products/routes.ts`, replace the `GET /:id` handler with `getProductDetail`. Do **not** add the stock-movement route yet; Task 3.3 adds it after the service exists.

Add tests:

- `GET /api/products/:id` returns the product and an empty `movements` array.
- `PATCH /api/products/:id` with `{ sellingPrice: "24.99", reorderPoint: 8 }` returns the updated values and preserves `currentStock`.
- `PATCH` with `{ active: false }` deactivates; `GET /api/products/:id` still returns it (soft delete), but `GET /api/products` no longer lists it by default. Implement that by adding `p.active = true` to the base `where` array and, when `req.query.includeInactive === 'true'`, skipping it; use the next free parameter index for the extra condition. Test both: default list excludes the deactivated product, `includeInactive=true` includes it, and detail still returns 200.
- Cross-tenant: org B GET org A product id → `404 product_not_found`.

Expected all pass. Commit: `git add . && git commit -m "feat(products): add detail, patch, deactivate, and scoping"`.

**Task 3.3 — Atomic stock movement service (20 min; TDD)**
Files: `server/src/movements/service.ts`, `server/tests/stock-movements.test.ts`.

Create `server/src/movements/service.ts` with the signed-quantity transaction from §8’s design. Key points: `SELECT ... FOR UPDATE` on the product, validate the new stock is non-negative, update `current_stock`, insert the movement with the signed quantity, and return the movement.

Expose it in `server/src/products/routes.ts` as `POST /:id/stock-movements`, guarded by `requireManager` (staff get `403 forbidden`). The handler parses `stockMovementSchema`, calls `addStockMovement(req.user!.org_id, req.params.id, input, req.user!.id)`, and returns `201` with the movement.

```ts
import { transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { z } from 'zod';

export const stockMovementSchema = z
  .object({
    type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
    quantity: z.number().int(),
    note: z.string().trim().max(500).optional(),
    unitCost: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'IN' || val.type === 'OUT') {
      if (val.quantity <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${val.type} quantity must be positive` });
      }
    }
    if (val.type === 'ADJUSTMENT' && val.quantity === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ADJUSTMENT quantity must not be zero' });
    }
  });

export type StockMovementInput = z.infer<typeof stockMovementSchema>;

export async function addStockMovement(
  orgId: string,
  productId: string,
  input: StockMovementInput,
  userId: string,
) {
  return transaction(async (client) => {
    const product = await client.query<{ id: string; name: string; current_stock: number }>(
      `select id, name, current_stock from products where id = $1 and org_id = $2 for update`,
      [productId, orgId],
    );
    if (product.rowCount === 0) {
      throw new HttpError(404, 'product_not_found', 'Product not found');
    }

    const p = product.rows[0];
    let signed: number;
    if (input.type === 'IN') signed = input.quantity;
    else if (input.type === 'OUT') signed = -input.quantity;
    else signed = input.quantity;

    const nextStock = p.current_stock + signed;
    if (nextStock < 0) {
      throw new HttpError(
        409,
        'insufficient_stock',
        `Cannot reduce ${p.name} below 0`,
        { currentStock: p.current_stock, requested: Math.abs(signed) },
      );
    }

    await client.query(
      `update products set current_stock = $1, updated_at = now() where id = $2`,
      [nextStock, p.id],
    );

    const movement = await client.query<Record<string, any>>(
      `insert into stock_movements
         (org_id, product_id, type, quantity, unit_cost, note, created_by)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id, org_id, product_id, type, quantity, unit_cost, note,
                 reference_type, reference_id, created_by, created_at`,
      [orgId, p.id, input.type, signed, input.unitCost ?? null, input.note ?? null, userId],
    );

    return movement.rows[0];
  });
}
```

Write failing tests first in `server/tests/stock-movements.test.ts`:

- IN 5 on a product with stock 2 → 201, response `quantity: 5`, product `currentStock: 7` (re-fetch).
- OUT 3 → 201, response `quantity: -3`, stock 4.
- OUT 99 with stock 4 → 409 `insufficient_stock`, stock unchanged, no new movement.
- ADJUSTMENT -2 → 201, `quantity: -2`, stock reduced by 2.
- ADJUSTMENT +2 → 201, stock increased.
- Cross-tenant movement on another org's product → 404.
- Invalid `OUT` with quantity 0 or negative → 400 `validation_failed`.

Run before creating the service/route: expected failures (module/route missing). Implement, rerun: all pass. Commit: `git add . && git commit -m "feat(stock): add atomic stock movements with row locking"`.

**Task 3.4 — Consistency, concurrency, and duplicate-movement safety (15 min)**
Files: `server/tests/stock-movements.test.ts` (append), optionally `server/tests/concurrency.test.ts`.

Add:

- After a mixed sequence of IN/OUT/ADJUSTMENT, run the consistency query (§1.3) and expect zero rows.
- Concurrent OUTs: create a product with stock 10, fire two simultaneous `POST /api/products/:id/stock-movements` with `type: OUT, quantity: 6` using two agents. Exactly one returns 201 and one 409; final stock is 4. This proves row locking. If both succeed, the transaction/lock is wrong.
- A failed insufficient-stock request leaves `stock_movements` count unchanged for that product.

Expected: all pass; full suite still green. Commit: `git add . && git commit -m "test(stock): cover concurrency and stock consistency"`.

**Task 3.5 — Product tenant-isolation matrix (10 min)**
File: `server/tests/tenant-isolation.test.ts`.

Create two orgs via `registerOrg`. Org A creates a product. As org B, assert all of these are `404`:

- `GET /api/products/:aProductId`
- `PATCH /api/products/:aProductId` with `{ name: "hacked" }`
- `POST /api/products/:aProductId/stock-movements` with `{ type: "IN", quantity: 1 }`

Also assert org B’s list does not contain the product. Then delete/clean via `truncateAll` in `beforeEach`.

Expected: 404s and no leak; full suite passes. Commit: `git add . && git commit -m "test(tenant): cover product isolation"`.

### Phase 4 — Suppliers and supplier assignment (requires PostgreSQL)

**Task 4.1 — Supplier service, routes, and CRUD tests (15 min)**
Files: `server/src/suppliers/service.ts`, `server/src/suppliers/routes.ts`, `server/tests/suppliers.test.ts`, `server/tests/helpers.ts` (add `truncateAll` already covers suppliers).

Create `server/src/suppliers/service.ts`:

```ts
import { z } from 'zod';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

const supplierBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  contactEmail: z.string().trim().toLowerCase().email().nullable().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).optional(),
  active: z.boolean().optional(),
});

export const supplierInputSchema = supplierBaseSchema.extend({
  leadTimeDays: z.coerce.number().int().min(0).max(365).default(7),
});

export const updateSupplierSchema = supplierBaseSchema.partial();

export type SupplierInput = z.infer<typeof supplierInputSchema>;

function mapSupplier(row: Record<string, any>) {
  return {
    id: row.id,
    name: row.name,
    contactEmail: row.contact_email,
    leadTimeDays: row.lead_time_days,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createSupplier(orgId: string, input: SupplierInput) {
  try {
    const result = await query<Record<string, any>>(
      `insert into suppliers (org_id, name, contact_email, lead_time_days)
       values ($1, $2, $3, $4)
       returning id, name, contact_email, lead_time_days, active, created_at, updated_at`,
      [orgId, input.name, input.contactEmail ?? null, input.leadTimeDays ?? 7],
    );
    return mapSupplier(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'suppliers_org_email_unique') {
      throw new HttpError(409, 'supplier_email_exists', 'That supplier email already exists in this organization');
    }
    throw err;
  }
}

export async function listSuppliers(orgId: string) {
  const result = await query<Record<string, any>>(
    `select id, name, contact_email, lead_time_days, active, created_at, updated_at
     from suppliers
     where org_id = $1
     order by active desc, name asc`,
    [orgId],
  );
  return { items: result.rows.map(mapSupplier) };
}

export async function updateSupplier(orgId: string, supplierId: string, input: Partial<SupplierInput>) {
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  const set = (column: string, value: unknown) => {
    sets.push(`${column} = $${idx}`);
    params.push(value);
    idx += 1;
  };

  if (input.name !== undefined) set('name', input.name);
  if (input.contactEmail !== undefined) set('contact_email', input.contactEmail);
  if (input.leadTimeDays !== undefined) set('lead_time_days', input.leadTimeDays);
  if (input.active !== undefined) set('active', input.active);

  if (sets.length === 0) {
    const current = await query<Record<string, any>>(
      `select id, name, contact_email, lead_time_days, active, created_at, updated_at
       from suppliers where id = $1 and org_id = $2`,
      [supplierId, orgId],
    );
    if (current.rowCount === 0) throw new HttpError(404, 'supplier_not_found', 'Supplier not found');
    return mapSupplier(current.rows[0]);
  }

  params.push(supplierId, orgId);
  try {
    const result = await query<Record<string, any>>(
      `update suppliers
       set ${sets.join(', ')}, updated_at = now()
       where id = $${idx} and org_id = $${idx + 1}
       returning id, name, contact_email, lead_time_days, active, created_at, updated_at`,
      params,
    );
    if (result.rowCount === 0) throw new HttpError(404, 'supplier_not_found', 'Supplier not found');
    return mapSupplier(result.rows[0]);
  } catch (err) {
    const e = err as { code?: string; constraint?: string };
    if (e.code === '23505' && e.constraint === 'suppliers_org_email_unique') {
      throw new HttpError(409, 'supplier_email_exists', 'That supplier email already exists in this organization');
    }
    throw err;
  }
}

export async function deactivateSupplier(orgId: string, supplierId: string) {
  return updateSupplier(orgId, supplierId, { active: false });
}
```

`active` is part of the base schema so PATCH can deactivate a supplier; create still defaults `leadTimeDays` to 7.

Create `server/src/suppliers/routes.ts`:

```ts
import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { parseBody } from '../http/validate.js';
import {
  createSupplier,
  listSuppliers,
  updateSupplier,
  supplierInputSchema,
  updateSupplierSchema,
} from './service.js';

export const suppliersRouter = Router();
suppliersRouter.use(requireAuth);

suppliersRouter.get('/', async (req, res, next) => {
  try {
    res.json(await listSuppliers(req.user!.org_id));
  } catch (err) {
    next(err);
  }
});

suppliersRouter.post('/', async (req, res, next) => {
  try {
    const input = parseBody(supplierInputSchema, req.body);
    res.status(201).json(await createSupplier(req.user!.org_id, input));
  } catch (err) {
    next(err);
  }
});

suppliersRouter.patch('/:id', async (req, res, next) => {
  try {
    const input = parseBody(updateSupplierSchema, req.body);
    res.json(await updateSupplier(req.user!.org_id, req.params.id, input));
  } catch (err) {
    next(err);
  }
});
```

Apply `requireManager` to the supplier POST/PATCH routes so staff can list but not edit suppliers. Mount in `app.ts`: `import { suppliersRouter } ...; app.use('/api/suppliers', suppliersRouter);`.

Write `server/tests/suppliers.test.ts` with:

- create returns 201, default `leadTimeDays: 7`, `active: true`.
- duplicate contact email in same org → 409 `supplier_email_exists`.
- PATCH name/lead time/active works.
- GET list scoped to org; org B cannot PATCH org A supplier → 404.
- cross-org create with a supplierId? Suppliers have no supplierId; not applicable.

Expected all pass. Commit: `git add . && git commit -m "feat(suppliers): add supplier CRUD and scoping"`.

**Task 4.2 — Prevent cross-tenant supplier links and test assignment (10 min)**
Files: `server/src/products/service.ts`, `server/tests/suppliers.test.ts` (append).

This is a security fix: `createProduct`/`updateProduct` currently accept any UUID `supplierId`. Add:

```ts
async function assertSupplierInOrg(orgId: string, supplierId: string | null | undefined) {
  if (supplierId === undefined || supplierId === null) return;
  const result = await query<{ id: string }>(
    'select id from suppliers where id = $1 and org_id = $2',
    [supplierId, orgId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(422, 'supplier_not_found', 'Supplier not found in this organization');
  }
}
```

Call it in `createProduct` before the insert (`await assertSupplierInOrg(orgId, input.supplierId)`) and in `updateProduct` when `input.supplierId !== undefined` before building the update. Then add tests:

- Create supplier S in org A, product P in org A, PATCH P `{ supplierId: S.id }` → 200 and detail shows `supplierName`.
- Org B tries to PATCH its product with org A’s supplier id → 422 `supplier_not_found`.
- Org A tries to link org B’s supplier → 422.

Expected pass. Commit: `git add . && git commit -m "fix(products): restrict supplier links to the same organization"`.

### Phase 5 — Sales orders and atomic stock decrements (requires PostgreSQL)

**Task 5.1 — Order input schema, money helpers, and create-draft service (20 min)**
Files: `server/src/orders/service.ts`, `server/src/orders/routes.ts`, `server/tests/orders.test.ts`, `server/src/http/money.ts` (new).

Create `server/src/http/money.ts`:

```ts
export function toCents(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error(`Invalid money: ${value}`);
  const [whole, frac = ''] = value.split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function sumCents(values: string[]): number {
  return values.reduce((sum, value) => sum + toCents(value), 0);
}
```

Create `server/src/orders/service.ts` with `orderInputSchema` and `createDraftOrder`:

```ts
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { query, transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { fromCents, sumCents, toCents } from '../http/money.js';

export const orderInputSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  customerEmail: z.string().trim().toLowerCase().email().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive().max(1_000_000),
      }),
    )
    .min(1)
    .max(100),
});

function orderNumber(): string {
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `ORD-${day}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function createDraftOrder(orgId: string, userId: string, input: z.infer<typeof orderInputSchema>) {
  // Aggregate duplicate product lines so unique(order_id, product_id) cannot fire.
  const merged = new Map<string, number>();
  for (const item of input.items) {
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  }
  const productIds = [...merged.keys()];

  const products = await query<Record<string, any>>(
    `select id, selling_price, active from products
     where id = any($1::uuid[]) and org_id = $2 and active`,
    [productIds, orgId],
  );
  if (products.rowCount !== productIds.length) {
    const found = new Set(products.rows.map((r) => r.id));
    const missing = productIds.filter((id) => !found.has(id));
    throw new HttpError(422, 'invalid_products', 'One or more products not found or inactive', { productIds: missing });
  }
  const priceByProduct = new Map(products.rows.map((r) => [r.id, r.selling_price as string]));

  const lines = [...merged.entries()].map(([productId, quantity]) => ({
    productId,
    quantity,
    unitPrice: priceByProduct.get(productId)!,
  }));
  const subtotalCents = lines.reduce((sum, line) => sum + toCents(line.unitPrice) * line.quantity, 0);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await transaction(async (client) => {
        const number = orderNumber();
        const order = await client.query<Record<string, any>>(
          `insert into sales_orders
             (org_id, order_number, customer_name, customer_email, status, subtotal, created_by)
           values ($1, $2, $3, $4, 'DRAFT', $5, $6)
           returning id, org_id, order_number, customer_name, customer_email, status,
                     subtotal, created_at, confirmed_at, cancelled_at`,
          [orgId, number, input.customerName, input.customerEmail ?? null, fromCents(subtotalCents), userId],
        );

        for (const line of lines) {
          await client.query(
            `insert into sales_order_items
               (org_id, order_id, product_id, quantity, unit_price)
             values ($1, $2, $3, $4, $5)`,
            [orgId, order.rows[0].id, line.productId, line.quantity, line.unitPrice],
          );
        }

        const items = await client.query<Record<string, any>>(
          `select i.id, i.product_id, p.sku, p.name, i.quantity, i.unit_price, i.line_total
           from sales_order_items i
           join products p on p.id = i.product_id
           where i.order_id = $1
           order by i.id asc`,
          [order.rows[0].id],
        );

        return { ...order.rows[0], items: items.rows };
      });
    } catch (err) {
      const e = err as { code?: string; constraint?: string };
      if (e.code === '23505' && e.constraint === 'sales_orders_org_id_order_number_key') continue;
      throw err;
    }
  }

  throw new HttpError(500, 'order_number_collision', 'Could not allocate an order number');
}
```

Note: the auto-generated unique constraint for `unique (org_id, order_number)` is typically `sales_orders_org_id_order_number_key`. If your PostgreSQL names it differently, log the actual constraint name and use that in the retry check.

Write tests in `server/tests/orders.test.ts`:

- create a product via API, IN 10 via stock movement, then create a draft order for 3; expect 201, status DRAFT, subtotal `3 * sellingPrice`, items length 1, stock unchanged (10).
- duplicate product lines in one request aggregate to one item and the correct quantity.
- unknown product → 422 `invalid_products`.
- empty items → 400 `validation_failed`.

Expected first run failures (no route/service), then pass. Commit: `git add . && git commit -m "feat(orders): add draft sales orders"`.

**Task 5.2 — Confirm order with stock check, decrement, and OUT movements (25 min)**
Files: `server/src/orders/service.ts`, `server/src/orders/routes.ts`, `server/tests/orders.test.ts`.

Add `confirmOrder` and use the `requireManager` guard added in Task 3.1 (owner/manager only; staff get `403 forbidden`).

```ts
export const requireManager = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role === 'owner' || req.user?.role === 'manager') {
    next();
    return;
  }
  res.status(403).json({ error: { code: 'forbidden', message: 'Manager or owner role required' } });
};
```

`confirmOrder` implementation:

```ts
export async function confirmOrder(orgId: string, orderId: string, userId: string) {
  return transaction(async (client) => {
    const orderResult = await client.query<Record<string, any>>(
      `select * from sales_orders where id = $1 and org_id = $2 for update`,
      [orderId, orgId],
    );
    if (orderResult.rowCount === 0) {
      throw new HttpError(404, 'order_not_found', 'Order not found');
    }
    const order = orderResult.rows[0];

    if (order.status === 'CONFIRMED') {
      throw new HttpError(409, 'order_already_confirmed', 'Order is already confirmed');
    }
    if (order.status === 'CANCELLED') {
      throw new HttpError(409, 'order_cancelled', 'Order is cancelled');
    }

    const items = await client.query<Record<string, any>>(
      `select i.product_id, i.quantity, p.name, p.current_stock, p.active
       from sales_order_items i
       join products p on p.id = i.product_id
       where i.order_id = $1
       for update of p`,
      [orderId],
    );

    if (items.rows.some((row) => !row.active)) {
      throw new HttpError(409, 'product_inactive', 'One or more products are inactive');
    }

    for (const item of items.rows) {
      if (item.current_stock < item.quantity) {
        throw new HttpError(
          409,
          'insufficient_stock',
          `Not enough stock for ${item.name}`,
          { productName: item.name, required: item.quantity, available: item.current_stock },
        );
      }
    }

    for (const item of items.rows) {
      await client.query(
        `update products set current_stock = current_stock - $1, updated_at = now() where id = $2`,
        [item.quantity, item.product_id],
      );
      await client.query(
        `insert into stock_movements
           (org_id, product_id, type, quantity, reference_type, reference_id, note, created_by)
         values ($1, $2, 'OUT', $3, 'ORDER', $4, $5, $6)`,
        [orgId, item.product_id, -item.quantity, orderId, `Order ${order.order_number}`, userId],
      );
    }

    const updated = await client.query<Record<string, any>>(
      `update sales_orders set status = 'CONFIRMED', confirmed_at = now()
       where id = $1 returning *`,
      [orderId],
    );

    const orderItems = await client.query<Record<string, any>>(
      `select i.product_id, p.sku, p.name, i.quantity, i.unit_price, i.line_total
       from sales_order_items i
       join products p on p.id = i.product_id
       where i.order_id = $1
       order by i.id asc`,
      [orderId],
    );

    return { ...updated.rows[0], items: orderItems.rows };
  });
}
```

Add routes:

```ts
ordersRouter.use(requireAuth);

ordersRouter.get('/', async (req, res, next) => {
  try {
    const status = req.query.status;
    // list query filtered by org and optional status; return items with totals
  } catch (err) { next(err); }
});

ordersRouter.post('/', async (req, res, next) => {
  try {
    const input = parseBody(orderInputSchema, req.body);
    res.status(201).json(await createDraftOrder(req.user!.org_id, req.user!.id, input));
  } catch (err) { next(err); }
});

ordersRouter.get('/:id', async (req, res, next) => {
  try {
    // get order + items + movements scoped to org; 404 if not found
  } catch (err) { next(err); }
});

ordersRouter.post('/:id/confirm', requireManager, async (req, res, next) => {
  try {
    res.json(await confirmOrder(req.user!.org_id, req.params.id, req.user!.id));
  } catch (err) { next(err); }
});
```

Write tests:

- Confirm a 3-unit order from stock 10: 200, status CONFIRMED, product stock 7, two stock movements? One OUT with quantity -3, `reference_type='ORDER'`, `reference_id=orderId`.
- Confirm with insufficient stock: product stock 2, order 5 → 409 `insufficient_stock`, stock still 2, no new OUT movement, order still DRAFT.
- Double confirm: second request → 409 `order_already_confirmed`, stock unchanged.
- Staff creates a draft but cannot confirm → 403 `forbidden`.
- Cross-org confirm → 404.
- After confirm, consistency query returns zero rows.

Expected pass. Commit: `git add . && git commit -m "feat(orders): atomically confirm orders and decrement stock"`.

**Task 5.3 — Cancel orders and reversal movements (15 min)**
Files: `server/src/orders/service.ts`, `server/src/orders/routes.ts`, `server/tests/orders.test.ts`.

Add `cancelOrder`:

```ts
export async function cancelOrder(orgId: string, orderId: string, userId: string) {
  return transaction(async (client) => {
    const orderResult = await client.query<Record<string, any>>(
      `select * from sales_orders where id = $1 and org_id = $2 for update`,
      [orderId, orgId],
    );
    if (orderResult.rowCount === 0) {
      throw new HttpError(404, 'order_not_found', 'Order not found');
    }
    const order = orderResult.rows[0];

    if (order.status === 'CANCELLED') {
      throw new HttpError(409, 'order_cancelled', 'Order is already cancelled');
    }

    if (order.status === 'CONFIRMED') {
      const items = await client.query<Record<string, any>>(
        `select product_id, quantity from sales_order_items where order_id = $1 for update`,
        [orderId],
      );
      for (const item of items.rows) {
        await client.query(
          `update products set current_stock = current_stock + $1, updated_at = now() where id = $2`,
          [item.quantity, item.product_id],
        );
        await client.query(
          `insert into stock_movements
             (org_id, product_id, type, quantity, reference_type, reference_id, note, created_by)
           values ($1, $2, 'ADJUSTMENT', $3, 'ORDER_CANCELLATION', $4, $5, $6)`,
          [orgId, item.product_id, item.quantity, orderId, `Cancelled order ${order.order_number}`, userId],
        );
      }
    }

    const updated = await client.query<Record<string, any>>(
      `update sales_orders
       set status = 'CANCELLED', cancelled_at = now()
       where id = $1 returning *`,
      [orderId],
    );

    return updated.rows[0];
  });
}
```

Add `POST /:id/cancel` with `requireManager`, and tests:

- Cancel a DRAFT → 200 CANCELLED, stock unchanged, no new movements.
- Cancel a CONFIRMED order → stock restored exactly, one ADJUSTMENT movement per line with positive quantity and `reference_type='ORDER_CANCELLATION'`.
- Cancel twice → 409 `order_cancelled`.
- Cross-org cancel → 404.
- Consistency query still zero rows.

Expected pass. Commit: `git add . && git commit -m "feat(orders): add cancellation and stock reversals"`.

**Task 5.4 — Order list/detail endpoints and final order suite (10 min)**
Files: `server/src/orders/service.ts` (list/get), `server/src/orders/routes.ts`, `server/tests/orders.test.ts`.

Add `listOrders(orgId, status?)` and `getOrderDetail(orgId, orderId)`:

- List: `select o.*, (select count(*) from sales_order_items i where i.order_id = o.id)::int as item_count from sales_orders o where o.org_id = $1 and ($2::text is null or o.status = $2) order by o.created_at desc limit 100`.
- Detail: order + items with product names + latest 50 movements for those products? Simpler: order + items; include movements for the order via `stock_movements.reference_id = orderId` (both confirm and cancellation). Return `movements`.
- Routes `GET /api/orders` and `GET /api/orders/:id`.

Add tests for list filtering (`DRAFT`, `CONFIRMED`), detail includes items/movements, and cross-org detail/list isolation. Run the full server suite; expected all green. Commit: `git add . && git commit -m "feat(orders): add list and detail endpoints"`.

### Phase 6 — Dashboard, reorder intelligence, and optional AI explanation (requires PostgreSQL)

**Task 6.1 — Dashboard endpoint and metrics tests (15 min)**
Files: `server/src/dashboard/service.ts`, `server/src/dashboard/routes.ts`, `server/tests/dashboard.test.ts`.

Create `server/src/dashboard/service.ts`:

```ts
import { query } from '../db/pool.js';

export async function getDashboard(orgId: string) {
  const [stats, lowStock, recentMovements, soldToday] = await Promise.all([
    query<Record<string, any>>(
      `select
         count(*) filter (where active)::int as active_products,
         count(*) filter (where active and current_stock <= reorder_point)::int as low_stock_count,
         count(*) filter (where active and current_stock = 0)::int as stockout_count,
         coalesce(round(sum(current_stock * cost_price)::numeric, 2), 0) as stock_value
       from products
       where org_id = $1 and active`,
      [orgId],
    ),
    query<Record<string, any>>(
      `select id, sku, name, current_stock, reorder_point
       from products
       where org_id = $1 and active and current_stock <= reorder_point
       order by (current_stock - reorder_point) asc
       limit 8`,
      [orgId],
    ),
    query<Record<string, any>>(
      `select m.id, m.type, m.quantity, m.created_at,
              p.id as product_id, p.sku, p.name
       from stock_movements m
       join products p on p.id = m.product_id
       where m.org_id = $1
       order by m.created_at desc, m.id desc
       limit 10`,
      [orgId],
    ),
    query<{ units_sold_today: string }>(
      `select coalesce(sum(-m.quantity), 0)::text as units_sold_today
       from stock_movements m
       join products p on p.id = m.product_id
       where m.org_id = $1
         and m.type = 'OUT'
         and m.created_at >= date_trunc('day', now())`,
      [orgId],
    ),
  ]);

  return {
    stats: {
      activeProducts: Number(stats.rows[0]?.active_products ?? 0),
      lowStockCount: Number(stats.rows[0]?.low_stock_count ?? 0),
      stockoutCount: Number(stats.rows[0]?.stockout_count ?? 0),
      stockValue: stats.rows[0]?.stock_value ?? '0.00',
    },
    lowStock: lowStock.rows,
    recentMovements: recentMovements.rows,
    unitsSoldToday: Number(soldToday.rows[0]?.units_sold_today ?? 0),
  };
}
```

Create `server/src/dashboard/routes.ts`:

```ts
import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { getDashboard } from './service.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await getDashboard(_req.user!.org_id));
  } catch (err) {
    next(err);
  }
});
```

Mount in `app.ts`: `import { dashboardRouter } ...; app.use('/api/dashboard', dashboardRouter);`.

Tests in `server/tests/dashboard.test.ts`:

- Register/create products via API; make one low (`stock 3, reorder 10`) and one healthy (`stock 50, reorder 10`). Do not add stock to the low product.
- `GET /api/dashboard` expects `stats.activeProducts`, `lowStockCount` (1), `stockoutCount`, `stockValue` equals sum of stock × cost (within a cent), `unitsSoldToday` after an OUT, and `recentMovements` length > 0.
- Cross-org: org B dashboard does not include org A products; `lowStock` is empty if no products.
- Empty org: zeros and empty arrays, no 500.

Expected pass. Commit: `git add . && git commit -m "feat(dashboard): add tenant-scoped metrics"`.

**Task 6.2 — Rule-based reorder suggestions and formula tests (15 min)**
Files: `server/src/reorder/service.ts`, `server/src/reorder/routes.ts`, `server/tests/reorder.test.ts`.

Create `server/src/reorder/service.ts`:

```ts
import { query } from '../db/pool.js';

export type ReorderSuggestion = {
  productId: string;
  sku: string;
  name: string;
  currentStock: number;
  reorderPoint: number;
  leadTimeDays: number;
  avgDailyDemand: number;
  suggestedQuantity: number;
  engine: 'rules';
  reason: string;
};

export async function getReorderSuggestions(orgId: string): Promise<ReorderSuggestion[]> {
  const result = await query<Record<string, any>>(
    `select p.id, p.sku, p.name, p.current_stock, p.reorder_point,
            coalesce(s.lead_time_days, 7)::int as lead_time_days,
            coalesce(sum(case when m.type = 'OUT' then -m.quantity else 0 end), 0)::int as outbound_30d
     from products p
     left join suppliers s on s.id = p.supplier_id
     left join stock_movements m
       on m.product_id = p.id
      and m.org_id = p.org_id
      and m.type = 'OUT'
      and m.created_at >= now() - interval '30 days'
     where p.org_id = $1
       and p.active
       and p.current_stock <= p.reorder_point
     group by p.id, s.lead_time_days
     order by (p.current_stock - p.reorder_point) asc`,
    [orgId],
  );

  return result.rows.map((row) => {
    const currentStock = Number(row.current_stock);
    const reorderPoint = Number(row.reorder_point);
    const leadTimeDays = Number(row.lead_time_days);
    const outbound30d = Number(row.outbound_30d);
    const avgDailyDemand = outbound30d / 30;
    const target = reorderPoint + avgDailyDemand * (leadTimeDays + 7);
    const suggestedQuantity = Math.max(0, Math.ceil(target - currentStock));

    return {
      productId: row.id,
      sku: row.sku,
      name: row.name,
      currentStock,
      reorderPoint,
      leadTimeDays,
      avgDailyDemand: Number(avgDailyDemand.toFixed(3)),
      suggestedQuantity,
      engine: 'rules' as const,
      reason:
        `Stock ${currentStock} is at/below reorder point ${reorderPoint}; ` +
        `${avgDailyDemand.toFixed(2)} units/day over 30 days plus a ${leadTimeDays}-day lead time and a 7-day review buffer ` +
        `implies a target of ${target.toFixed(2)}.`,
    };
  });
}
```

Create `server/src/reorder/routes.ts`:

```ts
import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { getReorderSuggestions } from './service.js';

export const reorderRouter = Router();
reorderRouter.use(requireAuth);

reorderRouter.get('/suggestions', async (req, res, next) => {
  try {
    const items = await getReorderSuggestions(req.user!.org_id);
    res.json({ engine: 'rules', items });
  } catch (err) {
    next(err);
  }
});
```

Mount at `/api/reorder`.

Tests:

- Product with stock 3, reorder 10, supplier lead time 7, and 30 OUT units over 30 days (insert movements via API or SQL) → suggestion `suggestedQuantity` equals `ceil((10 + (30/30)*(7+7)) - 3)` = `ceil(24 - 3)` = 21. (30 OUT units over 30 days = 1/day; target 10 + 14 = 24; 24 - 3 = 21.)
- Product with stock 50, reorder 10 → excluded.
- Product with no supplier → uses default lead time 7 and is still suggested if low.
- Product with no OUT history but low stock → avg 0, suggested = `reorderPoint - currentStock` (or target based only on reorder point).
- Cross-org suggestions do not include other org’s products.

Expected pass. Commit: `git add . && git commit -m "feat(reorder): add rule-based low-stock suggestions"`.

**Task 6.3 — Optional AI explainer with fake-provider tests (15 min)**
Files: `server/src/ai/explainer.ts`, `server/tests/ai-explainer.test.ts`.

Create `server/src/ai/explainer.ts`:

```ts
import { config } from '../config.js';
import type { ReorderSuggestion } from '../reorder/service.js';

export async function explainSuggestions(
  suggestions: ReorderSuggestion[],
): Promise<string[]> {
  if (!config.AI_ENABLED || !config.OPENAI_API_KEY) {
    return suggestions.map((s) => s.reason);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.OPENAI_MODEL,
        max_tokens: 200,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              'You are an inventory analyst. Explain each reorder suggestion in at most two sentences using only the numbers provided. Do not invent demand or lead times.',
          },
          {
            role: 'user',
            content: JSON.stringify(
              suggestions.map((s) => ({
                sku: s.sku,
                currentStock: s.currentStock,
                reorderPoint: s.reorderPoint,
                leadTimeDays: s.leadTimeDays,
                avgDailyDemand: s.avgDailyDemand,
                suggestedQuantity: s.suggestedQuantity,
              })),
            ),
          },
        ],
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);
    if (!response.ok) throw new Error(`OpenAI responded ${response.status}`);

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('OpenAI returned empty content');

    return suggestions.map(() => text);
  } catch {
    // Never fail the whole reorder page because an optional explanation failed.
    return suggestions.map((s) => s.reason);
  }
}
```

Update `reorder/routes.ts` so `?explain=true` calls `explainSuggestions` and attaches `explanation` to each item:

```ts
import { explainSuggestions } from '../ai/explainer.js';

// inside the handler, after getReorderSuggestions:
const items = req.query.explain === 'true'
  ? await explainSuggestions(suggestions)
  : suggestions.map((s) => s.reason);
res.json({
  engine: 'rules',
  items: suggestions.map((s, i) => ({ ...s, explanation: items[i] })),
});
```

Test `server/tests/ai-explainer.test.ts`:

- With `AI_ENABLED=false` (or no key), `explainSuggestions` returns the rule reasons and does not call fetch. Stub `global.fetch` to throw if called.
- With `AI_ENABLED=true` and a key, mock `global.fetch` to return `{ ok: true, json: async () => ({ choices: [{ message: { content: 'Reorder soon.' } }] }) }`; expect the same text for each suggestion.
- Mock fetch to return `{ ok: false, status: 500 }`; expect fallback rule reasons, no throw.
- Mock fetch to hang? Use `AbortController`/timeout is hard in a unit test; skip the hang case and rely on the 500/fallback.

Expected pass. Commit: `git add . && git commit -m "feat(ai): add optional reorder explanation with fallback"`.

**Task 6.4 — Wire dashboard/reorder/AI, run full suite, commit (10 min)**
Files: `server/src/app.ts`, `server/tests/full-suite.test.ts` optional.

Mount `dashboardRouter` at `/api/dashboard` and `reorderRouter` at `/api/reorder`. Add one smoke test:

- Register org, create product, IN stock, set reorder point high, `GET /api/reorder/suggestions` returns one item with `engine: "rules"` and a non-empty reason; `GET /api/dashboard` returns the product in `lowStock`.
- Run `npm --prefix server run test`; expect all test files passed. Commit: `git add . && git commit -m "feat: wire dashboard and reorder endpoints"`.

### Phase 7 — React frontend vertical slices (browser required)

The web app uses React 18 + TypeScript + Vite, `react-router-dom`, and TanStack Query. Install the query client in Task 7.1. There is no UI component library: use plain CSS and semantic HTML so the design stays consistent and accessible.

**Task 7.1 — API client, auth context, routes, and query provider (20 min)**
Files: `web/src/api/client.ts`, `web/src/auth/AuthContext.tsx`, `web/src/auth/RequireAuth.tsx`, `web/src/App.tsx`, `web/src/main.tsx`.

From `web/`:

```bash
npm install @tanstack/react-query
```

Create `web/src/api/client.ts`:

```ts
const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code ?? 'request_failed',
      data?.error?.message ?? 'Request failed',
      data?.error?.details,
    );
  }

  return data as T;
}
```

Create `web/src/auth/AuthContext.tsx`:

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/client';

export type User = {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'manager' | 'staff';
  orgId: string;
};

export type Organization = {
  id: string;
  name: string;
  planTier: string;
  subscriptionStatus: string;
};

export type Me = { user: User; organization: Organization };

type AuthContextValue = {
  user: User | null;
  organization: Organization | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    organizationName: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api<Me>('/auth/me')
      .then((me) => {
        if (!active) return;
        setUser(me.user);
        setOrganization(me.organization);
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setOrganization(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function login(email: string, password: string) {
    const me = await api<Me>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(me.user);
    setOrganization(me.organization);
  }

  async function register(input: {
    organizationName: string;
    name: string;
    email: string;
    password: string;
  }) {
    const me = await api<Me>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setUser(me.user);
    setOrganization(me.organization);
  }

  async function logout() {
    await api<void>('/auth/logout', { method: 'POST' });
    setUser(null);
    setOrganization(null);
  }

  return (
    <AuthContext.Provider value={{ user, organization, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
```

Create `web/src/auth/RequireAuth.tsx`:

```tsx
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="center-screen">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
}
```

Create `web/src/App.tsx` with a layout shell (sidebar/top nav: Dashboard, Products, Suppliers, Orders; logout button) and routes:

```tsx
<Routes>
  <Route path="/login" element={<Login />} />
  <Route path="/register" element={<Register />} />
  <Route element={<RequireAuth><Layout /></RequireAuth>}>
    <Route path="/dashboard" element={<Dashboard />} />
    <Route path="/products" element={<Products />} />
    <Route path="/products/:id" element={<ProductDetail />} />
    <Route path="/suppliers" element={<Suppliers />} />
    <Route path="/orders" element={<Orders />} />
    <Route path="/orders/new" element={<NewOrder />} />
    <Route path="/orders/:id" element={<OrderDetail />} />
  </Route>
  <Route path="*" element={<Navigate to="/dashboard" replace />} />
</Routes>
```

Create/update `web/src/main.tsx` to wrap `<App />` in `<QueryClientProvider client={new QueryClient()}>` and `<AuthProvider>`. Add a root `<div id="root">` already present in Vite’s template.

Verify:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
npm --prefix web run build
npm --prefix web run dev
```

Expected: build exits 0; dev server serves `http://localhost:5173/login` with no console errors. Commit: `git add . && git commit -m "feat(web): add API client, auth context, and routes"`.

**Task 7.2 — Login and register pages (15 min)**
Files: `web/src/pages/Login.tsx`, `web/src/pages/Register.tsx`.

- Login: email/password, submit calls `login`, on success navigate to `location.state?.from ?? '/dashboard'`; display `ApiError.message` for 401. Disable the button while submitting and re-enable on failure.
- Register: organization name, your name, email, password (min 10), submit calls `register`, then navigate to `/dashboard`; display validation/server errors.
- Add `data-testid` attributes: `login-email`, `login-password`, `login-submit`, `register-submit`, `auth-error`.
- Verify manually or with Playwright: register a fresh org, land on `/dashboard`, logout, log in with the same credentials, land on `/dashboard`; wrong password shows an error and stays on `/login`.
- Commit: `git add . && git commit -m "feat(web): add login and register pages"`.

**Task 7.3 — Dashboard page (15 min)**
File: `web/src/pages/Dashboard.tsx`.

Use `useQuery({ queryKey: ['dashboard'], queryFn: () => api<any>('/dashboard') })`. Render:

- Five cards: Active products, Low stock, Stockouts, Stock value (format as currency), Units sold today.
- Low-stock table: SKU, name, stock/reorder, link to `/products/:id`.
- Recent movements table: date, product, signed quantity (display IN as positive, OUT as negative, ADJUSTMENT signed), type.
- Loading/empty states; if `lowStockCount > 0`, show a “Reorder suggestions” section calling `/api/reorder/suggestions` (or a link to a future `/reorder` page).
- Verify with seeded demo data: the dashboard shows 4 active products, low-stock count ≥ 2 (GADGET-02 and DOODAD-03), and recent movements. Commit: `git add . && git commit -m "feat(web): add dashboard"`.

**Task 7.4 — Products list and create/edit (20 min)**
Files: `web/src/pages/Products.tsx`.

- List from `/api/products?search=&lowStock=`; table with SKU, name, supplier, stock/reorder, status, actions (Open, Edit).
- Search input debounced ~250 ms; “Low stock” checkbox calls `lowStock=true`.
- “New product” opens a form with SKU, name, cost, selling, reorder point, supplier select (from `/api/suppliers`). On success invalidate `['products']` and show the new row.
- Edit can live on `ProductDetail` or an inline modal; if inline, reuse the same fields and `PATCH /api/products/:id`.
- Handle `409 sku_exists` with “That SKU already exists” and `422 supplier_not_found` with a clear message.
- Verify: create `E2E-WIDGET` with stock 0, reorder 5; it appears in the list and in the low-stock filter. Commit: `git add . && git commit -m "feat(web): add product list and create"`.

**Task 7.5 — Product detail, stock adjustments, and movement history (20 min)**
File: `web/src/pages/ProductDetail.tsx`.

- Fetch `/api/products/:id`; show stock, cost/selling price, reorder point, supplier, active state.
- Stock adjustment form: type select (IN/OUT/ADJUSTMENT); for IN/OUT the quantity must be a positive integer, while ADJUSTMENT accepts a signed integer (negative to reduce stock); optional note. POST `/api/products/:id/stock-movements`; on success invalidate product and dashboard queries, show the new movement, and update the stock number.
- Show the latest 50 movements from the detail response; display signed quantity and date.
- Try OUT more than stock: expect a visible “Not enough stock” error and unchanged stock.
- Edit price/reorder/supplier via PATCH; verify persistence after reload.
- Verify: create a product, IN 5, OUT 2 → stock 3, movement list has one IN (+5) and one OUT (−2); attempt OUT 99 → 409 and stock remains 3. Commit: `git add . && git commit -m "feat(web): add product detail and stock adjustments"`.

**Task 7.6 — Suppliers page (15 min)**
File: `web/src/pages/Suppliers.tsx`.

- List from `/api/suppliers`; show name, email, lead time, active status.
- Create form (name, email, lead time) and edit/deactivate via PATCH. Use `data-testid` for form fields and submit.
- Verify: create “Acme Supply” with lead time 7; it appears; assign it to a product in `ProductDetail`; the product detail shows the supplier name. Commit: `git add . && git commit -m "feat(web): add suppliers"`.

**Task 7.7 — Orders list, create, detail, confirm, cancel (25 min)**
Files: `web/src/pages/Orders.tsx`, `web/src/pages/NewOrder.tsx`, `web/src/pages/OrderDetail.tsx`.

- Orders list: status filter (DRAFT/CONFIRMED/CANCELLED), customer, date, subtotal, item count, link to detail.
- New order: customer name/email, dynamic line items (product select from `/api/products?includeInactive=false`, quantity), live subtotal computed from the selected selling prices, POST `/api/orders`; on success navigate to `/orders/:id`.
- Order detail: items with SKU/name/quantity/unit price/line total, status, total; Confirm and Cancel buttons visible only for owner/manager and only in valid states (DRAFT for both, CONFIRMED for cancel). On confirm, POST `/api/orders/:id/confirm`; on success refetch product stock and order, show a success message. On cancel, POST `/api/orders/:id/cancel`.
- Server-enforced rules remain authoritative: staff get 403 on confirm/cancel; insufficient stock gets a clear error and the order stays DRAFT.
- Verify full lifecycle: create an order for 2 units of a product with 5 in stock, confirm → product stock 3 and an OUT movement; cancel the confirmed order → stock 5 and an ADJUSTMENT reversal; confirm the cancelled order → 409 `order_cancelled`. Commit: `git add . && git commit -m "feat(web): add sales orders and fulfillment actions"`.

**Task 7.8 — Styling, responsive pass, and accessibility smoke (15 min)**
File: `web/src/styles.css`.

- Define CSS variables for colors/spacing/type, a top nav, card grid, tables with sticky headers, forms with labels/errors, buttons with disabled state, and a mobile layout that stacks cards/tables (tables may scroll horizontally inside a wrapper).
- Ensure every input has a `<label htmlFor>` and errors are linked with `aria-describedby`; buttons are real `<button>` elements; focus is visible.
- Check at 390 px, 768 px, and 1440 px using browser devtools or Playwright: no horizontal page overflow, no overlapping fixed header/action bar, all key controls reachable and clickable.
- Check the browser console is clean (no unresolved API URLs, no React key warnings) and that failed requests show user-facing errors, not blank screens.
- Commit: `git add . && git commit -m "style: add responsive layout and accessibility basics"`.

### Phase 8 — Container run, end-to-end smoke, and acceptance (requires Docker/browser)

**Task 8.1 — Docker Compose full stack (20 min; requires Docker)**
Files: none new; use `docker-compose.yml`, `server/Dockerfile`, `web/Dockerfile`, `web/nginx.conf`.

From the project root:

```bash
docker compose up --build
```

Expected: `db` becomes healthy; `api` runs migrations then starts; `web` serves the built SPA. In another terminal:

```bash
curl -sS http://localhost:8080/ | head -n 5
curl -sS http://localhost:8080/api/health
```

Expected: the first command returns HTML containing `<div id="root">`; the second returns `{"status":"ok","db":"ok"}` (or the API’s health JSON). If `/api/health` through nginx 404s while `http://localhost:4000/health` works, add an `/api/health` alias in Express (or proxy `/api/` to the API’s `/health`) and rebuild the web image; keep `/health` for the container healthcheck. Then open `http://localhost:8080/register`, register a tenant, and confirm the dashboard loads. Check `docker compose logs --tail=100 api` for migration/startup errors and `docker compose logs --tail=100 web` for proxy errors.

Tear down with `docker compose down` (keep `pgdata` for a reusable stack; use `docker compose down -v` only when you want a clean database). Commit any fix with `git commit -m "fix(docker): ..."`.

**Task 8.2 — Playwright end-to-end smoke (20 min; requires browser + running stack)**
Files: `web/playwright.config.ts`, `web/e2e/smoke.spec.ts`, plus `data-testid` hooks in the pages.

Install:

```bash
cd /home/aditya/dev/projects/stockpulse-saas/web
npm install -D @playwright/test
npx playwright install chromium
```

Create `web/playwright.config.ts` with `testDir: './e2e'`, `use.baseURL = 'http://localhost:5173'`, and **no** `webServer` (the developer owns one stack; this avoids the “two web servers” conflict). Start the stack first (`npm run dev` or Docker on `:8080`; adjust `baseURL` accordingly).

Write `e2e/smoke.spec.ts` that exercises one complete lifecycle with a unique email per run:

1. `GET /register`, fill organization/name/email/password, submit, expect `/dashboard`.
2. Create a product `E2E-SKU-<rand>` with cost/selling price and reorder point 5; expect it in the products list.
3. Open the product, add IN 5, expect stock 5.
4. Go to Orders → New order, add 2 units of that product, submit, expect the draft order detail.
5. Confirm (owner/manager), expect status CONFIRMED and product stock 3.
6. Cancel, expect status CANCELLED and product stock 5.
7. Logout, login with the same credentials, expect `/dashboard`.

Use stable `data-testid` values (e.g. `create-product-submit`, `adjust-quantity`, `confirm-order`, `cancel-order`) rather than brittle CSS. Assert with `expect(page.getByTestId(...))` and `expect(response()).toBeOK()` for API calls where useful. Run:

```bash
cd /home/aditya/dev/projects/stockpulse-saas
npm run e2e
```

Expected: `1 passed` (or the number of tests you wrote), with no retries hiding a failure. If Playwright is unavailable in the environment, do the same steps manually in Chromium and record the evidence in the acceptance table; do not claim E2E passed.

Commit: `git add . && git commit -m "test(e2e): cover register-to-order lifecycle"`.

**Task 8.3 — Final acceptance matrix (15 min)**
Run against the real stack (local dev or Docker), using a fresh tenant and the seeded demo org where useful. Record actual outputs in this table.

| Check | Command / action | Expected |
|---|---|---|
| API health | `curl -s localhost:4000/health` (or `:8080/api/health`) | `{"status":"ok","db":"ok"}` |
| Register | POST `/api/auth/register` with unique email | 201, `Set-Cookie` with `HttpOnly`, owner user + org |
| Duplicate email | repeat register with same email | 409 `email_exists` |
| Login/logout | login, `/auth/me`, logout, `/auth/me` | 200, 200, 204, 401 |
| Create product | POST `/api/products` | 201, `currentStock: 0` |
| Duplicate SKU | POST same SKU | 409 `sku_exists` |
| Stock IN/OUT | POST `/api/products/:id/stock-movements` | 201; signed quantity; stock changes |
| Insufficient stock | OUT more than stock | 409 `insufficient_stock`; stock and movement count unchanged |
| Create order | POST `/api/orders` with 2 lines | 201 DRAFT; correct subtotal; stock unchanged |
| Confirm order | POST `/api/orders/:id/confirm` | 200 CONFIRMED; stock decremented; OUT movement(s) |
| Double confirm | repeat confirm | 409 `order_already_confirmed` |
| Cancel confirmed | POST `/api/orders/:id/cancel` | 200 CANCELLED; stock restored; ADJUSTMENT reversal |
| Cancel draft | POST cancel on a DRAFT | 200 CANCELLED; no stock change |
| Reorder | GET `/api/reorder/suggestions` | low-stock items with `engine: "rules"`, numeric suggestion |
| Dashboard | GET `/api/dashboard` | counts and stock value match products/movements |
| Tenant isolation | use org B token on org A resource | 404, not data |
| Consistency | SQL sum vs `current_stock` | zero mismatches |
| UI | register → product → stock → order → confirm → cancel | all actions complete, no console errors |

Consistency query:

```sql
select p.id, p.current_stock, coalesce(sum(m.quantity), 0) as movement_sum
from products p
left join stock_movements m on m.product_id = p.id
group by p.id, p.current_stock
having p.current_stock <> coalesce(sum(m.quantity), 0);
```

Expected: zero rows.

**Task 8.4 — Hardening, next steps, and open questions (10 min + later)**
Do not implement all of these in the MVP; decide and document:

- Multi-org membership: current model is one user/org. If users must belong to many orgs, add `org_members(user_id, org_id, role)` and scope sessions/roles through it; migrate `users.org_id` into membership.
- Purchase orders/procurement: add `purchase_orders`, `purchase_order_items`, and IN movements with supplier references.
- Stock counts/locations: add `warehouses`/`inventory_balances` if multi-location is needed; current `current_stock` is single-location.
- Idempotency: add `Idempotency-Key` storage for order confirm/create to make retries safe beyond the 409 behavior.
- Audit: log auth events, role changes, and admin actions separately from stock movements.
- RLS: add Postgres row-level security policies as defense in depth, with a non-owner app role; keep the app-level `org_id` scoping.
- Security: HTTPS + `COOKIE_SECURE=true`, HSTS, secret management, dependency scanning, rate-limit tuning, CSRF tests for every state-changing route, and a password reset flow.
- AI: privacy review before sending data to an LLM; cache explanations; make the rule engine the source of truth; add forecasting only with a clear evaluation plan.
- Deployment: choose a host (Fly/Render/Railway/Cloud Run), managed Postgres with backups, object storage if files are added, and a migration strategy (expand/contract) for production.

Open questions for the product owner:

1. Is a user allowed in multiple organizations, and should invitations be email-based?
2. Which currency/rounding rules apply, and are prices per unit or per pack?
3. Do you need purchase orders and receiving, or is supplier data enough for v1?
4. Is single-location inventory correct, or are warehouses/locations required?
5. What AI promise is acceptable: rule-based alerts only, or LLM explanations/forecasting?
6. What are the migration/import needs from existing spreadsheets/ERP systems?

**Task 8.5 — Record unexpected results and finish (5 min)**
Add a short “Unexpected results / deviations” section to this plan (append it) with any command that failed, the actual error, the fix, and the verification that the fix worked. Then run the full server suite and the E2E smoke one final time. Expected: `npm --prefix server run test` green, `npm run e2e` green (or manually documented), and the acceptance table filled with real outputs. Do not mark the plan complete if any tenant-isolation or stock-consistency check fails.

## 9. Definition of done

- [ ] `npm --prefix server run build` and `npm --prefix web run build` exit 0.
- [ ] `npm --prefix server run test` passes all integration tests against real PostgreSQL, including tenant isolation and stock consistency.
- [ ] `docker compose config` is valid; `docker compose up --build` serves the UI and `/api/health` returns DB-ok (if Docker is available).
- [ ] A new user can register, log in, create a product, move stock, create/confirm/cancel an order, and see dashboard/reorder data.
- [ ] Cross-tenant requests return 404 and never leak data.
- [ ] `sum(stock_movements.quantity)` equals `products.current_stock` for every product after all flows.
- [ ] The UI works at 390/768/1440 px with no horizontal page overflow and a clean console.
- [ ] E2E smoke passes (or manual steps are documented with evidence).
- [ ] README documents setup, demo data, test commands, and limitations.

## 10. Risks, tradeoffs, and open questions

- **Docker/Postgres absent in the planning environment:** every DB/container task is only verifiable on a machine with those tools. If unavailable, the implementer must install them or report the blocker; a mocked DB would invalidate the integration and concurrency tests.
- **Signed movement quantities:** this is the main schema deviation from the brief’s “quantity” intuition. It makes stock reconciliation additive and prevents sign bugs, but UI/API consumers must understand that OUT is negative and ADJUSTMENT can be negative. Document it in the README and UI.
- **Denormalized `current_stock`:** fast reads, but it must be updated in the same transaction as movements. Row locks and the consistency test are the guardrails. A future trigger or ledger-only design could remove the denormalization, at the cost of read performance/query complexity.
- **Single-org users:** simple and safe, but not a full multi-tenant membership model. If users need many organizations, the membership table is a breaking change to `users.org_id`; plan for it early if that is a product requirement.
- **Opaque DB sessions:** revocable and simple, but every request does a session lookup. Fine for this scale; a JWT would remove the lookup but complicate revocation and logout.
- **No idempotency keys:** double-clicks can produce a 409 rather than a duplicated decrement, but a client retry after a timeout may see a 409 and assume failure. Add idempotency keys if payment/order reliability becomes critical.
- **Rule-based “AI”:** honest and testable, but not predictive forecasting. The optional LLM call adds cost, latency, and data-sharing risk; it is optional and falls back to rules. Do not market it as autonomous decision-making.
- **Soft deletes and SKU reuse:** SKUs are never reused after deactivation. That preserves history but may annoy users who want to recycle a code; a partial unique index on active rows would allow reuse but complicates history/reporting.
- **Frontend scope:** nine pages and a full lifecycle is a large UI for one plan. If time is short, cut the Suppliers page to read-only, or the order detail page to a modal, but keep the API and tests intact.
- **Money as strings in JSON:** avoids float errors but makes client-side arithmetic explicit; the app converts to integer cents. If the team prefers numbers, use integer minor units consistently and never raw floats.
- **Open questions:** multi-org membership, purchase orders, multi-warehouse, currency/tax, import/export, and the acceptable AI surface are product decisions, not technical details. Resolve them before scaling beyond the MVP.

## 11. Unexpected results / deviations (append during execution)

- (blank — fill in any command that did not produce the expected output, the actual error, the root cause, the fix, and the re-verification command/result)



