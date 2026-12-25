import request from 'supertest';
import type { Express } from 'express';
import { pool } from '../src/db/pool.js';

export async function truncateAll() {
  await pool.query(
    'truncate table sales_order_items, sales_orders, stock_movements, products, suppliers, users, sessions, organizations restart identity cascade',
  );
}

export async function registerOrg(
  app: Express,
  organizationName: string,
  email: string,
  password = 'correct-horse-battery',
) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .set('Origin', 'http://localhost:5173')
    .send({ organizationName, name: 'Test User', email, password });
  if (res.status !== 201) {
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return agent;
}

export async function createProductWithStock(
  agent: ReturnType<typeof request.agent>,
  sku: string,
  stock: number,
  reorderPoint = 0,
) {
  const created = await agent
    .post('/api/products')
    .set('Origin', 'http://localhost:5173')
    .send({
      sku,
      name: `Product ${sku}`,
      costPrice: '10.00',
      sellingPrice: '19.99',
      reorderPoint,
    });

  if (created.status !== 201) {
    throw new Error(`create product failed: ${created.status} ${JSON.stringify(created.body)}`);
  }

  if (stock > 0) {
    const movement = await agent
      .post(`/api/products/${created.body.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: stock });
    if (movement.status !== 201) {
      throw new Error(`stock in failed: ${movement.status} ${JSON.stringify(movement.body)}`);
    }
  }

  return created.body as {
    id: string;
    sku: string;
    currentStock: number;
    sellingPrice: string;
    costPrice: string;
    reorderPoint: number;
  };
}
