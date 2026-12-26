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
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1),
  AI_ENABLED: z.string().default('false').transform((v) => v === 'true'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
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
  jwtSecret: parsed.JWT_SECRET,
  jwtExpiresIn: parsed.JWT_EXPIRES_IN,
  stripeWebhookSecret: parsed.STRIPE_WEBHOOK_SECRET,
  razorpayWebhookSecret: parsed.RAZORPAY_WEBHOOK_SECRET,
  nodeEnv: parsed.NODE_ENV,
  appOrigin: parsed.APP_ORIGIN,
};
