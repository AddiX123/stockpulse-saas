# Changelog

All notable changes to StockPulse are documented here. The format follows
Keep a Changelog, and this project uses semantic versioning.

## [Unreleased]

### Added

- GitHub Pages static frontend deployment with base-path builds, SPA `404.html` fallback, runtime API config, and a repeatable `scripts/deploy-pages.sh`.
- A 10-second API timeout so a missing or unreachable API fails fast instead of leaving auth screens loading indefinitely.
- Google sign-in via Google Identity Services, with automatic workspace creation for new accounts and unusable password hashes for Google-only users.
- Removal of the seeded demo accounts and `db:seed` workflow; workspaces are created by sign-up or Google sign-in.
- Fixed Compose `DATABASE_URL` to use `${POSTGRES_PASSWORD}` instead of a placeholder value.
- Multi-stage server image with production dependency installation and a non-root runtime user.
- Expanded GitHub Actions pipeline: server tests, web build, Compose validation, image builds, and GHCR publishing on main.
- Documented the CI/GHCR publishing flow in the production deployment section.
- Show an API-unreachable banner with the API URL and a Retry action on sign-in/sign-up, and classify network/non-JSON responses with actionable errors instead of a generic signup failure.
- Stopped the Pages build from embedding the unresolvable `api.stockpulse.app` default; the static preview now has no API base and explains the limitation.

### Added

- Stripe Checkout for Pro monthly/annual, a contact-sales Enterprise path, and one-time Lifetime Pro; 14-day trials on recurring subscriptions.
- A `/billing` page with plan/trial/renewal status, plan comparison, Stripe Customer Portal links, and owner-only actions; dashboard trial-expiry, past-due, free-limit, and onboarding banners.
- Stripe webhook handling for subscription lifecycle, invoice payment, refunds, and disputes, with idempotency, event ordering, lifetime revocation on refund, and stale-event protection.
- Server-side free-plan product limits (default 3) on product create and CSV import, with 402/403 errors.
- Billing docs, `.env.example`/production Compose variables, and deployment instructions for test-mode checkouts, webhooks, and test cards.
- Cross-origin support for a GitHub Pages frontend plus a separate API: configurable CORS origins, credentialed preflight, and `SameSite=None` cookies when HTTPS is enabled; root Docker image and Render config for a hosted API/Postgres.

### Fixed

- Fixed the products page re-fetching the catalog in a request loop (the loader was a new function on every render and was an effect dependency), which could exhaust the API rate limit and leave the table stuck on "Loading products…".
- Upgraded `zod` to 4.6.7 and `react-router-dom` to 7.18.8, clearing high-severity advisories for memory exhaustion, open redirects, constructor injection, and ReDoS.
- Neutralised spreadsheet formula injection in CSV exports (`=`, `+`, `-`, `@`, TAB, and CR leading text is prefixed) and added `Content-Disposition: attachment` so exports download instead of rendering.
- Added a Content-Security-Policy that permits Google Identity Services while locking every other source to the app origin; the frontend image serves it on the document and cached assets.
- Raised the Nginx body limit to 5 MB so the 2 MB CSV import is not rejected with 413 before reaching the API.
- Trust one proxy hop in production (`TRUST_PROXY=true`) so rate limits key on the client IP instead of the Nginx IP; the default stays false for direct exposure so `X-Forwarded-For` cannot be spoofed.
- Set all package versions to 1.0.0 to match the published release.
- Added regression tests for formula escaping, export headers, proxy-trust parsing, and app wiring.

## [1.0.0] - 2026-12-25

### Added

- Multi-tenant PostgreSQL schema with strict `org_id` isolation and composite foreign keys.
- JWT/cookie authentication, Argon2id passwords, and Owner/Staff RBAC.
- Products, suppliers, stock movements, low-stock alerts, dashboard KPIs, and reorder suggestions.
- CSV import/export with idempotent supplier upserts.
- Stripe and Razorpay webhook verification and idempotent event storage.
- React/Vite/Tailwind frontend with SEO landing, pricing, dashboard, and product management.
- Local Docker Compose, production Compose, Nginx/Certbot deployment script, and GitHub Actions CI.
- Public GitHub release with source and build artifacts.

### Security

- Tenant-scoped 404s, rate limiting, Zod validation, raw-body webhook verification, and encrypted password hashing.
- No production secrets, `.env` files, or webhook credentials are committed.

## Daily activity

- 2026-12-26 — Google sign-in, demo-account removal, Compose password fix, multi-stage Docker image, and expanded CI; 39/39 backend tests and the web build pass.
- 2026-12-25 — initial public release; backend build and 30/30 tests pass; frontend build passes.

- 2026-12-25 — automated check passed (commit 87078b1).
