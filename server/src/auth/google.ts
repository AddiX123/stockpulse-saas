import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config.js';
import { query, transaction } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { hashPassword } from './password.js';
import type { AuthUser } from './middleware.js';

const googleClient = new OAuth2Client();

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
};

export type GoogleOrganization = {
  id: string;
  name: string;
  planTier: string;
  subscriptionStatus: string;
};

export type GoogleAccount = {
  user: AuthUser;
  organization: GoogleOrganization;
};

const USER_COLUMNS = `u.id, u.org_id, u.email, u.name, u.role,
  o.name as organization_name, o.plan_tier, o.subscription_status`;

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'icloud.com',
  'proton.me',
  'example.com',
  'example',
  'test',
  'localhost',
]);

/** Build a usable workspace name for a brand-new Google sign-in. */
export function defaultOrganizationName(email: string): string {
  const [localPart, domain] = email.split('@');
  const label =
    domain && !FREE_EMAIL_DOMAINS.has(domain.toLowerCase())
      ? domain.split('.')[0] ?? 'team'
      : (localPart ?? 'team');

  const pretty = label
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  return `${pretty || 'My'} Workspace`;
}

export async function verifyGoogleIdToken(credential: string): Promise<GoogleProfile> {
  if (!config.googleClientId) {
    throw new HttpError(503, 'google_auth_not_configured', 'Google sign-in is not configured.');
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: config.googleClientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'invalid_google_token', 'Invalid Google sign-in token.');
  }

  if (!payload?.email || payload.email_verified !== true) {
    throw new HttpError(401, 'google_email_unverified', 'Google account email is not verified.');
  }
  if (payload.iss !== 'accounts.google.com' && payload.iss !== 'https://accounts.google.com') {
    throw new HttpError(401, 'invalid_google_token', 'Invalid Google sign-in token.');
  }
  if (!payload.sub) {
    throw new HttpError(401, 'invalid_google_token', 'Google account is missing a subject.');
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name?.trim() || payload.email,
  };
}

function accountFromRow(row: AuthUser): GoogleAccount {
  return {
    user: row,
    organization: {
      id: row.org_id,
      name: row.organization_name,
      planTier: row.plan_tier,
      subscriptionStatus: row.subscription_status,
    },
  };
}

async function loadAccount(userId: string): Promise<GoogleAccount> {
  const result = await query<AuthUser>(
    `select ${USER_COLUMNS}
     from users u
     join organizations o on o.id = u.org_id
     where u.id = $1`,
    [userId],
  );
  return accountFromRow(result.rows[0]);
}

export async function findOrCreateGoogleUser(
  email: string,
  name: string,
): Promise<{ account: GoogleAccount; created: boolean }> {
  const existing = await query<AuthUser>(
    `select ${USER_COLUMNS}
     from users u
     join organizations o on o.id = u.org_id
     where lower(u.email) = $1`,
    [email],
  );

  if (existing.rowCount === 1) {
    return { account: accountFromRow(existing.rows[0]), created: false };
  }

  // Google-only accounts get an unguessable password hash so the password
  // login path can never be used, while keeping the column NOT NULL.
  const passwordHash = await hashPassword(randomBytes(32).toString('base64url'));
  const organizationName = defaultOrganizationName(email);

  try {
    const userId = await transaction(async (client) => {
      const org = await client.query(
        `insert into organizations (name) values ($1) returning id`,
        [organizationName],
      );
      const user = await client.query<{ id: string }>(
        `insert into users (org_id, email, name, role, password_hash)
         values ($1, $2, $3, 'owner', $4)
         returning id`,
        [org.rows[0].id, email, name, passwordHash],
      );
      return user.rows[0].id;
    });

    return { account: await loadAccount(userId), created: true };
  } catch (err) {
    // Lost a race with a concurrent sign-up for the same Google account.
    if ((err as { code?: string }).code === '23505') {
      const retry = await query<AuthUser>(
        `select ${USER_COLUMNS}
         from users u
         join organizations o on o.id = u.org_id
         where lower(u.email) = $1`,
        [email],
      );
      if (retry.rowCount === 1) {
        return { account: accountFromRow(retry.rows[0]), created: false };
      }
    }
    throw err;
  }
}