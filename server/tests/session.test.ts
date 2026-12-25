import { describe, expect, it } from 'vitest';
import { hashSessionToken, newSessionToken } from '../src/auth/session.js';

describe('session tokens', () => {
  it('produces opaque URLs-safe tokens and stable SHA-256 hashes', () => {
    const token = newSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token).toHaveLength(43);
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
    expect(hashSessionToken(token)).not.toBe(token);
  });
});
