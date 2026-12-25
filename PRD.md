# StockPulse Product Requirements Document

**Product:** StockPulse — multi-tenant inventory, supplier, and stock-movement management for product companies
**Version:** 1.0
**Status:** Implemented vertical slice (see Implementation Status)
**Owner:** Product & Engineering

---

## 1. Problem

Product-based companies — retailers, e-commerce sellers, wholesalers, and manufacturers — run inventory in spreadsheets, chat threads, and accounting tools. That creates four expensive failure modes:

1. **Stockouts** on fast-moving SKUs because replenishment is manual and invisible.
2. **Dead stock** because aging inventory is not reviewed against demand and lead times.
3. **Supplier surprises** because lead times, contacts, and order history live in email or spreadsheets.
4. **No audit trail** when stock counts are disputed: a single number with no history of why it changed.

StockPulse gives a small team one trusted workspace: a per-SKU stock ledger, reorder rules, low-stock alerts, supplier records, and CSV-safe bulk imports, with role-based access and a clean dashboard.

## 2. Target users

| Persona | Description | Primary jobs |
|---|---|---|
| Owner / Admin | Runs the business or the operations team | Set up the workspace, invite users, review value and alerts, manage suppliers and catalog |
| Staff / Warehouse | Receives, picks, packs, and counts stock | Record stock-in/out and adjustments, see low-stock alerts, keep records accurate |
| Ops lead | Owns replenishment and supplier relationships | Review reorder suggestions, compare lead times, act on alerts |
| Finance / reporting (secondary) | Needs inventory value and movement history | Export data, reconcile stock, audit changes |

The product is designed for a single organization per workspace, with multiple users inside it. It is not an ERP replacement and does not replace accounting.

## 3. Goals and non-goals

### Goals

- Give every stock change a permanent, signed audit record.
- Make low stock visible immediately on the dashboard and in product views.
- Track suppliers and lead times so replenishment is based on data.
- Support safe bulk CSV import/export without breaking catalog integrity.
- Enforce strict tenant isolation and role-based access.
- Support plan tiers and payment-provider webhooks (Stripe and Razorpay) without manual upgrades.

### Non-goals for this release

- Full sales-order and purchase-order CRUD (stock movements carry an order reference type; a dedicated orders module is phase 2).
- Accounting, tax, invoicing, or multi-currency.
- Barcode/hardware integration, AI demand forecasting, or ML-based replenishment.
- Real-time collaborative editing or offline mobile apps.
- Native mobile applications (responsive web only).

## 4. Personas and user stories

- As an **owner**, I want to create a workspace, add products and suppliers, and see inventory value and low-stock alerts so I can make replenishment decisions.
- As a **staff member**, I want to receive stock or fulfill an order quickly and have the ledger update without duplicating inventory.
- As an **owner**, I want to adjust stock for a count or damage with a reason so the ledger explains itself.
- As an **ops lead**, I want to see which SKUs are at or below reorder point and how much to order.
- As an **owner**, I want to import a catalog or export it safely for accounting or a migration.
- As an **owner**, I want to upgrade from Free to Pro/Enterprise through a payment provider so the plan changes without manual database edits.

## 5. Functional requirements

### 5.1 Workspace and access

- **FR-1 — Registration:** A new owner can create an organization and their user account in one transaction. Email is globally unique; the owner is the only initial role.
- **FR-2 — Login/logout:** Registered users can sign in with email and password, see their workspace, and log out. Passwords are hashed with Argon2id.
- **FR-3 — Sessions:** API clients use a signed JWT bearer token. The web app also supports an httpOnly cookie session. Tokens carry user, organization, and role claims and expire.
- **FR-4 — Roles:** `owner` can manage products/suppliers, import CSVs, and adjust stock. `staff` can view inventory and record movements but cannot edit catalog/supplier records. A `manager` role is reserved for future expansion and is not exposed in this build.
- **FR-5 — Tenant isolation:** Every tenant-owned query is scoped by the authenticated user's `org_id`. Cross-tenant reads and writes return 404, never another tenant's data.

### 5.2 Catalog and suppliers

- **FR-6 — Product CRUD:** Owners can create, read, update, and deactivate products. Each product has a unique SKU per organization, supplier, cost, selling price, current stock, reorder point, and active flag.
- **FR-7 — Supplier CRUD:** Owners can create, read, update, and deactivate suppliers. Supplier email is unique within an organization and must be valid when provided.
- **FR-8 — Search/filter/pagination:** Products can be searched by SKU or name, filtered to low-stock or inactive-inclusive, and paginated. Suppliers can be listed with active/inactive semantics.
- **FR-9 — Referential integrity:** A product must reference a supplier in the same organization. Deleting a supplier that is still referenced is rejected.

### 5.3 Stock ledger

