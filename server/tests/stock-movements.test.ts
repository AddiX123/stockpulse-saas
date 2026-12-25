import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { createProductWithStock, registerOrg, truncateAll } from './helpers.js';

describe('stock movements', () => {
  beforeEach(truncateAll);

  it('applies signed IN/OUT/ADJUSTMENT movements and updates stock', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const product = await createProductWithStock(agent, 'WIDGET-01', 5);

    const inRes = await agent
      .post(`/api/products/${product.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: 5, note: 'restock' });
    expect(inRes.status).toBe(201);
    expect(inRes.body.quantity).toBe(5);
    expect(inRes.body.type).toBe('IN');

    const outRes = await agent
      .post(`/api/products/${product.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'OUT', quantity: 3 });
    expect(outRes.status).toBe(201);
    expect(outRes.body.quantity).toBe(-3);

    const adjRes = await agent
      .post(`/api/products/${product.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'ADJUSTMENT', quantity: -2, note: 'shrink' });
    expect(adjRes.status).toBe(201);
    expect(adjRes.body.quantity).toBe(-2);

    const detail = await agent.get(`/api/products/${product.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.product.currentStock).toBe(5);
    expect(detail.body.movements).toHaveLength(4);
  });

  it('rejects insufficient stock without changing stock or adding a movement', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const product = await createProductWithStock(agent, 'WIDGET-02', 4);

    const before = await agent.get(`/api/products/${product.id}`);
    const movementsBefore = before.body.movements.length;

    const res = await agent
      .post(`/api/products/${product.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'OUT', quantity: 99 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('insufficient_stock');

    const after = await agent.get(`/api/products/${product.id}`);
    expect(after.body.product.currentStock).toBe(4);
    expect(after.body.movements).toHaveLength(movementsBefore);
  });

  it('rejects non-positive IN/OUT quantities with 400', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const product = await createProductWithStock(agent, 'WIDGET-03', 4);

    for (const type of ['IN', 'OUT'] as const) {
      const res = await agent
        .post(`/api/products/${product.id}/stock-movements`)
        .set('Origin', 'http://localhost:5173')
        .send({ type, quantity: 0 });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('validation_failed');
    }
  });

  it('returns 404 for cross-tenant stock movements', async () => {
    const agentA = await registerOrg(app, 'Acme', 'a@acme.test');
    const agentB = await registerOrg(app, 'Other', 'b@other.test');
    const product = await createProductWithStock(agentA, 'WIDGET-04', 4);

    const res = await agentB
      .post(`/api/products/${product.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: 1 });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('product_not_found');
  });

  it('serializes concurrent outflows and keeps stock consistent', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    const product = await createProductWithStock(agent, 'WIDGET-05', 10);

    const agentB = request.agent(app);
    const login = await agentB
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ email: 'owner@acme.test', password: 'correct-horse-battery' });
    expect(login.status).toBe(200);

    const [a, b] = await Promise.all([
      agent
        .post(`/api/products/${product.id}/stock-movements`)
        .set('Origin', 'http://localhost:5173')
        .send({ type: 'OUT', quantity: 6 }),
      agentB
        .post(`/api/products/${product.id}/stock-movements`)
        .set('Origin', 'http://localhost:5173')
        .send({ type: 'OUT', quantity: 6 }),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(a.body.error?.code ?? b.body.error?.code).toBe('insufficient_stock');

    const detail = await agent.get(`/api/products/${product.id}`);
    expect(detail.body.product.currentStock).toBe(4);

    const { rows } = await pool.query(
      `select p.id, p.current_stock, coalesce(sum(m.quantity), 0) as movement_sum
       from products p
       left join stock_movements m on m.product_id = p.id
       group by p.id, p.current_stock
       having p.current_stock <> coalesce(sum(m.quantity), 0)`,
    );
    expect(rows).toEqual([]);
  });
});
