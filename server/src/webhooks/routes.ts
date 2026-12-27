import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { planFromPrice, statusFromStripe } from '../billing/catalog.js';

export const webhooksRouter = Router();

const PLANS = new Set(['free', 'pro', 'enterprise']);

function normalizePlan(value: unknown): 'free' | 'pro' | 'enterprise' | null {
  const text = String(value ?? '').toLowerCase();
  if (text.includes('enterprise')) return 'enterprise';
  if (text.includes('pro')) return 'pro';
  if (text.includes('free')) return 'free';
  return null;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function verifyStripe(raw: Buffer, header: string | undefined, secret: string): void {
  if (!secret) throw new HttpError(503, 'webhook_not_configured', 'Stripe webhook secret is not configured');
  if (!header) throw new HttpError(400, 'missing_signature', 'Missing Stripe-Signature header');

  const parts = new Map<string, string>();
  for (const item of header.split(',')) {
    const [key, value] = item.split('=');
    if (key && value) parts.set(key, value);
  }

  const timestamp = parts.get('t');
  const signature = parts.get('v1');
  if (!timestamp || !signature) {
    throw new HttpError(400, 'invalid_signature', 'Malformed Stripe-Signature header');
  }

  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    throw new HttpError(400, 'stale_signature', 'Stripe timestamp is too old');
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${raw.toString('utf8')}`)
    .digest('hex');

  if (!timingSafeEqualHex(expected, signature)) {
    throw new HttpError(400, 'invalid_signature', 'Stripe signature verification failed');
  }
}

function verifyRazorpay(raw: Buffer, signature: string | undefined, secret: string): void {
  if (!secret) throw new HttpError(503, 'webhook_not_configured', 'Razorpay webhook secret is not configured');
  if (!signature) {
    throw new HttpError(400, 'missing_signature', 'Missing X-Razorpay-Signature header');
  }
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  if (!timingSafeEqualHex(expected, signature)) {
    throw new HttpError(400, 'invalid_signature', 'Razorpay signature verification failed');
  }
}

async function recordAndApply(
  provider: 'stripe' | 'razorpay',
  eventId: string,
  eventType: string,
  payload: unknown,
  apply: () => Promise<{ planTier?: string; ignored?: boolean }>,
) {
  const inserted = await query<{ id: string }>(
    `insert into webhook_events (provider, event_id, event_type, payload)
     values ($1, $2, $3, $4::jsonb)
     on conflict (provider, event_id) do nothing
     returning id`,
    [provider, eventId, eventType, JSON.stringify(payload)],
  );

  if (inserted.rowCount === 0) return { duplicate: true };

  try {
    return { received: true, ...(await apply()) };
  } catch (err) {
    await query(
      'delete from webhook_events where provider = $1 and event_id = $2',
      [provider, eventId],
    );
    throw err;
  }
}

function stripeOrgId(event: any): string | null {
  const object = event?.data?.object ?? {};
  return (
    object?.metadata?.org_id ??
    object?.client_reference_id ??
    object?.customer?.metadata?.org_id ??
    object?.subscription?.metadata?.org_id ??
    null
  );
}

function stripePlanFromSubscription(sub: any): 'free' | 'pro' | 'enterprise' | null {
  const priceId = sub?.items?.data?.[0]?.price?.id;
  const fromPrice = planFromPrice(priceId);
  if (fromPrice) return fromPrice;
  return normalizePlan(sub?.metadata?.tier ?? sub?.metadata?.plan);
}

function isoFromStripe(value: unknown): Date | null {
  if (typeof value === 'number' && value > 0) return new Date(value * 1000);
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

async function applySubscription(
  orgId: string,
  plan: 'free' | 'pro' | 'enterprise',
  status: 'trial' | 'active' | 'past_due' | 'incomplete' | 'unpaid' | 'canceled',
  sub: any,
  eventCreated: number,
): Promise<string | null> {
  const result = await query<{ plan_tier: string }>(
    `update organizations set
       plan_tier = $2,
       subscription_status = $3,
       stripe_subscription_id = $4,
       stripe_price_id = $5,
       trial_ends_at = $6,
       current_period_end = $7,
       canceled_at = case when $3 = 'canceled' then coalesce(canceled_at, now()) else canceled_at end,
       past_due_since = case when $3 = 'past_due' then coalesce(past_due_since, now())
                            when $3 <> 'past_due' then null end,
       last_event_created = $8
     where id = $1 and $8 > last_event_created
     returning plan_tier`,
    [
      orgId,
      plan,
      status,
      sub?.id ?? null,
      sub?.items?.data?.[0]?.price?.id ?? null,
      isoFromStripe(sub?.trial_end),
      isoFromStripe(sub?.current_period_end),
      eventCreated,
    ],
  );
  return result.rows[0]?.plan_tier ?? null;
}

async function applyStripe(event: any) {
  const type = event?.type ?? '';
  const object = event?.data?.object ?? {};
  const eventCreated = Math.max(1, Number(event?.created ?? 1));

  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
    const orgId = stripeOrgId(event);
    if (!orgId) return { ignored: true };

    if (object.mode === 'payment' && object.payment_status === 'paid') {
      const result = await query<{ plan_tier: string }>(
        `update organizations set
           plan_tier = 'pro',
           subscription_status = 'active',
           lifetime_pro = true,
           last_event_created = $2
         where id = $1 and $2 > last_event_created
         returning plan_tier`,
        [orgId, eventCreated],
      );
      return { planTier: result.rows[0]?.plan_tier ?? 'pro' };
    }

    const plan = normalizePlan(object.metadata?.tier) ?? 'pro';
    const result = await query<{ plan_tier: string }>(
      `update organizations set plan_tier = $2, subscription_status = 'trial', last_event_created = $3
       where id = $1 and $3 > last_event_created
       returning plan_tier`,
      [orgId, plan, eventCreated],
    );
    return { planTier: result.rows[0]?.plan_tier ?? plan };
  }

  if (type.startsWith('customer.subscription.')) {
    const orgId = stripeOrgId(event);
    if (!orgId) return { ignored: true };

    const plan = stripePlanFromSubscription(object) ?? 'free';
    const status = statusFromStripe(object.status);
    const planTier = plan === 'free' && status !== 'canceled' ? 'free' : plan;
    const updated = await applySubscription(orgId, planTier, status, object, eventCreated);
    if (!updated) return { ignored: true };
    return { planTier: updated, status };
  }

  if (type === 'invoice.paid') {
    const customerId = typeof object.customer === 'string' ? object.customer : object.customer?.id;
    if (!customerId) return { ignored: true };

    const org = await query<{ id: string }>(
      'select id from organizations where stripe_customer_id = $1',
      [customerId],
    );
    if (org.rowCount === 0) return { ignored: true };

    const result = await query<{ plan_tier: string }>(
      `update organizations set subscription_status = 'active', last_event_created = $2
       where id = $1 and $2 > last_event_created
       returning plan_tier`,
      [org.rows[0].id, eventCreated],
    );
    return { planTier: result.rows[0]?.plan_tier ?? 'free' };
  }

  if (type === 'charge.refunded' || type === 'charge.dispute.created') {
    const paymentIntent = object.payment_intent;
    const metadata =
      (typeof paymentIntent === 'object' ? paymentIntent?.metadata : null) ?? object.metadata ?? {};
    const orgId = metadata.org_id;
    if (!orgId) return { ignored: true };

    if (type === 'charge.refunded' && metadata.kind === 'lifetime_pro') {
      const result = await query<{ plan_tier: string }>(
        `update organizations set
           plan_tier = 'free',
           subscription_status = 'canceled',
           lifetime_pro = false,
           canceled_at = coalesce(canceled_at, now()),
           past_due_since = null,
           last_event_created = $2
         where id = $1 and $2 > last_event_created
         returning plan_tier`,
        [orgId, eventCreated],
      );
      return { planTier: result.rows[0]?.plan_tier ?? 'free' };
    }

    const result = await query<{ plan_tier: string }>(
      `update organizations set
         subscription_status = 'past_due',
         past_due_since = coalesce(past_due_since, now()),
         last_event_created = $2
       where id = $1 and $2 > last_event_created
       returning plan_tier`,
      [orgId, eventCreated],
    );
    return { planTier: result.rows[0]?.plan_tier ?? 'free' };
  }

  return { ignored: true };
}

function razorpayOrgId(event: any): string | null {
  const entity =
    event?.payload?.payment?.entity ??
    event?.payload?.subscription?.entity ??
    event?.payload?.order?.entity ??
    {};
  return entity?.notes?.org_id ?? entity?.notes?.orgId ?? null;
}

function razorpayPlan(event: any): 'free' | 'pro' | 'enterprise' | null {
  const entity =
    event?.payload?.payment?.entity ??
    event?.payload?.subscription?.entity ??
    event?.payload?.order?.entity ??
    {};
  const notes = entity?.notes ?? {};
  return normalizePlan(notes.plan ?? notes.plan_id) ?? normalizePlan(entity?.plan_id);
}

async function applyRazorpay(event: any) {
  const orgId = razorpayOrgId(event);
  const plan = razorpayPlan(event);
  if (!orgId || !plan) return { ignored: true };

  const canceled = event?.type === 'subscription.cancelled';
  const status = canceled ? 'canceled' : 'active';

  await query(
    'update organizations set plan_tier = $1, subscription_status = $2 where id = $3',
    [plan, status, orgId],
  );
  return { planTier: plan };
}

webhooksRouter.post('/stripe', async (req, res, next) => {
  try {
    const raw = req.body as Buffer;
    if (!Buffer.isBuffer(raw)) throw new HttpError(400, 'invalid_body', 'Expected raw JSON body');

    verifyStripe(raw, req.get('stripe-signature'), config.stripeWebhookSecret);

    const event = JSON.parse(raw.toString('utf8'));
    if (!event?.id || !event?.type) {
      throw new HttpError(400, 'invalid_event', 'Event is missing id or type');
    }

    const result = await recordAndApply('stripe', event.id, event.type, event, () => applyStripe(event));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

webhooksRouter.post('/razorpay', async (req, res, next) => {
  try {
    const raw = req.body as Buffer;
    if (!Buffer.isBuffer(raw)) throw new HttpError(400, 'invalid_body', 'Expected raw JSON body');

    verifyRazorpay(raw, req.get('x-razorpay-signature'), config.razorpayWebhookSecret);

    const event = JSON.parse(raw.toString('utf8'));
    if (!event?.id || !event?.type) {
      throw new HttpError(400, 'invalid_event', 'Event is missing id or type');
    }

    const result = await recordAndApply('razorpay', event.id, event.type, event, () => applyRazorpay(event));
    res.json(result);
  } catch (err) {
    next(err);
  }
});