- **FR-10 — Movements:** Every stock change is a `stock_movements` row with type `IN` (positive quantity), `OUT` (negative quantity), or `ADJUSTMENT` (non-zero signed quantity), a note, optional reference, and the acting user.
- **FR-11 — Atomic adjustments:** A stock movement updates the product's `current_stock` in the same transaction with row locking. An `OUT` or negative adjustment that would make stock negative is rejected with 409 and writes no movement.
- **FR-12 — Low-stock alert:** `GET /api/products/low-stock` and `/api/dashboard/low-stock` return active products where `current_stock <= reorder_point`, including suggested order quantity and supplier/lead-time context.
- **FR-13 — Replenishment suggestion:** Suggested order quantity is rule-based: target = reorder point + average daily demand × (lead time + 7 days), floored at zero. Demand is derived from recent movements.
- **FR-14 — Dashboard:** The summary returns SKU count, low-stock count, inventory value at selling price, movements today, and a 14-day daily net movement trend.
- **FR-15 — Quick actions:** The dashboard and product list allow owners to open a quick stock-in/out/adjustment modal without leaving the page.

### 5.4 Bulk CSV

- **FR-16 — Export:** Owners can download all visible products as RFC-4180 CSV with stable columns and money as decimal strings.
- **FR-17 — Import:** Owners can upload a CSV with a validated header. The importer creates or updates products idempotently by SKU, upserts suppliers by email, reports created/updated/skipped counts, and rejects malformed rows without partial success.
- **FR-18 — Validation:** Missing required fields, invalid prices, invalid stock, duplicate SKUs within a file, and invalid supplier data are surfaced clearly. Security limits apply to file size and request body.

### 5.5 Plans and webhooks

- **FR-19 — Plans:** Organizations have `free`, `pro`, or `enterprise` plan tiers and a subscription status. The dashboard reflects the current plan.
- **FR-20 — Stripe webhooks:** `POST /api/webhooks/stripe` verifies the Stripe `t=...,v1=...` signature, processes `checkout.session.completed`, maps the customer/price to a plan, and is idempotent by Stripe event ID.
- **FR-21 — Razorpay webhooks:** `POST /api/webhooks/razorpay` verifies the HMAC signature over the raw body, processes `payment.captured`, maps the payment/order to a plan, and is idempotent by Razorpay event ID.
- **FR-22 — Webhook security:** Invalid or tampered signatures return 400. Events are stored in `webhook_events` with a unique `(provider, event_id)` so replays are acknowledged but not reprocessed.
- **FR-23 — Tier enforcement:** Plan tier is read from the organization on every request. Product/supplier writes are role-gated, not tier-gated in this build; plan limits are a documented roadmap item.

### 5.6 Frontend and SEO

- **FR-24 — Marketing:** A high-converting landing page explains the value, shows a demo workspace, and links to pricing/signup. Pricing offers Free/Pro/Enterprise with a monthly/annual toggle.
- **FR-25 — Dashboard:** KPI cards, an interactive 14-day stock chart, low-stock badges, a quick stock modal, and a recent catalog table.
- **FR-26 — Product/supplier pages:** Search, filters, CSV export/import, add/edit modals, and role-aware read-only states.
- **FR-27 — SEO:** Dynamic `sitemap.xml`, `robots.txt`, and a JSON-LD `SoftwareApplication` script on the landing page. Auth pages are disallowed in robots.
- **FR-28 — Responsive:** Layout is usable on mobile, tablet, and desktop; tables scroll horizontally on narrow screens.

## 6. Plans and feature matrix

| Capability | Free | Pro | Enterprise |
|---|---|---|---|
| Products | Up to 3 | Unlimited | Unlimited |
| Users | Up to 2 | Unlimited | Unlimited |
| Suppliers | Basic | Yes | Yes, advanced onboarding |
| Stock movements | Yes | Yes | Yes |
| Low-stock alerts | Yes | Yes | Yes |
| CSV export | Yes | Yes | Yes |
| CSV import | No | Yes | Yes |
| Dashboard KPIs/trends | Basic | Yes | Yes |
| Priority support | No | Yes | Yes |
| Stripe/Razorpay checkout | No | Yes | Yes |

Plan limits are enforced at the product/UI level where present; the backend tier is authoritative for webhooks and subscription state. Hard limits are a phase-2 hardening item.

## 7. Data model and tenancy

Core tables:

- `organizations` — tenant root: id, name, plan_tier, subscription_status, timestamps.
- `users` — id, org_id, email (globally unique), name, role (`owner`/`staff`), Argon2id password hash.
- `suppliers` — id, org_id, name, contact_email, lead_time_days, active, timestamps.
- `products` — id, org_id, SKU (unique per org), name, supplier_id (composite FK to suppliers id+org_id), cost/selling price (`numeric(12,2)`), current_stock, reorder_point, active, timestamps.
- `stock_movements` — id, org_id, product_id (composite FK), type, signed quantity, unit_cost, reference type/id, note, created_by, timestamp.

Invariants:

- Every tenant-owned table carries `org_id` and every query filters by it.
- `current_stock` is denormalized from the ledger but always updated in the same transaction as the movement.
- Stock quantities are non-negative; movement signs are constrained by type.
- Money is `numeric(12,2)` and serialized as JSON strings.
- Composite foreign keys `(id, org_id)` prevent cross-tenant references.

