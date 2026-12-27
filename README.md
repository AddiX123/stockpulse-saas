# StockPulse

**Multi-tenant B2B inventory, supplier, and stock-movement management for product companies.**

StockPulse gives retailers, e-commerce sellers, wholesalers, and manufacturers one calm workspace for live stock, supplier lead times, low-stock alerts, and a trustworthy movement ledger — without turning inventory into a spreadsheet.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/AddiX123/stockpulse-saas.svg?style=flat-square)](https://github.com/AddiX123/stockpulse-saas/releases/latest)
[![Language](https://img.shields.io/badge/language-TypeScript-blue.svg)](https://www.typescriptlang.org/)
[![Daily activity](https://img.shields.io/badge/daily-activity-automated-blue.svg)](#daily-activity)

![StockPulse dashboard](docs/screenshot-dashboard.png)

*Dashboard: KPIs, a 14-day movement trend, low-stock alerts, and recent catalog actions.*

---

## About

StockPulse is a public, production-oriented source release for a B2B inventory SaaS. It combines a PostgreSQL-backed stock ledger with a React dashboard, role-based access, CSV workflows, and payment-provider webhook handling. The application is designed around organization-level isolation so one customer's products, suppliers, and movements are never exposed to another.

The repository includes the application, schema, Docker deployment assets, an Ubuntu VPS deployment script, CI workflow configuration, and a 1.0.0 release. It is built to be operated, not just demonstrated: stock changes are transactional, cross-tenant lookups return 404, and secrets are expected to live outside the repository.

**Who it is for**

- Retailers and e-commerce teams managing SKUs, suppliers, and incoming/outgoing stock.
- Wholesalers and manufacturers that need a clear receipt, adjustment, and fulfillment ledger.
- Small teams that want a modern UI without building a custom inventory backend.

**What makes it different**

- A signed movement ledger with denormalized stock and no-negative-stock enforcement.
- Strict `org_id` tenancy on tenant tables, with composite foreign keys and tenant-scoped queries.
- Low-stock alerts and rule-based reorder suggestions, not just a CRUD table.
- CSV import/export with idempotent supplier upserts and summaries.
- Stripe/Razorpay webhook verification and idempotent event storage.
- Docker Compose, Nginx, Certbot, and a deployment script for an Ubuntu VPS.

---

## Screenshots

### Dashboard

![StockPulse dashboard](docs/screenshot-dashboard.png)

The dashboard shows active SKUs, low-stock count, inventory value, today's movements, a 14-day trend, low-stock items with reorder suggestions, and recent catalog actions.

### Landing page

![StockPulse landing page](docs/screenshot-landing.png)

The public landing page positions StockPulse for product companies and links to signup, sign in, and pricing.

---

## Features

| Area | What you get |
|---|---|
| Tenancy | Organization-scoped products, suppliers, users, and movements; cross-tenant access returns 404. |
| Auth | Argon2id password hashing, Google sign-in, JWT bearer tokens, httpOnly cookie sessions, and Owner/Staff roles. |
| Catalog | Products with SKU, name, category, supplier, cost/price, reorder point, and stock. |
| Stock | Atomic stock-in/stock-out/adjustment movements, no-negative-stock enforcement, and a movement ledger. |
| Alerts | Low-stock filtering, dashboard alerts, and reorder suggestions with estimated order quantities. |
| Import/export | CSV product/supplier import with validation and summaries; CSV export for catalog and supplier data. |
| Billing | Stripe Checkout (14-day Pro trial, monthly/annual subscriptions, one-time Lifetime Pro), Customer Portal, and verified Stripe/Razorpay webhooks with idempotent event storage. |
| UI | Responsive React dashboard, KPI cards, charts, low-stock badges, quick stock modal, products, suppliers, pricing, and SEO pages. |
| Operations | Docker Compose, production Compose, Nginx reverse proxy, Certbot TLS, and a deploy/renew script. |

---

## Tech stack and language

- **Primary language:** TypeScript for the API and React frontend.
- **API:** Node.js 22+, Express 4, PostgreSQL 16, `pg`, Zod, Argon2, JWT.
- **Web:** React 18, Vite, TypeScript, Tailwind CSS, Recharts, React Router.
- **Data:** PostgreSQL 16 with a persistent volume and migrations.
- **Delivery:** Docker multi-stage builds, Nginx reverse proxy, Certbot/Let's Encrypt, and CI configuration.
- **Interface language:** English. Locale packs and translated UI copy are a roadmap item; the repository's language view is dominated by TypeScript.

---

## Architecture

### Request flow

```
Browser (React SPA)
  │  HTTPS 443
  ▼
Nginx edge (Ubuntu VPS or local Docker Compose)
  ├── /api/* ──► Express API (backend:4000) ──► PostgreSQL 16
  └── /*      ──► static SPA (frontend:80)

Let's Encrypt ◄── Certbot (webroot challenge / renewal)
  ▲
  └── Nginx serves /etc/letsencrypt certificates
```

### Mermaid

```mermaid
flowchart LR
  U["User browser"]
  subgraph VPS["Ubuntu VPS"]
    NG["Nginx edge<br/>80/443 + TLS"]
    FE["frontend<br/>nginx static SPA"]
    BE["backend<br/>Express API"]
    DB[("db<br/>PostgreSQL 16")]
    CB["certbot<br/>certonly / renew"]
  end
  LE["Let's Encrypt"]

  U -->|HTTPS| NG
  NG -->|"/api/*"| BE
  NG -->|"/*"| FE
  BE --> DB
  CB -->|"certificate issue/renewal"| LE
  NG -->|"reads cert files"| CB
```

### Design notes

- **Tenant isolation:** every tenant-owned table has `org_id`; every query filters by the authenticated user's organization. Composite foreign keys `(id, org_id)` prevent cross-tenant references. Cross-tenant access returns 404.
- **Stock integrity:** movements are signed rows; `current_stock` is updated in the same transaction with `SELECT ... FOR UPDATE`. `OUT`/negative adjustments cannot make stock negative.
- **Auth:** Argon2id password hashes; short-lived signed JWT bearer tokens plus an httpOnly cookie session for the SPA. Both are accepted by `requireAuth`.
- **Billing webhooks:** Stripe (`t=...,v1=...`) and Razorpay (raw-body HMAC) are verified and deduplicated in `webhook_events`; checkout/payment events map to Free/Pro/Enterprise.
- **Frontend:** React Router with an auth provider and protected layout; Recharts for the trend; Tailwind utility classes; no separate UI framework.
- **Production edge:** Nginx terminates TLS, redirects HTTP to HTTPS, serves ACME challenges, proxies `/api/*` to the backend, and serves the built SPA. Certbot uses the shared webroot volume and the `certbot` Compose profile.

---

## Google sign-in

Google sign-in is optional. When `GOOGLE_CLIENT_ID` is set, the login and signup pages show a Google button; the server verifies the Google ID token and starts a session. A brand-new Google account creates a workspace automatically, named after the email domain (or the local part for free mail providers). Google-only accounts get an unguessable password hash, so password login is unavailable for them.

1. In Google Cloud Console, create a project and configure the OAuth consent screen.
2. Create an OAuth client ID of type **Web application**.
3. Add your app origin to **Authorized JavaScript origins**, e.g. `http://localhost:5173` and `https://stockpulse.example.com`.
4. Set the client ID in the server environment and restart:

   ```bash
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   ```

No client secret is needed for ID-token verification. Leave `GOOGLE_CLIENT_ID` empty to hide the Google button and use email/password only.

---

## Local setup

Requirements: Node 22+ (developed on Node 26), npm, PostgreSQL 16+ on `localhost:5432`.

The project uses a monorepo layout with `server/` and `web/`. Run the two processes separately.

### 1. Database

Create the databases and apply the schema (as a role that can create databases, or use your own):

```bash
createdb stockpulse
createdb stockpulse_test
psql "postgres://YOUR_USER:***@localhost:5432/stockpulse" -f schema.sql
psql "postgres://YOUR_USER:***@localhost:5432/stockpulse_test" -f schema.sql
```

Or use the migration runner:

```bash
cd server
npm install
npm run db:migrate
DATABASE_URL='postgres://YOUR_USER:***@localhost:5432/stockpulse_test' npm run db:migrate
```

The committed `server/.env.example` and `server/.env.test.example` show local connection values. Copy them to `.env` / `.env.test` and set a real `JWT_SECRET` (32+ characters).

### 2. Backend

```bash
cd server
npm install
npm run dev         # http://localhost:4000, /health
```

Sign up in the browser to create your workspace; there are no demo accounts.

`npm run build` compiles TypeScript to `server/dist`; `npm start` runs the compiled API.

### 3. Frontend

```bash
cd web
npm install
npm run dev         # http://localhost:5173, proxies /api to localhost:4000
```

Open `http://localhost:5173` and sign up for a new workspace, or continue with Google if it is configured.

### 4. Local Docker Compose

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

## Deployment options

StockPulse has four ways to run it. Only the first three include the API and database; GitHub Pages is a static preview.

| Option | What you get | URL | Use it for |
| --- | --- | --- | --- |
| Local development | Vite dev server + Node API + your local PostgreSQL | http://localhost:5173 (API on :4000) | Day-to-day development |
| Local Docker Compose | Nginx + frontend + API + PostgreSQL in one stack | http://localhost:8080 | Trying the full app locally with one command |
| Ubuntu VPS | Nginx/TLS + API + PostgreSQL, deployed by `deploy.sh` | https://your-domain | Production |
| GitHub Pages | Built SPA only; no API or database | https://AddiX123.github.io/stockpulse-saas/ | Static frontend preview |

The full application (sign-up/sign-in, products, suppliers, stock movements, dashboard, CSV, webhooks) needs the API. See Local setup for the two-process local run or Local Docker Compose for the single-stack local run; use Production deployment for a public HTTPS host.

In this workspace the running local stack is at **http://localhost:8081** (API on :4000, static SPA on :8082); the standard Docker Compose path publishes on :8080.

---

## Production deployment (Ubuntu VPS)

This target uses `docker-compose.prod.yml`, Nginx terminating TLS, and Certbot through a webroot challenge. `deploy.sh` builds the stack, obtains/keeps the certificate, generates the HTTPS Nginx config, reloads Nginx, and checks the public URL.

### Prerequisites

- Ubuntu 22.04/24.04 VPS, 2 GB RAM or larger.
- A public DNS `A` record for the domain pointing at the VPS IPv4 address. If IPv6 is used, publish an `AAAA` record too.
- Ports `80` and `443` open in the VPS firewall/security group.
- Docker Engine and Docker Compose v2 installed. On Ubuntu, either use Docker's official repository or `sudo apt install docker.io docker-compose-v2`.
- A user in the `docker` group (or run the script with `sudo`). The script writes `nginx/conf.d/default.conf`, so the checkout must be writable by the user running it.

### 1. Point DNS and open ports

Create the DNS record before running the script. Certbot's HTTP-01 challenge must reach port 80.

### 2. Install Docker/Compose (if needed)

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
loginctl terminate-user "$USER"   # or log out/in for group membership
```

### 3. Configure production secrets

```bash
cp .env.example .env
chmod 600 .env
```

Edit `.env` and set:

```dotenv
DOMAIN=stockpulse.example.com
ACME_EMAIL=you@example.com
POSTGRES_PASSWORD=***
JWT_SECRET=***
STRIPE_WEBHOOK_SECRET=***
RAZORPAY_WEBHOOK_SECRET=***
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com   # optional; leave empty for email/password only
```

Generate values with:

```bash
openssl rand -hex 24   # POSTGRES_PASSWORD
openssl rand -hex 32   # JWT_SECRET (at least 32 chars)
```

Set `GOOGLE_CLIENT_ID` only if you want the Google button in production; it is a public OAuth client ID, not a secret.

### Stripe billing setup

StockPulse uses Stripe Checkout (hosted), Stripe Billing, and Stripe webhooks. Card numbers never touch the application.

1. In Stripe test mode, create products and prices: Pro monthly/annual, Enterprise monthly/annual (only if you enable self-serve), and a one-time Lifetime Pro price. Note the price IDs.
2. Set the Stripe values in `.env` (test keys first):

```dotenv
STRIPE_SECRET_KEY=<your-stripe-secret-key>
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_ANNUAL=price_...
STRIPE_PRICE_ENTERPRISE_MONTHLY=price_...
STRIPE_PRICE_ENTERPRISE_ANNUAL=price_...
STRIPE_LIFETIME_PRICE_ID=price_...
FREE_PRODUCT_LIMIT=3
```

3. Add a webhook endpoint in Stripe (Developers -> Webhooks): `https://$DOMAIN/api/webhooks/stripe`. Subscribe to:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `charge.refunded`, `charge.dispute.created`.
   Copy the signing secret into `STRIPE_WEBHOOK_SECRET` and re-run `./deploy.sh`.
4. Open `https://$DOMAIN/billing`, choose Pro, and pay with card `4242 4242 4242 4242` (any future expiry, any CVC). Use `4000 0000 0000 0002` to test a decline. Use Stripe test clocks or the CLI to exercise trial expiry and failed payments.
5. For local development, run `stripe listen --forward-to localhost:4000/api/webhooks/stripe` and use the printed `whsec_...` as `STRIPE_WEBHOOK_SECRET`.

If `STRIPE_SECRET_KEY` or the price IDs are empty, checkout returns `503 billing_not_configured` and `/billing` says payments are not configured; the rest of the app keeps working. The free plan is capped by `FREE_PRODUCT_LIMIT` (default 3).

Stripe Tax: do not enable `automatic_tax` or assume tax is collected until you have an active registration for the customer's jurisdiction. When ready, set a product `tax_code`, price `tax_behavior`, and `automatic_tax` on Checkout Sessions, subscriptions, and invoices.

### Billing details

| Plan | Billing | Price | Access |
| --- | --- | --- | --- |
| Free | Free | $0 | Up to 3 active products; core stock movements and low-stock alerts |
| Pro | Recurring | $39/month or $390/year | 14-day trial; unlimited products/users, suppliers, KPIs |
| Lifetime Pro | One-time | $299 | Pro features, no recurring charge |
| Enterprise | Quote | $149/month list | Sales-led; onboarding and support |

Webhook events: `checkout.session.completed` / `async_payment_succeeded` (one-time paid or subscription checkout), `customer.subscription.created/updated/deleted`, `invoice.paid`, `charge.refunded`, `charge.dispute.created`. One-time payments grant `lifetime_pro`; refunds revoke it; disputes set `past_due` for review. Events are idempotent and ordered by Stripe event creation time.

Entitlements: Pro/enterprise in `active`, `trial`, or `past_due` within 7 days gets full access; `canceled`, `unpaid`, or `incomplete` past grace is read-only (403 `read_only_plan`); free writes stop at the product cap (402 `plan_limit_exceeded`); lifetime Pro has full access until refunded.

The `/billing` page is the in-app plan/portal surface; `/pricing` is the public marketing page with owner checkout CTAs. If `STRIPE_SECRET_KEY` or the price IDs are empty, checkout returns 503 and the app stays usable.

The Stripe/Razorpay values must come from your payment dashboards. The production Compose file derives `APP_ORIGIN` as `https://$DOMAIN`, sets `COOKIE_SECURE=true`, and sets `TRUST_PROXY=true` because Nginx is the only public entry point; the root `.env` `APP_ORIGIN`/`COOKIE_SECURE` values are for local Compose only. Leave `TRUST_PROXY` false if the API is ever reachable directly, otherwise clients can spoof `X-Forwarded-For` to evade rate limits.

### 4. Deploy

```bash
chmod +x deploy.sh
./deploy.sh
```

The script:

1. Validates Docker/Compose and required `.env` values.
2. Builds `docker-compose.prod.yml`.
3. Starts PostgreSQL, the API, the frontend, and the initial HTTP Nginx configuration.
4. Runs Certbot with the shared webroot and requests a certificate for `$DOMAIN`.
5. Generates `nginx/conf.d/default.conf` from `nginx/ssl.conf.template`, runs `nginx -t`, and reloads Nginx.
6. Starts the full stack and checks `https://$DOMAIN/`.

If the certificate request fails, the script leaves the initial HTTP configuration in place and exits with an error. Check DNS, port 80 reachability, and that `$DOMAIN` is not an IP address.

### 5. Renewal

Certbot certificates last 90 days. Add a daily cron job on the VPS:

```cron
0 3 * * * cd /opt/stockpulse-saas && ./deploy.sh renew >> /var/log/stockpulse-renew.log 2>&1
```

Adjust the path to your checkout. `./deploy.sh renew` runs `certbot renew` through the Compose profile, regenerates/reloads the Nginx config, and restarts the stack.

### 6. Backups and logs

```bash
# Logical backup
docker compose -f docker-compose.prod.yml exec db pg_dump -U stockpulse stockpulse > stockpulse-$(date +%F).sql

# Tail application/nginx logs
docker compose -f docker-compose.prod.yml logs -f --tail=100 backend nginx
```

Back up the `pgdata` volume and the `certbot-conf` volume, or use the logical dump plus a copy of `/etc/letsencrypt`/the named volume. Test restores before relying on them.

### 7. Troubleshooting

- **`certbot` challenge failure:** DNS is not pointing at the VPS, port 80 is blocked, or another web server is answering on port 80.
- **502/504:** backend/frontend containers are unhealthy; check `docker compose -f docker-compose.prod.yml logs backend frontend`.
- **Nginx config test fails:** `deploy.sh` restores the previous HTTP config. Inspect `nginx/conf.d/default.conf` and the Certbot certificate path.
- **Permission denied on Docker:** add the user to the `docker` group and re-login, or run the script with `sudo`.
- **Certificate already exists:** Certbot keeps the existing certificate until it is due for renewal; rerunning `deploy.sh` is safe.

### 8. CI and published images

The `CI` workflow runs on pull requests and pushes to `main` (and can be run manually with `workflow_dispatch`). It builds and tests the API, builds the web app, validates both Compose files, builds the Docker images, and on `main` publishes:

- `ghcr.io/addix123/stockpulse-server:<sha>` and `ghcr.io/addix123/stockpulse-server:latest`
- `ghcr.io/addix123/stockpulse-web:<sha>` and `ghcr.io/addix123/stockpulse-web:latest`

`./deploy.sh` builds from the checkout by default. The published images are available if you prefer to run them with your own deployment or an image override; the production Compose file remains the source of truth for services, volumes, and the Nginx/Certbot configuration. Pulling the packages may require `docker login ghcr.io` with a token that has `read:packages`.

### 9. Verify a deployment

Replace `your-domain.com` with the domain from `.env`, then run:

```bash
# Public API health: expect {"status":"ok","db":"ok"}
curl -fsS "https://your-domain.com/api/health"

# Public edge should serve the SPA shell with HTTP 200
curl -fsS "https://your-domain.com/" | head -n 1

# On the VPS: confirm container health and recent backend logs
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=100 backend
```

A non-JSON response or 404 on `/api/health` usually means DNS/port 443 is not reaching the Nginx proxy, or the backend container is down. On the GitHub Pages preview, `/api/health` is not available by design; the sign-in/sign-up pages show the static-preview banner instead.

---

## GitHub Pages (static frontend preview)

Pages can publish the built SPA to `https://AddiX123.github.io/stockpulse-saas/` from a `gh-pages` branch. The build sets the Vite base, copies `index.html` to `404.html` for client-side routes, and includes a runtime `config.js` plus `.nojekyll`.

Pages is a **static frontend preview**; it cannot run the API, PostgreSQL, webhooks, or background jobs. Use the VPS deployment for the full application, or host the API elsewhere and point the frontend at it. For the full application you can also run the stack locally with the commands in Local setup; the Pages URL is preview-only.

The default Pages build has **no API base**, so the sign-in and sign-up pages show an "API is unreachable" banner with the URL and a Retry action, plus a note that GitHub Pages is static. This avoids sending users to a dead endpoint. If you have a hosted API, deploy with `API_BASE=https://api.example.com` so the app calls it.

Build and deploy with:

```bash
./scripts/deploy-pages.sh
```

The script builds with `VITE_BASE=/stockpulse-saas/`, sets the Pages `SITE_URL`, writes `404.html`, copies `config.js`/`.nojekyll`, force-pushes the `gh-pages` branch, and enables Pages from `gh-pages:/` when `gh` is available. Override the API URL with `API_BASE=https://api.example.com` before deploying (the default is empty for the static preview).

To point the frontend at a separate API without rebuilding, edit `web/public/config.js` (`apiBase`) and redeploy, or build with `VITE_API_BASE`. For full authentication from Pages, the API must allow the Pages origin and use cross-site cookies (`SameSite=None; Secure`); the current VPS deployment is same-origin and is the simplest full-stack path.

---

## Hosting the API and pointing Pages at it

GitHub Pages cannot run the API. For a full-stack public app, host the API and PostgreSQL on a platform that supports Docker and persistent Postgres (Render is preconfigured in `render.yaml`; Fly, Railway, or a VPS also work). The Pages site stays static and calls the API cross-origin.

1. Deploy the API from the root `Dockerfile` to Render/Fly/Railway, and create a Postgres database in the same region. Expose the internal connection string as `DATABASE_URL`.
2. Set at least:

```
JWT_SECRET=            # auto-generate is fine
APP_ORIGIN=https://addix123.github.io
CORS_ORIGINS=https://addix123.github.io
COOKIE_SAMESITE=none
COOKIE_SECURE=true
TRUST_PROXY=true
STRIPE_WEBHOOK_SECRET=   # only if using Stripe
RAZORPAY_WEBHOOK_SECRET= # only if using Razorpay
```

Leave both blank if you are not using that payment provider; the app starts and those endpoints return 503. Optional Stripe keys/price IDs enable checkout. `COOKIE_SAMESITE=none` requires `COOKIE_SECURE=true` by config validation.

3. Note the API URL (for Render, `https://<service>.onrender.com`). `GET /api/health` should return `{"status":"ok","db":"ok"}`.
4. Point the Pages build at the API and redeploy:

```
API_BASE=https://stockpulse-api.onrender.com ./scripts/deploy-pages.sh
```

The build inlines `API_BASE`; the site uses credentialed fetches. Do not put secrets in the Pages build.
5. Register the Stripe webhook at `https://<api>/api/webhooks/stripe` with the events listed above, and store its signing secret in the API's `STRIPE_WEBHOOK_SECRET`.
6. Sign up on the Pages site, then check `/api/health` and a login. If login fails, verify the exact Pages origin is in `CORS_ORIGINS`, `COOKIE_SAMESITE=none` with `COOKIE_SECURE=true`, and the API is not serving the web build.

Free tiers may sleep, so the first request can take seconds. This section covers a hosted API; the GitHub Pages site alone remains a static preview.

---

## Release

The latest release is [v1.0.0](https://github.com/AddiX123/stockpulse-saas/releases/latest). It includes source archives, built frontend/server bundles, and checksums.

- **Source:** tagged repository archive with the application, schema, seed data, and deployment files.
- **Web bundle:** production React build output.
- **Server bundle:** compiled TypeScript API and runtime metadata.
- **Checks:** backend build, 54/54 tests, and frontend production build.

Container images are built by Docker/CI on a Docker-enabled host, or by GitHub Actions when the workflow is enabled; this source release does not claim prebuilt registry images.

---

## Daily activity

`scripts/daily-commit.sh` records a dated verification heartbeat in `CHANGELOG.md`. It runs the backend test suite and frontend production build, then commits only when today's entry is new.

```bash
./scripts/daily-commit.sh
```

For a server cron job:

```cron
0 9 * * * cd /opt/stockpulse-saas && ./scripts/daily-commit.sh >> /var/log/stockpulse-daily.log 2>&1
```

The heartbeat records verification status; it is not a substitute for meaningful feature work or a fake commit history. A GitHub Actions schedule can run the same checks and commit with `github-actions[bot]`.

---

## Collaborators

| Role | Name | GitHub |
|---|---|---|
| Maintainer | AddiX123 | [@AddiX123](https://github.com/AddiX123) |
| Contributors | See GitHub Insights → Contributors | — |

GitHub collaboration requires an invitation. Open a pull request to propose changes; the maintainer can grant access and add you to this table with your role. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and review expectations.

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

## Verify

```bash
# Backend
cd server
npm run build
npm test            # 39 tests

# Frontend
cd web
npm run build       # generates sitemap.xml/robots.txt, then tsc + vite build
```

For tests, copy `server/.env.test.example` to `server/.env.test` and fill in local test secrets; `.env.test` is gitignored.

Expected:

- Backend build exits 0; Vitest reports 39 passing tests.
- Frontend build exits 0 and writes `dist/sitemap.xml` and `dist/robots.txt`.
- API health: `curl -s http://localhost:4000/health` → `{"status":"ok","db":"ok"}`.

### Browser checks performed

1. `/signup` → create "Browser Retail Co" → redirected to `/dashboard`.
2. Click `+ Add SKU` → create `BRO-100` at 0 stock → row appears and low-stock count is 1.
3. Click `Stock in` → quantity 10 → stock becomes 10, inventory value updates, low-stock badge clears, and a movement is recorded.
4. Sign up a second workspace → redirected to `/dashboard` with the owner role.
5. If a staff account exists, sign in → read-only banner, no `+ Add SKU`, and no stock-in controls on `/products`; suppliers are visible without edit/delete controls. Staff permissions are covered by `server/tests/rbac.test.ts`.
6. `/suppliers` as owner → four suppliers with lead times and add/edit controls.
7. `/pricing` → Free/Pro/Enterprise with monthly/annual toggle.
8. `/` → JSON-LD `SoftwareApplication` present; `/sitemap.xml` and `/robots.txt` return 200.

### GitHub Pages checks

- `https://AddiX123.github.io/stockpulse-saas/` returns 200 with the app shell.
- The built JS/CSS assets and `config.js` return 200 under `/stockpulse-saas/`.
- `/dashboard` and `/pricing` return the SPA shell; GitHub Pages reports HTTP 404 for the path but serves `404.html`, so the client router renders. Without a hosted API, `/dashboard` redirects to `/login` after the 10-second timeout.
- The sign-in and sign-up pages show an API-unreachable banner (with the API URL and a Retry action) and explain that GitHub Pages is static, so users get a clear diagnosis instead of a generic submit failure.
- The Pages build uses the `/stockpulse-saas/` base and a 10-second API timeout, and has no API base by default.

---

## Security and operational notes

- Never commit `.env`, real JWT secrets, database passwords, or webhook secrets. `.gitignore` excludes `.env` and local env files.
- Use HTTPS only in production; Nginx redirects HTTP and sets HSTS once a certificate is issued.
- Keep PostgreSQL on the internal Compose network; only Nginx publishes ports 80/443 in the production stack.
- No demo accounts or seed credentials are shipped. Google-only accounts use an unguessable password hash, so password login is impossible.
- The API validates and rate-limits requests, but deploy behind a normal VPS firewall and keep OS/Docker images patched.
- Plan limits are documented; enforcement is a hardening item. Webhooks are verified with signed test payloads, not live payment accounts.
- See [SECURITY.md](SECURITY.md) for vulnerability reporting.

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, checks, commit style, and pull-request expectations. Small, focused PRs are preferred. Keep tenant isolation and stock-integrity tests passing.

---

## Limitations and next steps

- Dedicated sales/purchase-order CRUD, fulfillment workflows, and accounting integrations are phase 2; stock movements carry order reference types and the ledger is the source of truth.
- Hard plan-limit metering, SSO, invites/roles beyond owner/staff, audit-log UI, native mobile apps, and UI localization are roadmap items.
- The 1.0.0 release is a source/build release. Docker images and a live VPS deployment are built/operated by the deployment environment or CI; this repository does not claim a running public endpoint.
- GitHub Pages is static only. It hosts the SPA, not the API, PostgreSQL, webhooks, or background jobs; use the VPS deployment or the local full-stack run for the full application.
- Docker was not executed in this workspace; CI builds images on GitHub Actions when the workflow is enabled. Production Compose and Certbot are prepared for an Ubuntu VPS.
