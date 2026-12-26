import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { findOrCreateGoogleUser } from '../src/auth/google.js';
import { truncateAll } from './helpers.js';

beforeEach(async () => {
  await truncateAll();
});

describe('Google sign-in', () => {
  it('creates a new owner workspace for a new Google account', async () => {
    const { account, created } = await findOrCreateGoogleUser('ada@example.com', 'Ada Lovelace');

    expect(created).toBe(true);
    expect(account.user.role).toBe('owner');
    expect(account.user.email).toBe('ada@example.com');
    expect(account.organization.name).toBe('Ada Workspace');
  });

  it('reuses the same account and workspace on repeat sign-in', async () => {
    const first = await findOrCreateGoogleUser('same@example.com', 'Same User');
    const second = await findOrCreateGoogleUser('same@example.com', 'Same User');

    expect(second.created).toBe(false);
    expect(second.account.user.id).toBe(first.account.user.id);
    expect(second.account.user.org_id).toBe(first.account.user.org_id);
    expect(second.account.organization.id).toBe(first.account.organization.id);
  });

  it('names the workspace after the email domain for work email', async () => {
    const { account } = await findOrCreateGoogleUser('priya@bluecart.test', 'Priya Raman');
    expect(account.organization.name).toBe('Bluecart Workspace');
  });

  it('does not allow password login for a Google-only account', async () => {
    await findOrCreateGoogleUser('googleonly@example.com', 'Google Only');

    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ email: 'googleonly@example.com', password: 'password123' });

    expect(res.status).toBe(401);
  });

  it('rejects a missing credential', async () => {
    const res = await request(app)
      .post('/api/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({});

    expect(res.status).toBe(400);
  });

  it('exposes the Google client ID through public config', async () => {
    const res = await request(app).get('/api/config');

    expect(res.status).toBe(200);
    expect(res.body.googleClientId).toBe(process.env.GOOGLE_CLIENT_ID || null);
  });

  it('rejects an invalid Google ID token with 401', async () => {
    const res = await request(app)
      .post('/api/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({ credential: 'not-a-jwt' });

    expect(res.status).toBe(401);
  });
});