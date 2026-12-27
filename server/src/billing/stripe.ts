import Stripe from 'stripe';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { type CheckoutPlan, type Interval, checkoutParams } from './catalog.js';

let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (!config.stripeSecretKey) {
    throw new HttpError(503, 'billing_not_configured', 'Billing is not configured');
  }
  client ??= new Stripe(config.stripeSecretKey, { appInfo: { name: 'stockpulse' } });
  return client;
}

export async function ensureCustomer(orgId: string, email: string, name: string): Promise<string> {
  const existing = await query<{ stripe_customer_id: string | null }>(
    'select stripe_customer_id from organizations where id = $1',
    [orgId],
  );
  const current = existing.rows[0]?.stripe_customer_id;
  if (current) return current;

  const stripe = getStripe();
  const customer = await stripe.customers.create(
    { email, name, metadata: { org_id: orgId } },
    { idempotencyKey: `customer:${orgId}` },
  );

  await query('update organizations set stripe_customer_id = $2 where id = $1', [orgId, customer.id]);
  return customer.id;
}

export async function createCheckoutUrl(input: {
  orgId: string;
  plan: CheckoutPlan;
  interval: Interval;
  email: string;
  name: string;
}): Promise<string> {
  const stripe = getStripe();
  const customerId = await ensureCustomer(input.orgId, input.email, input.name);
  const { priceId } = checkoutParams(input.plan, input.interval);

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: input.plan === 'lifetime' ? 'payment' : 'subscription',
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: input.orgId,
    metadata: { org_id: input.orgId, tier: input.plan === 'lifetime' ? 'pro' : input.plan },
    success_url: `${config.appOrigin}/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.appOrigin}/pricing?canceled=1`,
  };

  if (input.plan === 'lifetime') {
    params.payment_intent_data = {
      metadata: { kind: 'lifetime_pro', org_id: input.orgId },
    };
  } else {
    params.subscription_data = {
      metadata: { org_id: input.orgId, tier: input.plan },
      trial_period_days: 14,
    };
  }

  const session = await stripe.checkout.sessions.create(params, {
    idempotencyKey: `checkout:${input.orgId}:${input.plan}:${input.interval}:${customerId}`,
  });

  if (!session.url) throw new HttpError(500, 'checkout_url_missing', 'Stripe did not return a checkout URL');
  return session.url;
}

export async function createPortalUrl(orgId: string): Promise<string> {
  const result = await query<{ stripe_customer_id: string | null }>(
    'select stripe_customer_id from organizations where id = $1',
    [orgId],
  );
  const customerId = result.rows[0]?.stripe_customer_id;
  if (!customerId) throw new HttpError(409, 'no_customer', 'No billing customer exists for this organization');

  const stripe = getStripe();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${config.appOrigin}/billing`,
  });

  return session.url;
}