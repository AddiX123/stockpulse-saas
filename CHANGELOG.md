# Changelog

All notable changes to StockPulse are documented here. The format follows
Keep a Changelog, and this project uses semantic versioning.

## [Unreleased]

### Added

- GitHub Pages static frontend deployment with base-path builds, SPA `404.html` fallback, runtime API config, and a repeatable `scripts/deploy-pages.sh`.
- A 10-second API timeout so a missing or unreachable API fails fast instead of leaving auth screens loading indefinitely.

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

- 2026-12-25 — initial public release; backend build and 30/30 tests pass; frontend build passes.

- 2026-12-25 — automated check passed (commit 87078b1).
