# StockPulse

A multi-tenant B2B inventory, supplier, and stock-movement management SaaS for product companies. StockPulse gives a small team a trusted stock ledger, low-stock alerts, supplier records, CSV-safe catalog imports/exports, and a clean dashboard — with strict organization isolation and role-based access.

**Stack:** TypeScript, Express, PostgreSQL, React, Vite, Tailwind CSS, Recharts, Docker Compose, Nginx, GitHub Actions.

---

## Status

Implemented and verified locally against a real PostgreSQL instance:

- PostgreSQL schema with strict `org_id` tenancy, signed stock movements, denormalized `current_stock`, and composite foreign keys.
- Express + TypeScript API with Argon2id passwords, JWT bearer auth, httpOnly cookie sessions, Owner/Staff RBAC, tenant-scoped 404s, rate limiting, and Zod validation.
- Products and suppliers CRUD, search/filter/pagination, atomic stock adjustments with no-negative-stock enforcement, low-stock endpoints, dashboard KPIs/14-day trend, rule-based reorder suggestions.
- CSV bulk import/export with idempotent supplier upserts and created/updated/skipped summaries.
- Stripe and Razorpay webhook endpoints with HMAC verification and idempotent event storage.
- React + Vite + Tailwind frontend: SEO landing with JSON-LD, pricing, login/signup, dashboard with KPIs/chart/low-stock badges/quick stock modal, products with CSV import/export, suppliers.
- Seed data for two demo companies, eight suppliers, and 20 SKUs.
- Multi-stage Dockerfiles, docker-compose (Postgres, backend, frontend, Nginx), Nginx configs, and GitHub Actions CI.

**Verification evidence**

- Backend build: `tsc -p tsconfig.json` exits 0.
- Backend tests: 30/30 pass across auth, RBAC, products, stock movements, suppliers, CSV, dashboard, reorder, webhooks, and the optional AI explainer.
- Frontend production build: `tsc --noEmit && vite build` exits 0.
- Browser E2E: signup creates an organization and dashboard; adding a SKU appears in the catalog and low-stock alerts; `Stock in` updates stock/inventory value and clears the low-stock badge; demo owner login shows seeded data; staff login sees a read-only banner and no add controls.
- Docker images/Compose were not built in this environment because Docker is not installed. The Dockerfiles, compose file, Nginx configs, and CI job are included for validation in Docker-enabled environments and GitHub Actions.

---

## Demo accounts

Seeded in the `stockpulse` database after `npm run db:seed`:

| Role | Email | Password |
|---|---|---|
| Owner | `owner@northwind.test` | `StockPulse123!` |
| Staff | `staff@northwind.test` | `StockPulse123!` |

Northwind Retail is on the **Pro** plan. Acme Wholesale is the second demo organization.

---

## Architecture

```
Browser (React SPA)
  │  /api/* (same origin)
  ▼
Nginx edge (docker compose service "nginx")
  ├── /api/* ──► Express API (backend:4000)
  └── /*      ──► static SPA (frontend:80)
                    ▲
                    │ PostgreSQL 16
              backend (pg pool, migrations, seed)
```

- **Tenant isolation:** every tenant-owned table has `org_id`; every query filters by the authenticated user's organization. Composite foreign keys `(id, org_id)` prevent cross-tenant references.
- **Stock integrity:** movements are signed rows; `current_stock` is updated in the same transaction with `SELECT ... FOR UPDATE`. `OUT`/negative adjustments cannot make stock negative.
- **Auth:** Argon2id password hashes; short-lived signed JWT bearer tokens plus an httpOnly cookie session for the SPA. Both are accepted by `requireAuth`.
- **Billing webhooks:** Stripe (`t=...,v1=...`) and Razorpay (raw-body HMAC) are verified and deduplicated in `webhook_events`; checkout/payment events map to Free/Pro/Enterprise.
- **Frontend:** React Router with an auth provider and protected layout; Recharts for the trend; Tailwind utility classes; no separate UI framework.

---

## Local setup

Requirements: Node 22+ (developed on Node 26), npm, PostgreSQL 16+ on `localhost:5432`.

The project uses a monorepo layout with `server/` and `web/`. Run the two processes separately.

### 1. Database

Create the databases and apply the schema (as a role that can create databases, or use your own):

```bash
createdb stockpulse
createdb stockpulse_test
psql "postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/stockpulse" -f schema.sql
psql "postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/stockpulse_test" -f schema.sql
```

Or use the migration runner:

```bash
cd server
npm install
npm run db:migrate
DATABASE_URL='postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/stockpulse_test' npm run db:migrate
```

The committed `server/.env.example` and `server/.env.test.example` show local connection values. Copy them to `.env` / `.env.test` and set a real `JWT_SECRET` (32+ characters). Example local credentials for the scratch environment: `inventory` / `inventory`, databases `stockpulse` and `stockpulse_test`.

### 2. Backend

```bash
cd server
npm install
npm run db:seed     # 2 orgs, 8 suppliers, 20 SKUs, historical movements
npm run dev         # http://localhost:4000, /health
```

`npm run build` compiles TypeScript to `server/dist`; `npm start` runs the compiled API.

### 3. Frontend

```bash
cd web
npm install
npm run dev         # http://localhost:5173, proxies /api to localhost:4000
```

