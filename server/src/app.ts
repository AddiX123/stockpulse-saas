import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { authRouter } from './auth/routes.js';
import { productsRouter } from './products/routes.js';
import { suppliersRouter } from './suppliers/routes.js';
import { dashboardRouter } from './dashboard/routes.js';
import { reorderRouter } from './reorder/routes.js';
import { webhooksRouter } from './webhooks/routes.js';
import { billingRouter } from './billing/routes.js';
import { HttpError } from './http/errors.js';

export const app = express();

// The deployment edge is a single reverse proxy in front of the API. Trusting
// one hop makes express-rate-limit key on the real client IP instead of the
// proxy's, so tenants do not share a limiter. Direct (non-proxied) deployments
// leave this false to keep X-Forwarded-For unspoofable.
app.set('trust proxy', config.trustProxy ? 1 : false);

app.use(helmet());
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }));
app.use('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '1mb' }));
app.use('/api/products/import', express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const allowedOrigins = new Set([config.appOrigin, ...config.corsOrigins]);

app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  // Webhooks are authenticated by signature, not by browser origin.
  if (req.originalUrl.startsWith('/api/webhooks/')) return next();
  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: { code: 'bad_origin', message: 'Invalid origin' } });
  }
  next();
});

const limiter = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });

if (config.nodeEnv !== 'test') {
  app.use('/api/auth', limiter(100));
  app.use('/api', limiter(config.rateLimitMax));
}

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reorder', reorderRouter);
app.use('/api/billing', billingRouter);
app.use('/api/webhooks', webhooksRouter);

app.get('/api/config', (_req, res) => {
  res.json({ googleClientId: config.googleClientId || null });
});

const healthHandler = async (_req: express.Request, res: express.Response) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable' });
  }
};

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Not found' } });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: 'validation_failed', message: 'Invalid request body', details: err.flatten() },
    });
  }

  const pgCode = (err as { code?: string })?.code;
  if (pgCode === '23505') {
    const constraint = (err as { constraint?: string }).constraint ?? '';
    const code =
      constraint === 'users_email_lower_unique'
        ? 'email_exists'
        : constraint === 'products_org_id_sku_key'
          ? 'sku_exists'
          : constraint === 'suppliers_org_email_unique'
            ? 'supplier_email_exists'
            : 'conflict';
    return res.status(409).json({ error: { code, message: 'Already exists', details: { constraint } } });
  }

  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Internal server error' } });
});
