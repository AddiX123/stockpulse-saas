import { defineConfig } from 'vitest/config';
import { config as dotenvConfig } from 'dotenv';

dotenvConfig({ path: '.env.test' });

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      STRIPE_PRICE_PRO_MONTHLY: 'price_test_pro_monthly',
      STRIPE_PRICE_PRO_ANNUAL: 'price_test_pro_annual',
      STRIPE_PRICE_ENTERPRISE_MONTHLY: 'price_test_ent_monthly',
      STRIPE_PRICE_ENTERPRISE_ANNUAL: 'price_test_ent_annual',
      STRIPE_LIFETIME_PRICE_ID: 'price_test_lifetime',
      CORS_ORIGINS: 'https://addix123.github.io',
      COOKIE_SAMESITE: 'lax',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgres://inventory:inventory@localhost:5432/stockpulse_test',
    },
  },
});
