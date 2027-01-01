import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  getAuthSigningSecret,
  getBackendMode,
  isPostgresConfigured,
} from '../core/config.ts';
import type { AccessTokenPayload } from '../core/crypto.ts';
import { pingPostgres, query } from '../db/client.ts';
import {
  authenticateAccessToken,
  issueOtpForPhone,
  loadCustomerPublicById,
  refreshUserSession,
  revokeSession,
  updateBasicProfile,
  verifyOtpAndCreateSession,
} from '../modules/auth.ts';
import { getExtendedProfile, saveExtendedProfile } from '../modules/profile.ts';
import { SEED_REMOTE_CONFIG } from '../../src/data/seedCatalog.ts';
import { APP_VERSION, sanitizeSafeUpdateUrl, type AppUpdateConfig } from '../../src/lib/storeLogic.ts';

declare global {
  namespace Express {
    interface Request {
      pgAuth?: AccessTokenPayload;
    }
  }
}

const otpSendSchema = z.object({
  phone: z.string().min(8).max(24),
});

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(24),
  code: z.string().min(4).max(12),
  name: z.string().max(80).optional(),
  deviceLabel: z.string().max(120).optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});

const basicProfileSchema = z.object({
  name: z.string().max(80).optional(),
  email: z.string().max(160).optional(),
  avatar: z.string().max(500_000).optional(),
});

const extendedProfileSchema = z.object({
  name: z.string().max(80).optional(),
  email: z.string().max(160).optional(),
  gender: z.enum(['', 'male', 'female', 'unspecified']).optional(),
  householdSize: z.enum(['', '1', '2', '3_4', '5_plus']).optional(),
  interests: z.array(z.string().max(48)).max(20).optional(),
  birthday: z
    .object({
      year: z.number().int().min(1300).max(1405),
      month: z.number().int().min(1).max(12),
      day: z.number().int().min(1).max(31),
    })
    .nullable()
    .optional(),
});

function readBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '').trim();
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  const alt = String(req.headers['x-zabilo-token'] || '').trim();
  return alt;
}

function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
  return forwarded || req.socket.remoteAddress || '';
}

