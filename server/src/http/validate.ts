import { z } from 'zod';
import { HttpError } from './errors.js';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, 'validation_failed', 'Invalid request body', parsed.error.flatten());
  }
  return parsed.data;
}
