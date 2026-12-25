import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../http/errors.js';

export type AuthUser = {
  id: string;
  org_id: string;
  email: string;
  name: string;
  role: 'owner' | 'staff';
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

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { issuer: 'stockpulse' }) as JwtPayload;
    } catch {
      throw new HttpError(401, 'invalid_token', 'Invalid or expired token');
    }

    const userId = payload.sub;
    const orgId = payload.org_id;
    if (typeof userId !== 'string' || typeof orgId !== 'string') {
      throw new HttpError(401, 'invalid_token', 'Invalid token claims');
    }

    const result = await query<AuthUser>(
      `select u.id, u.org_id, u.email, u.name, u.role,
              o.name as organization_name, o.plan_tier, o.subscription_status
       from users u
       join organizations o on o.id = u.org_id
       where u.id = $1 and u.org_id = $2`,
      [userId, orgId],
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

export const requireOwner = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role === 'owner') {
    next();
    return;
  }
  res.status(403).json({
    error: { code: 'owner_role_required', message: 'Owner role required for this action' },
  });
};
