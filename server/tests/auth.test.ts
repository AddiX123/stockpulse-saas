import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('auth', () => {
  beforeEach(async () => {
    const { pool } = await import('../src/db/pool.js');
    await pool.query(
      'truncate table sales_order_items, sales_orders, stock_movements, products, suppliers, users, sessions, organizations restart identity cascade',
    );
  });

  it('registers an owner, sets an httpOnly cookie, and returns the org', async () => {
    const agent = request.agent(app);

    const res = await agent
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({
        organizationName: 'Acme Retail',
        name: 'Ada Owner',
        email: 'ada@acme.test',
        password: 'correct-horse-battery',
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ada@acme.test', role: 'owner' });
    expect(res.body.organization).toMatchObject({ name: 'Acme Retail' });
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rejects duplicate emails with 409 email_exists', async () => {
    const body = {
      organizationName: 'Acme Retail',
      name: 'Ada Owner',
      email: 'dup@acme.test',
      password: 'correct-horse-battery',
    };

    await request(app).post('/api/auth/register').set('Origin', 'http://localhost:5173').send(body);
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({ ...body, organizationName: 'Other Org' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('email_exists');
  });

  it('logs in, returns /me, and logs out', async () => {
    const agent = request.agent(app);

    await agent
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({
        organizationName: 'Acme Retail',
        name: 'Ada Owner',
        email: 'ada@acme.test',
        password: 'correct-horse-battery',
      });

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ada@acme.test');

    await agent.post('/api/auth/logout');
    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
  });
});
