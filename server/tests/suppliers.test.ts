import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { registerOrg, truncateAll } from './helpers.js';

describe('suppliers', () => {
  beforeEach(truncateAll);

  it('creates, lists, gets, and patches a supplier', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const created = await agent
      .post('/api/suppliers')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Metro Packaging', contactEmail: 'hello@metro.test', leadTimeDays: 3 });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Metro Packaging', leadTimeDays: 3, active: true });

    const list = await agent.get('/api/suppliers');
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);

    const patched = await agent
      .patch(`/api/suppliers/${created.body.id}`)
      .set('Origin', 'http://localhost:5173')
      .send({ leadTimeDays: 5, active: false });

    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ leadTimeDays: 5, active: false });
  });

  it('rejects duplicate supplier emails with 409', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const body = { name: 'Supplier A', contactEmail: 'same@supplier.test' };

    await agent.post('/api/suppliers').set('Origin', 'http://localhost:5173').send(body);
    const res = await agent.post('/api/suppliers').set('Origin', 'http://localhost:5173').send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('supplier_email_exists');
  });

  it('blocks deletion while products reference the supplier', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const supplier = await agent
      .post('/api/suppliers')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Used Supplier' });

    const product = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({
        sku: 'SUP-01',
        name: 'Supplied Product',
        costPrice: '2.00',
        sellingPrice: '5.00',
        reorderPoint: 1,
        supplierId: supplier.body.id,
      });
    expect(product.status).toBe(201);

    const res = await agent
      .delete(`/api/suppliers/${supplier.body.id}`)
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('supplier_in_use');
  });

  it('returns 404 for cross-tenant supplier access', async () => {
    const agentA = await registerOrg(app, 'Acme', 'a@acme.test');
    const agentB = await registerOrg(app, 'Other', 'b@other.test');
    const supplier = await agentA
      .post('/api/suppliers')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Acme Supplier' });

    const got = await agentB.get(`/api/suppliers/${supplier.body.id}`);
    expect(got.status).toBe(404);
    expect(got.body.error.code).toBe('supplier_not_found');
  });
});
