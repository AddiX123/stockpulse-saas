import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { hashPassword } from '../src/auth/password.js';
import { pool } from '../src/db/pool.js';
import { registerOrg, truncateAll } from './helpers.js';

async function addStaffAgent(ownerAgent: ReturnType<typeof request.agent>, email: string) {
  const me = await ownerAgent.get('/api/auth/me');
  const orgId = me.body.organization.id;
  const hash = await hashPassword('correct-horse-battery');
  await pool.query(
    `insert into users (org_id, email, name, role, password_hash)
     values ($1, $2, 'Staff User', 'staff', $3)`,
    [orgId, email, hash],
  );

  const staff = request.agent(app);
  const login = await staff
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:5173')
    .send({ email, password: 'correct-horse-battery' });
  expect(login.status).toBe(200);
  return staff;
}

describe('role-based access', () => {
  beforeEach(truncateAll);

  it('allows staff reads but denies product and supplier writes', async () => {
    const owner = await registerOrg(app, 'Acme', 'owner@acme.test');
    const staff = await addStaffAgent(owner, 'staff@acme.test');

    const product = await owner
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({ sku: 'RBAC-01', name: 'RBAC Product', costPrice: '1.00', sellingPrice: '3.00', reorderPoint: 1 });
    expect(product.status).toBe(201);

    const staffList = await staff.get('/api/products');
    expect(staffList.status).toBe(200);
    expect(staffList.body.items).toHaveLength(1);

    const staffSupplier = await staff.post('/api/suppliers').set('Origin', 'http://localhost:5173')
      .send({ name: 'Staff Supplier' });
    expect(staffSupplier.status).toBe(403);
    expect(staffSupplier.body.error.code).toBe('owner_role_required');

    const staffCreate = await staff.post('/api/products').set('Origin', 'http://localhost:5173')
      .send({ sku: 'RBAC-02', name: 'Nope', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 });
    expect(staffCreate.status).toBe(403);

    const staffPatch = await staff.patch(`/api/products/${product.body.id}`).set('Origin', 'http://localhost:5173')
      .send({ name: 'Nope' });
    expect(staffPatch.status).toBe(403);

    const staffMove = await staff.post(`/api/products/${product.body.id}/stock-movements`)
      .set('Origin', 'http://localhost:5173')
      .send({ type: 'IN', quantity: 1 });
    expect(staffMove.status).toBe(403);
  });

  it('lets owners mutate and staff read after a product is created', async () => {
    const owner = await registerOrg(app, 'Acme', 'owner@acme.test');
    const staff = await addStaffAgent(owner, 'staff2@acme.test');

    const created = await owner.post('/api/products').set('Origin', 'http://localhost:5173')
      .send({ sku: 'RBAC-03', name: 'Owner Product', costPrice: '1.00', sellingPrice: '2.00', reorderPoint: 1 });
    expect(created.status).toBe(201);

    const patched = await owner.patch(`/api/products/${created.body.id}`).set('Origin', 'http://localhost:5173')
      .send({ sellingPrice: '4.00' });
    expect(patched.status).toBe(200);
    expect(patched.body.sellingPrice).toBe('4.00');

    const staffList = await staff.get('/api/products');
    expect(staffList.status).toBe(200);
    expect(staffList.body.items[0].sellingPrice).toBe('4.00');
  });
});
