import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query, transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { parseBody } from '../http/validate.js';
import { hashPassword, verifyPassword } from './password.js';
import { requireAuth, type AuthUser } from './middleware.js';
import { signAccessToken, setSessionCookie, publicUser, publicOrganization } from './tokens.js';
import { findOrCreateGoogleUser, verifyGoogleIdToken } from './google.js';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(10).max(200);

const registerSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(1).max(80),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

const googleSchema = z.object({
  credential: z.string().min(1).max(4096),
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const input = parseBody(registerSchema, req.body);

    const result = await transaction(async (client) => {
      const org = await client.query(
        `insert into organizations (name) values ($1)
         returning id, name, plan_tier, subscription_status`,
        [input.organizationName],
      );

      const passwordHash = await hashPassword(input.password);
      const user = await client.query(
        `insert into users (org_id, email, name, role, password_hash)
         values ($1, $2, $3, 'owner', $4)
         returning id, org_id, email, name, role`,
        [org.rows[0].id, input.email, input.name, passwordHash],
      );

      return {
        user: user.rows[0] as AuthUser,
        organization: org.rows[0] as AuthUser,
      };
    });

    const token = signAccessToken(result.user);
    setSessionCookie(res, token);
    res.status(201).json({
      user: publicUser(result.user),
      organization: publicOrganization(result.organization),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = parseBody(loginSchema, req.body);

    const found = await query<AuthUser & { password_hash: string }>(
      `select u.id, u.org_id, u.email, u.name, u.role,
              o.name as organization_name, o.plan_tier, o.subscription_status, u.password_hash
       from users u
       join organizations o on o.id = u.org_id
       where u.email = $1`,
      [input.email],
    );

    const user = found.rows[0] as AuthUser & { password_hash: string };
    const valid = user ? await verifyPassword(user.password_hash, input.password) : false;
    if (!user || !valid) {
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password');
    }

    const token = signAccessToken(user);
    setSessionCookie(res, token);

    res.json({
      user: publicUser(user),
      organization: {
        id: user.org_id,
        name: user.organization_name,
        planTier: user.plan_tier,
        subscriptionStatus: user.subscription_status,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/google', async (req, res, next) => {
  try {
    const input = parseBody(googleSchema, req.body);
    const profile = await verifyGoogleIdToken(input.credential);
    const { account, created } = await findOrCreateGoogleUser(profile.email, profile.name);

    const token = signAccessToken(account.user);
    setSessionCookie(res, token);

    res.json({
      user: publicUser(account.user),
      organization: account.organization,
      created,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
  });
  res.status(204).send();
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = req.user as AuthUser;
    res.json({
      user: publicUser(user),
      organization: {
        id: user.org_id,
        name: user.organization_name,
        planTier: user.plan_tier,
        subscriptionStatus: user.subscription_status,
      },
    });
  } catch (err) {
    next(err);
  }
});
