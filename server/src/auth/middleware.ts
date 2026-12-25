import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { hashSessionToken } from './session.js';

export type AuthUser = {
  id: string;
  org_id: string;
  email: string;
  name: string;
  role: 'owner' | 'manager' | 'staff';
  organization_name: string;
  plan_tier: string;
  subscription_status: string;
};

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const token = req.cookies?.[config.cookieName] as string | undefined;
    if (!token) throw new HttpError(401, 'unauthorized', 'Authentication required');

    const result = await query<AuthUser>(
      `select u.id, u.org_id, u.email, u.name, u.role,
              o.name as organization_name, o.plan_tier, o.subscription_status
       from sessions s
       join users u on u.id = s.user_id
       join organizations o on o.id = u.org_id
       where s.token_hash = $1 and s.expires_at > now()`,
      [hashSessionToken(token)],
    );

    if (result.rowCount === 0) {
      throw new HttpError(401, 'unauthorized', 'Authentication required');
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
};

export const requireManager = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role === 'owner' || req.user?.role === 'manager') {
    next();
    return;
  }
  res.status(403).json({ error: { code: 'forbidden', message: 'Manager or owner role required' } });
};
