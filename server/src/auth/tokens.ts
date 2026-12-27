import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { config } from '../config.js';
import type { AuthUser } from './middleware.js';

const cookieOptions = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSameSite,
  path: '/',
  maxAge: config.sessionTtlDays * 24 * 60 * 60 * 1000,
};

export function signAccessToken(user: AuthUser): string {
  const secret = config.jwtSecret as string;
  return jwt.sign(
    { sub: user.id, org_id: user.org_id, role: user.role },
    secret,
    {
      expiresIn: config.jwtExpiresIn,
      issuer: 'stockpulse',
    } as jwt.SignOptions,
  );
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(config.cookieName, token, cookieOptions);
}

export function publicUser(row: AuthUser) {
  return { id: row.id, email: row.email, name: row.name, role: row.role, orgId: row.org_id };
}

export function publicOrganization(row: {
  id?: string;
  org_id?: string;
  name?: string;
  organization_name?: string;
  plan_tier: string;
  subscription_status: string;
}) {
  return {
    id: row.id ?? row.org_id,
    name: row.name ?? row.organization_name,
    planTier: row.plan_tier,
    subscriptionStatus: row.subscription_status,
  };
}