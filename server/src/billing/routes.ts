import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireOwner } from '../auth/middleware.js';
import { HttpError } from '../http/errors.js';
import { config } from '../config.js';
import { getOrgBilling, assertCanWrite, hasProAccess } from './entitlements.js';
import { createCheckoutUrl, createPortalUrl } from './stripe.js';
import { type CheckoutPlan, type Interval, priceIdFor } from './catalog.js';

export const billingRouter = Router();

const checkoutBody = z.object({
  plan: z.enum(['pro', 'enterprise', 'lifetime']),
  interval: z.enum(['monthly', 'annual']).optional(),
});

billingRouter.get('/status', requireAuth, async (req, res, next) => {
  try {
    const org = await getOrgBilling(req.user!.org_id);
    const pro = hasProAccess(org);
    res.json({
      plan: org.plan_tier,
      status: org.subscription_status,
      lifetimePro: org.lifetime_pro,
      trialEndsAt: org.trial_ends_at,
      currentPeriodEnd: org.current_period_end,
      pastDueSince: org.past_due_since,
      billingConfigured: Boolean(config.stripeSecretKey),
      hasCustomer: Boolean(org.stripe_customer_id),
      canManageBilling: req.user!.role === 'owner',
      limits: {
        products: {
          used: org.product_count,
          max: pro ? null : config.freeProductLimit,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

billingRouter.post('/checkout', requireAuth, requireOwner, async (req, res, next) => {
  try {
    const body = checkoutBody.parse(req.body);
    if (body.plan === 'enterprise') {
      throw new HttpError(400, 'enterprise_sales', 'Enterprise is sold by contact');
    }
    const interval: Interval = body.interval ?? 'monthly';
    const org = await getOrgBilling(req.user!.org_id);
    assertCanWrite(org);

    // Validate the price exists before touching Stripe so a misconfigured
    // deployment returns a clear 503 instead of a Checkout error.
    priceIdFor(body.plan, interval);

    const url = await createCheckoutUrl({
      orgId: req.user!.org_id,
      plan: body.plan as CheckoutPlan,
      interval,
      email: req.user!.email,
      name: req.user!.name,
    });
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

billingRouter.post('/portal', requireAuth, requireOwner, async (req, res, next) => {
  try {
    const org = await getOrgBilling(req.user!.org_id);
    assertCanWrite(org);
    const url = await createPortalUrl(req.user!.org_id);
    res.json({ url });
  } catch (err) {
    next(err);
  }
});