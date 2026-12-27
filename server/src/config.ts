import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  COOKIE_SECURE: z.string().default('false').transform((v) => v === 'true'),
  COOKIE_NAME: z.string().default('sp_token'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(''),
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_PRICE_PRO_MONTHLY: z.string().default(''),
  STRIPE_PRICE_PRO_ANNUAL: z.string().default(''),
  STRIPE_PRICE_ENTERPRISE_MONTHLY: z.string().default(''),
  STRIPE_PRICE_ENTERPRISE_ANNUAL: z.string().default(''),
  STRIPE_LIFETIME_PRICE_ID: z.string().default(''),
  FREE_PRODUCT_LIMIT: z.coerce.number().int().min(1).default(3),
  AI_ENABLED: z.string().default('false').transform((v) => v === 'true'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  // Behind a reverse proxy (Nginx in the VPS/deploy setups) the app must trust
  // exactly one hop, otherwise every request looks like it comes from the proxy
  // and one shared rate-limit bucket is used for all tenants. Leave false when
  // the app is reachable directly so clients cannot spoof X-Forwarded-For.
  TRUST_PROXY: z.string().default('false').transform((v) => v === 'true'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  COOKIE_SAMESITE: z.enum(['lax', 'none', 'strict']).default('lax'),
}).refine((v) => v.COOKIE_SAMESITE !== 'none' || v.COOKIE_SECURE, {
  message: 'COOKIE_SAMESITE=none requires COOKIE_SECURE=true',
  path: ['COOKIE_SAMESITE'],
});

const parsed = schema.parse(process.env);

export const config = {
  ...parsed,
  port: parsed.PORT,
  databaseUrl: parsed.DATABASE_URL,
  cookieName: parsed.COOKIE_NAME,
  cookieSecure: parsed.COOKIE_SECURE,
  sessionTtlDays: parsed.SESSION_TTL_DAYS,
  aiEnabled: parsed.AI_ENABLED,
  googleClientId: parsed.GOOGLE_CLIENT_ID,
  openAiApiKey: parsed.OPENAI_API_KEY,
  openAiModel: parsed.OPENAI_MODEL,
  rateLimitMax: parsed.RATE_LIMIT_MAX,
  trustProxy: parsed.TRUST_PROXY,
  jwtSecret: parsed.JWT_SECRET,
  jwtExpiresIn: parsed.JWT_EXPIRES_IN,
  stripeWebhookSecret: parsed.STRIPE_WEBHOOK_SECRET,
  razorpayWebhookSecret: parsed.RAZORPAY_WEBHOOK_SECRET,
  stripeSecretKey: parsed.STRIPE_SECRET_KEY,
  stripePriceProMonthly: parsed.STRIPE_PRICE_PRO_MONTHLY,
  stripePriceProAnnual: parsed.STRIPE_PRICE_PRO_ANNUAL,
  stripePriceEnterpriseMonthly: parsed.STRIPE_PRICE_ENTERPRISE_MONTHLY,
  stripePriceEnterpriseAnnual: parsed.STRIPE_PRICE_ENTERPRISE_ANNUAL,
  stripeLifetimePriceId: parsed.STRIPE_LIFETIME_PRICE_ID,
  freeProductLimit: parsed.FREE_PRODUCT_LIMIT,
  nodeEnv: parsed.NODE_ENV,
  appOrigin: parsed.APP_ORIGIN,
  corsOrigins: parsed.CORS_ORIGINS,
  cookieSameSite: parsed.COOKIE_SAMESITE,
};
