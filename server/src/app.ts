import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { authRouter } from './auth/routes.js';
import { productsRouter } from './products/routes.js';
import { HttpError } from './http/errors.js';

export const app = express();

app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.get('origin');
  if (origin && origin !== config.appOrigin) {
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
  app.use('/api/auth', limiter(10));
  app.use('/api', limiter(config.rateLimitMax));
}

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);

app.get('/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable' });
  }
});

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
