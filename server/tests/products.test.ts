import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { registerOrg, truncateAll } from './helpers.js';

describe('products', () => {
  beforeEach(truncateAll);

  it('creates a product and returns stock/reorder fields', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({
        sku: 'widget-01',
        name: 'Blue Widget',
        costPrice: '10.00',
        sellingPrice: '19.99',
        reorderPoint: 5,
      });

    expect(res.status).toBe(201);
    expect(res.body.sku).toBe('WIDGET-01');
    expect(res.body.currentStock).toBe(0);
    expect(res.body.costPrice).toBe('10.00');
    expect(res.body.active).toBe(true);
  });

  it('rejects a duplicate SKU in the same org with 409 sku_exists', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const body = {
      sku: 'DUP-01',
      name: 'Dup',
      costPrice: '1.00',
      sellingPrice: '2.00',
      reorderPoint: 1,
    };

    await agent.post('/api/products').set('Origin', 'http://localhost:5173').send(body);
    const res = await agent.post('/api/products').set('Origin', 'http://localhost:5173').send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('sku_exists');
  });

  it('returns product detail with an empty movement list', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const created = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({ sku: 'DETAIL-01', name: 'Detail', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 });

    const res = await agent.get(`/api/products/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.product.sku).toBe('DETAIL-01');
    expect(res.body.movements).toEqual([]);
  });

  it('patches price/reorder and preserves stock, and deactivates without deleting', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const created = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({ sku: 'PATCH-01', name: 'Patch', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 });

    const inRes = await agent
      .post(`/api/products/${created.body.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: 7 });
    expect(inRes.status).toBe(201);

    const patched = await agent
      .patch(`/api/products/${created.body.id}`)
      .set('Origin', 'http://localhost:5173')
      .send({ sellingPrice: '24.99', reorderPoint: 8 });

    expect(patched.status).toBe(200);
    expect(patched.body.sellingPrice).toBe('24.99');
    expect(patched.body.reorderPoint).toBe(8);
    expect(patched.body.currentStock).toBe(7);

    const deactivated = await agent
      .patch(`/api/products/${created.body.id}`)
      .set('Origin', 'http://localhost:5173')
      .send({ active: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.active).toBe(false);

    const defaultList = await agent.get('/api/products');
    expect(defaultList.body.items.some((p: { id: string }) => p.id === created.body.id)).toBe(false);

    const withInactive = await agent.get('/api/products?includeInactive=true');
    expect(withInactive.body.items.some((p: { id: string }) => p.id === created.body.id)).toBe(true);

    const detail = await agent.get(`/api/products/${created.body.id}`);
    expect(detail.status).toBe(200);
  });

  it('returns 404 for cross-tenant reads, patches, and stock movements', async () => {
    const agentA = await registerOrg(app, 'Acme', 'a@acme.test');
    const agentB = await registerOrg(app, 'Other', 'b@other.test');

    const created = await agentA
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({ sku: 'SECRET-01', name: 'Secret', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 });

    const got = await agentB.get(`/api/products/${created.body.id}`);
    expect(got.status).toBe(404);
    expect(got.body.error.code).toBe('product_not_found');

    const patched = await agentB
      .patch(`/api/products/${created.body.id}`)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'hacked' });
    expect(patched.status).toBe(404);

    const moved = await agentB
      .post(`/api/products/${created.body.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: 1 });
    expect(moved.status).toBe(404);

    const list = await agentB.get('/api/products');
    expect(list.body.items.some((p: { id: string }) => p.id === created.body.id)).toBe(false);
  });
});
