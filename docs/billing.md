# Billing

StockPulse uses Stripe for one-time payments and subscriptions.

## Plans

| Plan | Billing | Amount | Notes |
| --- | --- | --- | --- |
| Free | Free | $0 | Up to 3 active products; core stock movements and low-stock alerts |
| Pro | Recurring | $39/month or $390/year | 14-day trial; unlimited products/users, suppliers, KPIs |
| Lifetime Pro | One-time | $299 | Pro features, no recurring charge |
| Enterprise | Quote | $149/month list | Sales-led; onboarding and support |

Free-plan product caps are enforced server-side on create and on CSV import (the whole import is rejected if it would exceed the cap).

## Checkout

- Recurring: Stripe Checkout `mode: 'subscription'` with a 14-day `trial_period_days`.
- One-time: Stripe Checkout `mode: 'payment'` with `payment_intent_data.metadata.kind = 'lifetime_pro'`.
- The client never sends a Stripe price ID; the server maps plan/interval to configured price IDs.
- Checkout URLs are returned to the authenticated owner; the app redirects to Stripe.
- Success/cancel URLs point to `/billing` and `/pricing`.

## Webhooks (source of truth)

Endpoint: `POST /api/webhooks/stripe` (raw body, Stripe signature, 300-second tolerance).

| Event | Effect |
| --- | --- |
| `checkout.session.completed` / `async_payment_succeeded` | One-time paid: grant `lifetime_pro`, Pro, active. Subscription checkout: set plan and `trial` (the subscription event finalizes periods). |
| `customer.subscription.created/updated/deleted` | Sync plan, status, subscription ID, price ID, trial end, period end, canceled timestamp. |
| `invoice.paid` | Mark the organization active (idempotent, event-ordered). |
| `charge.refunded` (lifetime) | Revoke `lifetime_pro`, set free/canceled. |
| `charge.dispute.created` | Set `past_due` and `past_due_since` for review; does not auto-revoke. |

Events are idempotent via `webhook_events (provider, event_id)` and ordered via `organizations.last_event_created`; stale events are ignored.

## Entitlements

- Pro/enterprise with `active`, `trial`, or `past_due` within 7 days: full access.
- Pro/enterprise `canceled`, `unpaid`, or `incomplete` past grace: read-only (HTTP 403 `read_only_plan`).
- Free: writes allowed up to `FREE_PRODUCT_LIMIT` products (default 3); beyond that HTTP 402 `plan_limit_exceeded`.
- Lifetime Pro: full access permanently (until refunded/revoked).

## Environment

`STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_ANNUAL`,
`STRIPE_PRICE_ENTERPRISE_MONTHLY`, `STRIPE_PRICE_ENTERPRISE_ANNUAL`,
`STRIPE_LIFETIME_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`, `FREE_PRODUCT_LIMIT`.

If the secret key or price IDs are missing, checkout returns 503 and `/billing`
shows that payments are not configured; the app remains usable.

## Tax

Do not enable Stripe Tax `automatic_tax` until registrations are active. When
enabled, set product `tax_code`, price `tax_behavior`, and `automatic_tax` on
Checkout Sessions, subscriptions, and invoices.