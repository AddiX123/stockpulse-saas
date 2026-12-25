import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { createProductWithStock, registerOrg, truncateAll } from './helpers.js';

describe('dashboard and low stock', () => {
  beforeEach(truncateAll);

  it('returns KPIs, a 14-day trend, and low-stock items with suggested quantities', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');
    await createProductWithStock(agent, 'OK-01', 50, 10);
    await createProductWithStock(agent, 'LOW-01', 2, 5);

    const summary = await agent.get('/api/dashboard/summary');
    expect(summary.status).toBe(200);
    expect(summary.body).toMatchObject({
      totalProducts: 2,
      lowStockCount: 1,
      todayMovements: 2,
      inventoryValue: 1039.48,
    });
    expect(summary.body.trend).toHaveLength(14);
    expect(summary.body.trend.at(-1).quantity).toBe(52);

    const low = await agent.get('/api/products/low-stock');
    expect(low.status).toBe(200);
    expect(low.body).toHaveLength(1);
    expect(low.body[0]).toMatchObject({ sku: 'LOW-01', currentStock: 2, reorderPoint: 5 });
    expect(low.body[0].suggestedOrderQuantity).toBe(8);

    const dashboardLow = await agent.get('/api/dashboard/low-stock');
    expect(dashboardLow.status).toBe(200);
    expect(dashboardLow.body).toHaveLength(1);
  });
});
