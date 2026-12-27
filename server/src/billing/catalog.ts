import { config } from '../config.js';
import { HttpError } from '../http/errors.js';

export type PlanTier = 'free' | 'pro' | 'enterprise';
export type Interval = 'monthly' | 'annual';
export type BillingStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'incomplete'
  | 'unpaid'
  | 'canceled';

export type CheckoutPlan = 'pro' | 'enterprise' | 'lifetime';

export function normalizePlan(value: unknown): PlanTier | null {
  const text = String(value ?? '').toLowerCase();
  if (text.includes('enterprise')) return 'enterprise';
  if (text.includes('pro')) return 'pro';
  if (text.includes('free')) return 'free';
  return null;
}

export function priceIdFor(plan: CheckoutPlan, interval: Interval): string {
  if (plan === 'enterprise') {
    throw new HttpError(400, 'enterprise_sales', 'Enterprise is sold by contact, not self-serve checkout');
  }
  if (plan === 'lifetime') {
    if (!config.stripeLifetimePriceId) {
      throw new HttpError(503, 'billing_not_configured', 'Lifetime pricing is not configured');
    }
    return config.stripeLifetimePriceId;
  }

  const key =
    plan === 'pro'
      ? interval === 'annual'
        ? 'stripePriceProAnnual'
        : 'stripePriceProMonthly'
      : interval === 'annual'
        ? 'stripePriceEnterpriseAnnual'
        : 'stripePriceEnterpriseMonthly';

  const priceId = config[key];
  if (!priceId) {
    throw new HttpError(503, 'billing_not_configured', 'This plan is not configured yet');
  }
  return priceId;
}

export function planFromPrice(priceId: string | null | undefined): PlanTier | null {
  if (!priceId) return null;
  if (priceId === config.stripePriceProMonthly || priceId === config.stripePriceProAnnual) return 'pro';
  if (
    priceId === config.stripePriceEnterpriseMonthly ||
    priceId === config.stripePriceEnterpriseAnnual
  ) {
    return 'enterprise';
  }
  return null;
}

export function statusFromStripe(status: string | null | undefined): BillingStatus {
  switch (status) {
    case 'trialing':
      return 'trial';
    case 'active':
      return 'active';
    case 'past_due':
      return 'past_due';
    case 'unpaid':
      return 'unpaid';
    case 'incomplete':
      return 'incomplete';
    case 'canceled':
    case 'incomplete_expired':
      return 'canceled';
    default:
      return 'past_due';
  }
}

export function isPaidPlan(plan: PlanTier | string | null | undefined): boolean {
  return plan === 'pro' || plan === 'enterprise';
}

export function checkoutParams(plan: CheckoutPlan, interval: Interval) {
  return { plan, interval, priceId: priceIdFor(plan, interval) };
}