async function requirePgAuth(
  req: Request,
  res: Response,
  next: () => void
): Promise<void> {
  const token = readBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
    return;
  }
  try {
    const auth = await authenticateAccessToken(token);
    if (!auth) {
      res.status(401).json({ ok: false, message: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
      return;
    }
    req.pgAuth = auth;
    next();
  } catch {
    res.status(503).json({ ok: false, message: 'خطای موقت در بررسی حساب کاربری.' });
  }
}

async function loadRemoteConfigFromDb() {
  try {
    const res = await query<{ value: Record<string, unknown> }>(
      "SELECT value FROM store_config WHERE key = 'remote_config' LIMIT 1"
    );
    if (res.rowCount && res.rowCount > 0 && res.rows[0].value) {
      return {
        ...SEED_REMOTE_CONFIG,
        ...res.rows[0].value,
      };
    }
  } catch {
    // Fall back to baseline defaults if config row or DB is not ready yet
  }
  return SEED_REMOTE_CONFIG;
}

export function createPhase1PostgresRouter(): Router {
  const router = Router();

  router.get('/api/health', async (_req, res) => {
    const db = await pingPostgres();
    const { configured: signingConfigured } = getAuthSigningSecret();
    res.status(db.ok ? 200 : 503).json({
      ok: db.ok,
      backendMode: getBackendMode(),
      postgresConfigured: isPostgresConfigured(),
      database: db.ok
        ? { connected: true, latencyMs: db.latencyMs, version: db.version }
        : { connected: false, error: db.error },
      authSigningConfigured: signingConfigured,
      smsConfigured: Boolean(process.env.FARAZ_API_KEY && process.env.FARAZ_PATTERN_CODE),
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/api/store/remote-config', async (_req, res) => {
    const cfg = await loadRemoteConfigFromDb();
    res.json(cfg);
  });

  router.get('/api/app/version', async (_req, res) => {
    const cfg = (await loadRemoteConfigFromDb()) as { appUpdate?: Partial<AppUpdateConfig> };
    const base = SEED_REMOTE_CONFIG.appUpdate as AppUpdateConfig;
    const raw = cfg.appUpdate || {};
    const appUpdate: AppUpdateConfig = {
      ...base,
      ...raw,
      latestVersion: String(raw.latestVersion || base.latestVersion || APP_VERSION),
      minSupportedVersion: String(raw.minSupportedVersion || base.minSupportedVersion || '1.0.0'),
      apkUrl: sanitizeSafeUpdateUrl(raw.apkUrl || base.apkUrl || ''),
      storeUrl: sanitizeSafeUpdateUrl(raw.storeUrl || base.storeUrl || ''),
    };
    res.json({
      ok: true,
      currentVersion: APP_VERSION,
      appUpdate,
    });
  });

  router.post('/api/auth/otp/send', async (req, res) => {
    const parsed = otpSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'شماره موبایل معتبر نیست.' });
      return;
    }
    try {
      const result = await issueOtpForPhone(parsed.data.phone, getClientIp(req));
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در اتصال به سرویس پیامک یا پایگاه داده.' });
    }
  });

  router.post('/api/auth/otp/verify', async (req, res) => {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'شماره موبایل یا کد تایید معتبر نیست.' });
      return;
    }
    try {
      const result = await verifyOtpAndCreateSession({
        rawPhone: parsed.data.phone,
        rawCode: parsed.data.code,
        name: parsed.data.name,
        deviceLabel: parsed.data.deviceLabel,
        userAgent: String(req.headers['user-agent'] || ''),
        requestIp: getClientIp(req),
      });
      if (!result.ok || !result.session) {
        res.status(result.status).json({ ok: false, message: result.message });
        return;
      }
      res.json({
        ok: true,
        isNewUser: result.isNewUser,
        customer: result.customer,
        accessToken: result.session.accessToken,
        accessTokenExp: result.session.accessTokenExp,
        refreshToken: result.session.refreshToken,
        refreshTokenExp: result.session.refreshTokenExp,
      });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در بررسی کد تایید.' });
    }
  });

  router.post('/api/auth/refresh', async (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'توکن تمدید نشست ارسال نشده است.' });
      return;
    }
    try {
      const result = await refreshUserSession(parsed.data.refreshToken, getClientIp(req));
      if (!result.ok || !result.session) {
        res.status(result.status).json({ ok: false, message: result.message });
        return;
      }
      res.json({
        ok: true,
        customer: result.customer,
        accessToken: result.session.accessToken,
        accessTokenExp: result.session.accessTokenExp,
        refreshToken: result.session.refreshToken,
        refreshTokenExp: result.session.refreshTokenExp,
      });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در تمدید نشست کاربری.' });
    }
  });

  router.get('/api/auth/session', async (req, res) => {
    const token = readBearerToken(req);
    if (!token) {
      res.json({ authenticated: false });
      return;
    }
    try {
      const auth = await authenticateAccessToken(token);
      if (!auth) {
        res.json({ authenticated: false });
        return;
      }
      const customer = await loadCustomerPublicById(auth.sub);
      if (!customer) {
        res.json({ authenticated: false });
        return;
      }
      res.json({ authenticated: true, customer });
    } catch {
      res.status(503).json({ authenticated: false, message: 'خطای موقت پایگاه داده.' });
    }
  });

  router.post('/api/auth/logout', requirePgAuth, async (req, res) => {
    try {
      await revokeSession(req.pgAuth!.sid);
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در خروج از حساب.' });
    }
  });

  router.get('/api/auth/profile', requirePgAuth, async (req, res) => {
    try {
      const customer = await loadCustomerPublicById(req.pgAuth!.sub);
      if (!customer) {
        res.status(404).json({ ok: false, message: 'کاربر یافت نشد.' });
        return;
      }
      res.json({ ok: true, customer });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در خواندن اطلاعات پروفایل.' });
    }
  });

  router.post('/api/auth/profile', requirePgAuth, async (req, res) => {
    const parsed = basicProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'اطلاعات پروفایل معتبر نیست.' });
      return;
    }
    try {
      const result = await updateBasicProfile(req.pgAuth!.sub, parsed.data);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, message: result.message });
        return;
      }
      res.json({ ok: true, customer: result.customer });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ذخیره اطلاعات پروفایل.' });
    }
  });

  router.get('/api/store/profile/extended', requirePgAuth, async (req, res) => {
    try {
      const data = await getExtendedProfile(req.pgAuth!.sub);
      if (!data) {
        res.status(404).json({ ok: false, message: 'کاربر یافت نشد.' });
        return;
      }
      res.json(data);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت اطلاعات تکمیلی پروفایل.' });
    }
  });

  router.post('/api/store/profile/extended', requirePgAuth, async (req, res) => {
    const parsed = extendedProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'مقادیر ارسالی پروفایل تکمیلی معتبر نیست.' });
      return;
    }
    try {
      const result = await saveExtendedProfile(req.pgAuth!.sub, parsed.data);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, message: result.message });
        return;
      }
      res.json(result.data);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ذخیره اطلاعات تکمیلی پروفایل.' });
    }
  });

  return router;
}
