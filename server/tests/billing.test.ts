import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { registerOrg, truncateAll } from './helpers.js';

const mocks = vi.hoisted(() => ({
  createCheckoutUrl: vi.fn(),
  createPortalUrl: vi.fn(),
}));

vi.mock('../src/billing/stripe.js', () => mocks);

describe('billing API', () => {
  beforeEach(async () => {
    await truncateAll();
    mocks.createCheckoutUrl.mockReset();
    mocks.createPortalUrl.mockReset();
    mocks.createCheckoutUrl.mockResolvedValue('https://checkout.stripe.test/callback');
    mocks.createPortalUrl.mockResolvedValue('https://portal.stripe.test/callback');
  });

  it('returns the free plan, usage, and the product limit', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent.get('/api/billing/status');

    expect(res.status).toBe(200);
    expect(res.body.plan).toBe('free');
    expect(res.body.status).toBe('trial');
    expect(res.body.lifetimePro).toBe(false);
    expect(res.body.limits.products).toEqual({ used: 0, max: 3 });
    expect(res.body.canManageBilling).toBe(true);
  });

  it('creates a checkout session for the owner', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent.post('/api/billing/checkout').send({ plan: 'pro' });

    expect(res.status).toBe(200);
    expect(res.body.url).toBe('https://checkout.stripe.test/callback');
    expect(mocks.createCheckoutUrl).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: expect.any(String), plan: 'pro', interval: 'monthly' }),
    );
  });

  it('rejects enterprise self-serve checkout', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent.post('/api/billing/checkout').send({ plan: 'enterprise' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('enterprise_sales');
  });

  it('opens the customer portal for the owner', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent.post('/api/billing/portal');

    expect(res.status).toBe(200);
    expect(res.body.url).toBe('https://portal.stripe.test/callback');
  });

  it('requires authentication for billing status', async () => {
    const res = await request(app).get('/api/billing/status');

    expect(res.status).toBe(401);
  });

  it('enforces the free product limit on create', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    for (const sku of ['FREE-1', 'FREE-2', 'FREE-3']) {
      const created = await agent
        .post('/api/products')
        .send({ sku, name: sku, costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 0 });
      expect(created.status).toBe(201);
    }

    const res = await agent
      .post('/api/products')
      .send({ sku: 'FREE-4', name: 'One too many', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 0 });

    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('plan_limit_exceeded');
  });

  it('enforces the free product limit on CSV import and writes nothing', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    for (const sku of ['IMP-1', 'IMP-2']) {
      await agent.post('/api/products').send({ sku, name: sku, costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 0 });
    }

    const csv = [
      'sku,name,costPrice,sellingPrice,reorderPoint,supplierName,leadTimeDays,active',
      'IMP-3,Imported 3,1.00,2.00,0,,7,true',
      'IMP-4,Imported 4,1.00,2.00,0,,7,true',
    ].join('\n');

    const res = await agent.post('/api/products/import').set('Content-Type', 'text/csv').send(csv);

    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('plan_limit_exceeded');

    const list = await agent.get('/api/products?limit=100');
    expect(list.body.items).toHaveLength(2);
  });
});