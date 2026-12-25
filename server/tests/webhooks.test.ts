import { beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { config } from '../src/config.js';
import { registerOrg, truncateAll } from './helpers.js';

function signStripe(raw: Buffer, secret: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

function signRazorpay(raw: Buffer, secret: string) {
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

describe('billing webhooks', () => {
  beforeEach(truncateAll);

  it('applies a signed Stripe checkout event and is idempotent', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const me = await agent.get('/api/auth/me');
    const orgId = me.body.organization.id;

    const payload = {
      id: 'evt_stripe_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { org_id: orgId, tier: 'pro' },
        },
      },
    };
    const raw = Buffer.from(JSON.stringify(payload));
    const signature = signStripe(raw, config.stripeWebhookSecret);

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', signature)
      .send(raw.toString());

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ received: true, planTier: 'pro' });

    const after = await agent.get('/api/auth/me');
    expect(after.body.organization.planTier).toBe('pro');

    const duplicate = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', signature)
      .send(raw.toString());

    expect(duplicate.status).toBe(200);
    expect(duplicate.body).toMatchObject({ duplicate: true });
  });

  it('rejects an invalid Stripe signature', async () => {
    const payload = Buffer.from(JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed', data: { object: {} } }));
    const timestamp = Math.floor(Date.now() / 1000);
    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', `t=${timestamp},v1=deadbeef`)
      .send(payload.toString());

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_signature');
  });

  it('applies a signed Razorpay subscription event', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const me = await agent.get('/api/auth/me');
    const orgId = me.body.organization.id;

    const payload = {
      id: 'evt_razorpay_1',
      type: 'subscription.updated',
      payload: {
        subscription: {
          entity: {
            notes: { org_id: orgId, plan: 'enterprise' },
          },
        },
      },
    };
    const raw = Buffer.from(JSON.stringify(payload));
    const signature = signRazorpay(raw, config.razorpayWebhookSecret);

    const res = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signature)
      .send(raw.toString());

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ received: true, planTier: 'enterprise' });

    const after = await agent.get('/api/auth/me');
    expect(after.body.organization.planTier).toBe('enterprise');
  });
});
