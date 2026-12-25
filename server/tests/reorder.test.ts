import request from 'supertest';
import { beforeEach, describe, expect, test } from 'vitest';
import { app } from '../src/app.js';
import { createProductWithStock, registerOrg, truncateAll } from './helpers.js';

const origin = 'http://localhost:5173';

async function addMovement(
  agent: ReturnType<typeof request.agent>,
  productId: string,
  type: 'IN' | 'OUT' | 'ADJUSTMENT',
  quantity: number,
) {
  const res = await agent
    .post(`/api/products/${productId}/stock-movements`)
    .set('Origin', origin)
    .send({ type, quantity });
  expect(res.status).toBe(201);
}

describe('reorder suggestions', () => {
  beforeEach(truncateAll);

  test('suggests replenishment from recent demand and supplier lead time', async () => {
    const agent = await registerOrg(app, 'Reorder Co', 'reorder@test.com');

    const supplier = await agent
      .post('/api/suppliers')
      .set('Origin', origin)
      .send({ name: 'Fast Supply', contactEmail: 'fast@test.com', leadTimeDays: 10 });
    expect(supplier.status).toBe(201);

    const product = await createProductWithStock(agent, 'REO-1', 200, 20);
    const linked = await agent
      .patch(`/api/products/${product.id}`)
      .set('Origin', origin)
      .send({ supplierId: supplier.body.id });
    expect(linked.status).toBe(200);

    // The API contract uses a positive quantity for OUT; the service applies the sign.
    await addMovement(agent, product.id, 'OUT', 195);

    const res = await agent.get('/api/reorder');
    expect(res.status).toBe(200);
    const item = res.body.items.find((entry: { sku: string }) => entry.sku === 'REO-1');
    expect(item).toBeTruthy();
    expect(item.currentStock).toBe(5);
    expect(item.leadTimeDays).toBe(10);
    expect(item.avgDailyDemand).toBeCloseTo(195 / 30, 2);
    expect(item.targetQuantity).toBeCloseTo(20 + (195 / 30) * 17, 2);
    expect(item.suggestedOrderQuantity).toBe(
      Math.max(0, Math.ceil(20 + (195 / 30) * 17 - 5)),
    );
  });

  test('falls back to the reorder point when there is no recent demand', async () => {
    const agent = await registerOrg(app, 'No Demand Co', 'nodemand@test.com');
    const product = await createProductWithStock(agent, 'REO-2', 5, 20);

    const res = await agent.get('/api/reorder');
    expect(res.status).toBe(200);
    const item = res.body.items.find((entry: { sku: string }) => entry.sku === 'REO-2');
    expect(item).toBeTruthy();
    expect(item.avgDailyDemand).toBe(0);
    expect(item.targetQuantity).toBe(20);
    expect(item.suggestedOrderQuantity).toBe(15);
  });
});
