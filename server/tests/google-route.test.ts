import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// Stub the outbound Google token check so the route, session cookie, and
// account creation can be exercised without Google credentials.
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    async verifyIdToken() {
      return {
        getPayload: () => ({
          sub: 'sub-123',
          email: 'integration@example.com',
          email_verified: true,
          name: 'Integration User',
          iss: 'accounts.google.com',
        }),
      };
    }
  },
}));

import { app } from '../src/app.js';
import { truncateAll } from './helpers.js';

beforeEach(async () => {
  await truncateAll();
});

describe('POST /api/auth/google', () => {
  it('creates a workspace and sets a session cookie', async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({ credential: 'fake-id-token' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('owner');
    expect(res.body.user.email).toBe('integration@example.com');
    expect(res.body.organization.name).toBe('Integration Workspace');
    expect(res.body.created).toBe(true);
    expect(res.headers['set-cookie']).toBeDefined();

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('integration@example.com');
  });

  it('reuses the account and workspace on a second Google sign-in', async () => {
    const agent = request.agent(app);
    const first = await agent
      .post('/api/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({ credential: 'fake-id-token' });
    const second = await agent
      .post('/api/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({ credential: 'fake-id-token' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.created).toBe(false);
    expect(second.body.user.id).toBe(first.body.user.id);
    expect(second.body.user.org_id ?? second.body.user.orgId).toBe(first.body.user.orgId);
    expect(second.body.organization.id).toBe(first.body.organization.id);
  });
});