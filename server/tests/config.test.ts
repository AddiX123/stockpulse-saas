import { afterEach, describe, expect, it, vi } from 'vitest';

const BASE_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/test',
  JWT_SECRET: 'test-secret-at-least-32-characters-long',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  RAZORPAY_WEBHOOK_SECRET: 'whsec_test',
};

async function loadConfig(env: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [key, value] of Object.entries({ ...BASE_ENV, ...env })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const { config } = await import('../src/config.js');
  return config;
}

afterEach(() => {
  delete process.env.TRUST_PROXY;
});

describe('runtime configuration', () => {
  it('disables proxy trust by default so X-Forwarded-For cannot be spoofed', async () => {
    const config = await loadConfig({ TRUST_PROXY: undefined });
    expect(config.trustProxy).toBe(false);
  });

  it('enables single-hop proxy trust when explicitly configured', async () => {
    const config = await loadConfig({ TRUST_PROXY: 'true' });
    expect(config.trustProxy).toBe(true);
  });

  it('makes the Express app trust one hop only when enabled', async () => {
    for (const [key, value] of Object.entries(BASE_ENV)) process.env[key] = value;
    process.env.TRUST_PROXY = 'true';

    vi.resetModules();
    const { app } = await import('../src/app.js');
    expect(app.get('trust proxy')).toBe(1);
  });
});