Open `http://localhost:5173`, sign up a new workspace, or log in with the demo accounts above.

---

## Verify

```bash
# Backend
cd server
npm run build
npm test            # 30 tests

# Frontend
cd web
npm run build       # generates sitemap.xml/robots.txt, then tsc + vite build
```

Expected:

- Backend build exits 0; Vitest reports 30 passing tests.
- Frontend build exits 0 and writes `dist/sitemap.xml` and `dist/robots.txt`.
- API health: `curl -s http://localhost:4000/health` → `{"status":"ok","db":"ok"}`.

### Browser checks performed

1. `/signup` → create "Browser Retail Co" → redirected to `/dashboard`.
2. Click `+ Add SKU` → create `BRO-100` at 0 stock → row appears and low-stock count is 1.
3. Click `Stock in` → quantity 10 → stock becomes 10, inventory value updates, low-stock badge clears, and a movement is recorded.
4. Log in as `owner@northwind.test` → seeded dashboard with 10 products, low-stock items, and a populated 14-day trend.
5. Log in as `staff@northwind.test` → read-only banner, no `+ Add SKU`, and no stock-in controls on `/products`; suppliers are visible without edit/delete controls.
6. `/suppliers` as owner → four suppliers with lead times and add/edit controls.
7. `/pricing` → Free/Pro/Enterprise with monthly/annual toggle.
8. `/` → JSON-LD `SoftwareApplication` present; `/sitemap.xml` and `/robots.txt` return 200.

---

## API map

Base: `/api`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Products | `GET /products`, `POST /products`, `GET /products/:id`, `PATCH /products/:id`, `DELETE /products/:id`, `GET /products/low-stock`, `GET /products/export.csv`, `POST /products/import` |
| Suppliers | `GET /suppliers`, `POST /suppliers`, `GET /suppliers/:id`, `PATCH /suppliers/:id`, `DELETE /suppliers/:id` |
| Stock | `POST /products/:id/movements` |
| Dashboard | `GET /dashboard/summary`, `GET /dashboard/trend`, `GET /dashboard/low-stock` |
| Reorder | `GET /reorder` |
| Webhooks | `POST /webhooks/stripe`, `POST /webhooks/razorpay` |
| Health | `GET /health` |

All mutations require a valid JWT/cookie. `owner` can import CSVs and manage catalog/suppliers; `staff` can view and record stock movements. Money is returned as strings (`"10.00"`), quantities are integers, and stock movements use signed quantities (`IN` positive, `OUT` negative, `ADJUSTMENT` signed). Cross-tenant access returns 404.

Webhook headers:

- Stripe: `stripe-signature` (`t=...,v1=...`), raw body required.
- Razorpay: `X-Razorpay-Signature`, HMAC-SHA256 over the raw body.

---

## Docker / Compose

Docker is not installed in this environment, so the images were not built or run here. The files are ready for a Docker-enabled machine:

```bash
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD and a real JWT_SECRET (32+ chars).
# Replace the Stripe/Razorpay webhook secrets with real ones before exposing the service.

docker compose build
docker compose up
```

Open `http://localhost:8080`.

Services:

- `db` — PostgreSQL 16 with a persistent volume and healthcheck.
- `backend` — multi-stage build; runs migrations on start, then the API on port 4000.
- `frontend` — multi-stage React build served by Nginx with SPA fallback and long-lived asset caching.
- `nginx` — edge reverse proxy: `/api/*` to backend, everything else to the static frontend.

Configuration is read from `.env` at the project root. `JWT_SECRET`, `POSTGRES_PASSWORD`, and the webhook secrets are required; never commit `.env`. The Dockerfiles include `.dockerignore` files that exclude `node_modules`, build output, and env files.

---

## CI

`.github/workflows/ci.yml` runs on push to `main`, pull requests, and manual dispatch:

1. Starts a PostgreSQL 16 service.
2. Installs and builds the server, runs all 30 backend tests.
3. Installs and builds the web app (including generated sitemap/robots).
4. Builds both Docker images with `docker compose build`.

Secrets used in CI are dummy CI values; production secrets belong in GitHub Environments/Secrets and the deployment environment.

---

## Project structure

```
PRD.md                     product requirements and acceptance criteria
schema.sql                 standalone transactional PostgreSQL schema
docker-compose.yml         Postgres, backend, frontend, edge Nginx
server/
  Dockerfile               multi-stage API build
  db/migrations/001_init.sql
  src/                     config, auth, products, suppliers, movements, dashboard, reorder, webhooks, seed/migrate
  tests/                   30 Vitest tests
web/
  Dockerfile               multi-stage React/Nginx build
  nginx.conf               static SPA and asset caching
  src/                     pages, components, API client, auth
nginx/nginx.conf           edge reverse proxy
.github/workflows/ci.yml   build, test, docker build
```

---

## Limitations and next steps

- Dedicated sales/purchase-order CRUD, fulfillment workflows, and accounting integrations are phase 2; stock movements carry order reference types and the ledger is the source of truth.
- Hard plan-limit metering, SSO, invites/roles beyond owner/staff, audit-log UI, and native mobile apps are roadmap items.
- Plan limits are documented; enforcement is a hardening item. Webhooks are verified with signed test payloads, not live payment accounts.
- Docker was not executed in this environment; CI builds the images on GitHub Actions.
