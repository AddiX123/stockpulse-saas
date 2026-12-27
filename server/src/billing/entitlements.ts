import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { config } from '../config.js';

export type OrgBilling = {
  plan_tier: string;
  subscription_status: string;
  lifetime_pro: boolean;
  past_due_since: Date | null;
  current_period_end: Date | null;
  trial_ends_at: Date | null;
  stripe_customer_id: string | null;
  product_count: number;
};

export async function getOrgBilling(orgId: string): Promise<OrgBilling> {
  const result = await query<OrgBilling>(
    `select o.plan_tier,
            o.subscription_status,
            o.lifetime_pro,
            o.past_due_since,
            o.current_period_end,
            o.trial_ends_at,
            o.stripe_customer_id,
            (select count(*)::int from products p
              where p.org_id = o.id and p.active) as product_count
       from organizations o
      where o.id = $1`,
    [orgId],
  );

  if (result.rowCount === 0) {
    throw new HttpError(404, 'org_not_found', 'Organization not found');
  }
  return result.rows[0];
}

export function hasProAccess(org: OrgBilling): boolean {
  if (org.lifetime_pro) return true;
  if (org.plan_tier !== 'pro' && org.plan_tier !== 'enterprise') return false;

  if (org.subscription_status === 'active' || org.subscription_status === 'trial') return true;

  if (org.subscription_status === 'past_due') {
    const since = org.past_due_since ? new Date(org.past_due_since).getTime() : 0;
    return Date.now() - since < 7 * 24 * 60 * 60 * 1000;
  }

  return false;
}

export function assertCanWrite(org: OrgBilling): void {
  const paid = org.plan_tier === 'pro' || org.plan_tier === 'enterprise' || org.lifetime_pro;
  if (paid && !hasProAccess(org)) {
    throw new HttpError(
      403,
      'read_only_plan',
      'Your plan is no longer active. Update your payment method to keep editing.',
    );
  }
}

export async function assertProductLimit(orgId: string): Promise<void> {
  const org = await getOrgBilling(orgId);
  assertCanWrite(org);
  if (hasProAccess(org)) return;

  if (org.product_count >= config.freeProductLimit) {
    throw new HttpError(
      402,
      'plan_limit_exceeded',
      `The free plan is limited to ${config.freeProductLimit} products. Upgrade to keep adding.`,
      { limit: config.freeProductLimit },
    );
  }
}