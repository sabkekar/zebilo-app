import crypto from 'node:crypto';

export type BackendMode = 'wordpress' | 'postgres';

const ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');

export function getBackendMode(): BackendMode {
  const raw = String(process.env.BACKEND_MODE || 'wordpress').trim().toLowerCase();
  return raw === 'postgres' || raw === 'postgresql' ? 'postgres' : 'wordpress';
}

export function isPostgresConfigured(): boolean {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0) {
    return true;
  }
  return Boolean(
    process.env.PGHOST?.trim() &&
      process.env.PGUSER?.trim() &&
      process.env.PGDATABASE?.trim()
  );
}

export function getPostgresConnectionConfig() {
  const sslMode = String(process.env.PGSSL || '').trim().toLowerCase();
  const ssl =
    sslMode === 'true' || sslMode === '1' || sslMode === 'require'
      ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' }
      : false;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    return {
      connectionString: databaseUrl,
      ssl,
      max: Math.max(2, Number.parseInt(process.env.PGPOOL_MAX || '10', 10) || 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    };
  }

  return {
    host: process.env.PGHOST?.trim() || '127.0.0.1',
    port: Number.parseInt(process.env.PGPORT || '5432', 10) || 5432,
    user: process.env.PGUSER?.trim(),
    password: process.env.PGPASSWORD ?? '',
    database: process.env.PGDATABASE?.trim(),
    ssl,
    max: Math.max(2, Number.parseInt(process.env.PGPOOL_MAX || '10', 10) || 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  };
}

export function getAuthSigningSecret(): { secret: string; configured: boolean } {
  const envSecret = (
    process.env.AUTH_JWT_SECRET ||
    process.env.SESSION_SECRET ||
    ''
  ).trim();
  if (envSecret.length >= 16) {
    return { secret: envSecret, configured: true };
  }
  return { secret: ephemeralFallbackSecret, configured: false };
}

export function getFarazSmsConfig() {
  return {
    apiKey: (process.env.FARAZ_API_KEY || '').trim(),
    patternCode: (process.env.FARAZ_PATTERN_CODE || '').trim(),
    originator: (process.env.FARAZ_ORIGINATOR || '3000505').trim(),
    patternVar: (process.env.FARAZ_PATTERN_VAR || 'code').trim(),
  };
}

export function isOtpDevModeEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    String(process.env.OTP_DEV_MODE || '').trim().toLowerCase() === 'true'
  );
}

export function getAllowedCorsOrigins(): Set<string> {
  const defaults = [
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'http://localhost:3000',
    'http://localhost:5173',
  ];
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && /^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
    try {
      defaults.push(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL placeholder
    }
  }
  const extra = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const raw of extra) {
    try {
      if (raw.startsWith('capacitor://')) {
        defaults.push(raw.replace(/\/+$/, ''));
      } else {
        defaults.push(new URL(raw).origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return new Set(defaults);
}

export const AUTH_CONSTANTS = {
  otpLength: 6,
  otpTtlSeconds: 120,
  otpCooldownSeconds: 60,
  otpMaxAttempts: 5,
  accessTokenTtlSeconds: 2 * 60 * 60, // 2 hours
  refreshTokenTtlSeconds: 30 * 24 * 60 * 60, // 30 days for mobile UX
} as const;
