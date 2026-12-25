# StockPulse SaaS — backend vertical slice

Multi-tenant inventory, order, and supplier management SaaS. This repository currently contains the backend foundation and the first vertical slice: authentication, products, and atomic stock movements.

## Status

Working and verified against a real PostgreSQL 19 instance:

- TypeScript/Express API with config validation, pg connection pool, central error mapping, httpOnly session cookies, CSRF origin guard, and rate limiting.
- Argon2id password hashing and opaque DB-backed session tokens (SHA-256 token hashes).
- Registration/login/logout/`/me`, email uniqueness, duplicate-SKU conflicts, and tenant-scoped 404s.
- Products: create/list/detail/patch/deactivate, supplier linkage, active filtering, pagination/search/low-stock filters.
- Stock movements: signed IN/OUT/ADJUSTMENT quantities, row-level locking, no-negative-stock enforcement, concurrency test, and `sum(movements.quantity) = current_stock` consistency check.

Not yet implemented: React web app, suppliers CRUD, sales orders, dashboard, reorder suggestions/AI, Docker Compose, seed script, and Playwright E2E.

Verification: `npm run build` passes; `npx vitest run` passes 15 tests across auth, products, stock movements, session tokens, and password hashing.

## Requirements

- Node 20+ (developed on Node 26) and npm.
- PostgreSQL 16+ on `localhost:5432` with a role `inventory` / password `inventory` and databases `stockpulse` and `stockpulse_test`. The Docker Compose target is PostgreSQL 16; the local verification used PostgreSQL 19.

## Setup

```bash
cd server
npm install

# Create the databases if they do not exist (as the inventory role):
psql "postgres://inventory:inventory@localhost:5432/postgres" -c 'CREATE DATABASE stockpulse;'
psql "postgres://inventory:inventory@localhost:5432/postgres" -c 'CREATE DATABASE stockpulse_test;'

# Apply migrations to both databases
npm run db:migrate
DATABASE_URL='postgres://inventory:inventory@localhost:5432/stockpulse_test' npm run db:migrate

# Start the API on http://localhost:4000
npm run dev
```

`server/.env` points at `stockpulse`; `server/.env.test` points at `stockpulse_test`. Copy from `server/.env.example` / `server/.env.test.example` if needed.

## Verify

```bash
cd server
npm run build
npx vitest run
```

Expected: TypeScript exits 0; Vitest reports `5 passed` test files and `15 passed` tests.

Smoke test:

```bash
curl -s -c /tmp/sp.cookies -X POST http://localhost:4000/api/auth/register \
  -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5173' \
  -d '{"organizationName":"Acme Retail","name":"Ada Owner","email":"ada@acme.test","password":"correct-horse-battery"}'

curl -s -b /tmp/sp.cookies http://localhost:4000/api/products
```

## API map

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/products`, `POST /api/products`, `GET /api/products/:id`, `PATCH /api/products/:id`
- `POST /api/products/:id/stock-movements` (`IN`, `OUT`, or signed `ADJUSTMENT`)

All `/api` mutations require an `Origin` matching `APP_ORIGIN` and a valid session cookie. `owner`/`manager` can mutate products and stock; `staff` can read in the current slice.

## Next steps

Suppliers CRUD, sales orders with atomic stock decrements, dashboard/reorder, the React app, Docker/Compose, seed data, and E2E. The canonical plan is `../PLAN.md`.
