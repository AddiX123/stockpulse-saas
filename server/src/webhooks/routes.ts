import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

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
  return object?.metadata?.org_id ?? object?.client_reference_id ?? object?.customer?.metadata?.org_id ?? null;
}

function stripePlan(object: any): 'free' | 'pro' | 'enterprise' | null {
  const metadata = object?.metadata ?? {};
  const direct = normalizePlan(metadata.tier ?? metadata.plan);
  if (direct) return direct;
  return normalizePlan(object?.plan?.id ?? object?.id ?? object?.price?.id);
}

async function applyStripe(event: any) {
  const orgId = stripeOrgId(event);
  const plan = stripePlan(event?.data?.object);
  if (!orgId || !plan) return { ignored: true };

  const canceled = event?.type === 'customer.subscription.deleted';
  const status = canceled ? 'canceled' : 'active';

  await query(
    'update organizations set plan_tier = $1, subscription_status = $2 where id = $3',
    [plan, status, orgId],
  );
  return { planTier: plan };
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
