import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

const ORIGIN = 'https://addix123.github.io';

describe('cross-origin browser access', () => {
  it('allows a configured origin with credentialed CORS headers', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', ORIGIN)
      .send({
        organizationName: 'CORS Org',
        name: 'CORS User',
        email: 'cors@example.com',
        password: 'correct-horse-battery',
      });

    expect(res.status).toBe(201);
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
  });

  it('rejects an unlisted origin on state-changing requests', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://evil.example')
      .send({
        organizationName: 'Evil Org',
        name: 'Evil User',
        email: 'evil@example.com',
        password: 'correct-horse-battery',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('bad_origin');
  });

  it('answers CORS preflight for a listed origin', async () => {
    const res = await request(app)
      .options('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});