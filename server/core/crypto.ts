import crypto from 'node:crypto';

export type UserRole = 'customer' | 'courier' | 'admin' | 'super_admin';

export interface AccessTokenPayload {
  v: 1;
  sub: string; // user id
  phone: string;
  role: UserRole;
  sid: string; // session id (for server-side revocation checks)
  iat: number;
  exp: number;
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function generateOtpCode(digits = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  if (!plain || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const actual = crypto.scryptSync(plain, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function generateReferralCode(phone: string): string {
  const suffix = phone.replace(/\D/g, '').slice(-4) || '0000';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ZBL-${suffix}-${rand}`;
}

function base64UrlEncodeJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function base64UrlDecodeJson<T>(segment: string): T | null {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function hmacSha256Base64Url(input: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(input, 'utf8').digest('base64url');
}

export function signAccessToken(
  payload: Omit<AccessTokenPayload, 'v' | 'iat' | 'exp'>,
  secret: string,
  ttlSeconds: number
): { token: string; exp: number } {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: AccessTokenPayload = {
    v: 1,
    ...payload,
    iat: nowSec,
    exp: nowSec + Math.max(60, ttlSeconds),
  };
  const headerB64 = base64UrlEncodeJson({ alg: 'HS256', typ: 'JWT' });
  const payloadB64 = base64UrlEncodeJson(fullPayload);
  const sigB64 = hmacSha256Base64Url(`${headerB64}.${payloadB64}`, secret);
  return { token: `${headerB64}.${payloadB64}.${sigB64}`, exp: fullPayload.exp };
}

export function verifyAccessToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000)
): AccessTokenPayload | null {
  if (!token || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const header = base64UrlDecodeJson<{ alg?: string; typ?: string }>(headerB64);
  if (!header || header.alg !== 'HS256') return null;

  const expectedSig = hmacSha256Base64Url(`${headerB64}.${payloadB64}`, secret);
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const payload = base64UrlDecodeJson<AccessTokenPayload>(payloadB64);
  if (!payload || payload.v !== 1 || !payload.sub || !payload.sid || !payload.exp) {
    return null;
  }
  if (payload.exp <= nowSec) return null;
  return payload;
}
