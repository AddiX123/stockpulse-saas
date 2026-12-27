import { beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { registerOrg, truncateAll } from './helpers.js';

function signStripe(raw: Buffer, secret: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

async function postStripe(payload: unknown) {
  const raw = Buffer.from(JSON.stringify(payload));
  const signature = signStripe(raw, config.stripeWebhookSecret);
  return request(app)
    .post('/api/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', signature)
    .send(raw.toString());
}

async function orgOf(agent: ReturnType<typeof request.agent>) {
  const me = await agent.get('/api/auth/me');
  return me.body.organization.id as string;
}

describe('Stripe subscription webhooks', () => {
  beforeEach(truncateAll);

  it('applies a trialing subscription and stores timing fields', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const orgId = await orgOf(agent);

    const now = Math.floor(Date.now() / 1000);
    const res = await postStripe({
      id: 'evt_sub_created',
      type: 'customer.subscription.created',
      created: now,
      data: {
        object: {
          id: 'sub_123',
          status: 'trialing',
          trial_end: now + 14 * 86400,
          current_period_end: now + 30 * 86400,
          metadata: { org_id: orgId, tier: 'pro' },
          items: { data: [{ price: { id: 'price_pro_monthly' } }] },
        },
      },
    });

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ received: true, planTier: 'pro', status: 'trial' });

    const org = await pool.query(
      'select plan_tier, subscription_status, stripe_subscription_id, trial_ends_at, current_period_end from organizations where id = $1',
      [orgId],
    );
    expect(org.rows[0]).toMatchObject({
      plan_tier: 'pro',
      subscription_status: 'trial',
      stripe_subscription_id: 'sub_123',
    });
    expect(new Date(org.rows[0].trial_ends_at).getTime()).toBe((now + 14 * 86400) * 1000);
  });

  it('ignores a duplicate event and a stale event', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const orgId = await orgOf(agent);

    const now = Math.floor(Date.now() / 1000);
    const base = {
      id: 'evt_sub_2',
      type: 'customer.subscription.created',
      data: {
        object: {
          id: 'sub_456',
          status: 'active',
          metadata: { org_id: orgId, tier: 'pro' },
          items: { data: [{ price: { id: 'price_pro_monthly' } }] },
        },
      },
    };

    const first = await postStripe({ ...base, created: now });
    expect(first.status).toBe(200);

    const duplicate = await postStripe({ ...base, created: now });
    expect(duplicate.body).toMatchObject({ duplicate: true });

    const stale = await postStripe({
      ...base,
      id: 'evt_sub_3',
      created: now - 1000,
      data: {
        object: {
          ...(base.data.object as object),
          status: 'canceled',
        },
      },
    });
    expect(stale.status).toBe(200);

    const org = await pool.query('select subscription_status from organizations where id = $1', [orgId]);
    expect(org.rows[0].subscription_status).toBe('active');
  });

  it('grants lifetime Pro for a paid one-time checkout and revokes it on refund', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const orgId = await orgOf(agent);

    const now = Math.floor(Date.now() / 1000);
    const checkout = await postStripe({
      id: 'evt_checkout_lifetime',
      type: 'checkout.session.completed',
      created: now,
      data: {
        object: {
          mode: 'payment',
          payment_status: 'paid',
          metadata: { org_id: orgId, tier: 'pro' },
        },
      },
    });
    expect(checkout.status).toBe(200);

    let org = await pool.query(
      'select plan_tier, subscription_status, lifetime_pro from organizations where id = $1',
      [orgId],
    );
    expect(org.rows[0]).toMatchObject({ plan_tier: 'pro', subscription_status: 'active', lifetime_pro: true });

    const refund = await postStripe({
      id: 'evt_refund_lifetime',
      type: 'charge.refunded',
      created: now + 10,
      data: {
        object: {
          payment_intent: { metadata: { org_id: orgId, kind: 'lifetime_pro' } },
        },
      },
    });
    expect(refund.status).toBe(200);

    org = await pool.query(
      'select plan_tier, subscription_status, lifetime_pro from organizations where id = $1',
      [orgId],
    );
    expect(org.rows[0]).toMatchObject({ plan_tier: 'free', subscription_status: 'canceled', lifetime_pro: false });
  });

  it('marks a paid subscription past due when a charge is disputed', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const orgId = await orgOf(agent);

    const now = Math.floor(Date.now() / 1000);
    await postStripe({
      id: 'evt_sub_paid',
      type: 'customer.subscription.created',
      created: now,
      data: {
        object: {
          id: 'sub_789',
          status: 'active',
          metadata: { org_id: orgId, tier: 'pro' },
          items: { data: [{ price: { id: 'price_pro_monthly' } }] },
        },
      },
    });

    const dispute = await postStripe({
      id: 'evt_dispute',
      type: 'charge.dispute.created',
      created: now + 10,
      data: {
        object: {
          payment_intent: { metadata: { org_id: orgId } },
        },
      },
    });
    expect(dispute.status).toBe(200);

    const org = await pool.query('select subscription_status, past_due_since from organizations where id = $1', [
      orgId,
    ]);
    expect(org.rows[0].subscription_status).toBe('past_due');
    expect(org.rows[0].past_due_since).not.toBeNull();
  });
});