Full DDL is in `schema.sql` (standalone, transactional) and `server/db/migrations/001_init.sql` (migration runner format). Seed data creates two demo organizations with owners/staff and 20 SKUs total.

## 8. API overview

Base URL: `/api`.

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

Conventions: JSON bodies, money as strings, quantities as integers, errors as `{ error: { code, message } }`, 401 for unauthenticated, 403 for role/plan denial, 404 for missing/cross-tenant records, 409 for conflicts/insufficient stock, 422 for validation failures.

## 9. Non-functional requirements

- **Security:** Argon2id passwords; JWT signing with a strong secret; httpOnly/secure/sameSite cookie option; HMAC verification for both payment providers; input validation with Zod; parameterized SQL; rate limiting; helmet headers; no secrets in logs or the client bundle.
- **Tenant isolation:** Application-level `org_id` scoping on every query plus composite foreign keys. Automated tests cover cross-tenant 404s.
- **Reliability:** Stock updates are transactional and locked; failed adjustments leave no partial movement. Webhooks are idempotent.
- **Performance:** Dashboard and low-stock queries are indexed by `(org_id, ...)`; the 14-day trend aggregates in SQL. Target p95 under 300 ms for list/summary endpoints at demo scale.
- **Accessibility:** Semantic labels, keyboard-focusable controls, visible focus, and sufficient color contrast in core flows.
- **SEO:** Static-generated sitemap/robots, canonical metadata, JSON-LD on the landing page, and no auth pages in the sitemap.
- **Compatibility:** PostgreSQL 16+; Node 20+; modern evergreen browsers.

## 10. Acceptance criteria (manual verification)

1. Sign up a new organization through `/signup`; the dashboard loads with zero products and the owner role.
2. Add a SKU through `+ Add SKU`; the row appears, and if stock is at or below reorder point, it appears in low-stock alerts.
3. Use `Stock in` for that SKU; the KPI stock count, inventory value, and low-stock list update, and a movement row is created.
4. Log in as the seeded Northwind owner (`owner@northwind.test` / `StockPulse123!`); the dashboard shows seeded products, low-stock items, and a non-empty 14-day trend.
5. Log in as seeded staff (`staff@northwind.test` / `StockPulse123!`); the dashboard shows a read-only banner and no add/edit controls, while products and suppliers are visible.
6. Open `/products`, search/filter, export CSV, and import a valid CSV; the summary and table update.
7. Open `/suppliers`; list, edit, and add suppliers as an owner; a staff user sees read-only controls.
8. Verify `/sitemap.xml`, `/robots.txt`, and the landing JSON-LD are served correctly.
9. Run the backend test suite (`30+` tests) and the frontend production build successfully.
10. Verify cross-tenant access returns 404 and insufficient stock returns 409 without a movement.

## 11. Implementation status

Implemented in this vertical slice:

- PostgreSQL schema, migration runner, and seed data (2 organizations, 8 suppliers, 20 SKUs, historical movements).
- Express + TypeScript API: Argon2id auth, JWT/cookie sessions, RBAC, tenant-scoped products/suppliers, atomic movements, low-stock, dashboard, reorder suggestions, CSV export/import, Stripe and Razorpay webhooks.
- React + Vite + TypeScript + Tailwind UI: landing, pricing, login, signup, dashboard, products, suppliers, modals, chart, badges, SEO files.
- Test coverage: 30 backend tests covering auth, RBAC, products, movements, suppliers, CSV, dashboard, reorder, webhooks, and AI explainer.
- Docker/Compose/Nginx and GitHub Actions CI (see DevOps).

Not yet implemented:

- Dedicated sales/purchase order CRUD, fulfillment workflows, and invoice/accounting integrations.
- Hard plan-limit enforcement, SSO, invites/roles beyond owner/staff, audit log UI, and mobile native apps.
- Real payment provider accounts/end-to-end payment tests; webhooks are verified with signed test payloads.
- AI demand forecasting (the reorder engine is rule-based; an optional LLM explanation is feature-flagged).

## 12. Risks and open questions

- **Tier limits vs. usage:** Free/Pro/Enterprise limits need metering and UI messaging before public launch.
- **Payment webhook mapping:** Production account IDs, prices, and customer mapping must be configured per provider; local verification uses signed fixtures.
- **CSV schema stability:** Adding columns or product variants requires a versioned import contract.
- **Demand accuracy:** Rule-based reorder suggestions depend on movement history; a true forecast needs more data and validation.
- **Multi-currency/units:** Not supported; assumptions must be confirmed with target customers.
- **Order management:** The phase-2 orders module must reconcile with stock movements to avoid double-counting.

## 13. Milestones

1. **M1 — Foundation:** schema, auth, tenant scoping, seed.
2. **M2 — Operations:** product/supplier CRUD, movements, low-stock, dashboard.
3. **M3 — Bulk & billing:** CSV import/export, Stripe/Razorpay webhooks, plan tiers.
4. **M4 — Experience & DevOps:** dashboard/products/suppliers UI, SEO, Docker/Compose/CI.
5. **M5 — Orders & hardening:** order CRUD, plan limits, observability, mobile/accessibility pass.
