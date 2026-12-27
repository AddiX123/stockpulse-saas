BEGIN;

-- Stripe billing identifiers and subscription timing.
ALTER TABLE organizations
  ADD COLUMN stripe_customer_id text,
  ADD COLUMN stripe_subscription_id text,
  ADD COLUMN stripe_price_id text,
  ADD COLUMN trial_ends_at timestamptz,
  ADD COLUMN current_period_end timestamptz,
  ADD COLUMN canceled_at timestamptz,
  ADD COLUMN past_due_since timestamptz,
  ADD COLUMN last_event_created bigint NOT NULL DEFAULT 0,
  ADD COLUMN lifetime_pro boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX organizations_stripe_customer_id_idx
  ON organizations (stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

CREATE UNIQUE INDEX organizations_stripe_subscription_id_idx
  ON organizations (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

-- The column-level check in 001_init.sql is named this by default. If your
-- Postgres version names it differently, adjust the constraint name below.
ALTER TABLE organizations DROP CONSTRAINT organizations_subscription_status_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_status_check
  CHECK (subscription_status IN ('trial', 'active', 'past_due', 'incomplete', 'unpaid', 'canceled'));

COMMIT;