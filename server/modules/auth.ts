import {
  AUTH_CONSTANTS,
  getAuthSigningSecret,
} from '../core/config.ts';
import {
  generateId,
  generateOpaqueToken,
  generateOtpCode,
  generateReferralCode,
  hashSecret,
  sha256Hex,
  signAccessToken,
  verifyAccessToken,
  verifySecret,
  type AccessTokenPayload,
  type UserRole,
} from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';
import { sendFarazOtpSms } from './sms.ts';
import { isRealUserEmail, normalizeIranPhone, type DeliveryAddress } from '../../src/lib/storeLogic.ts';

export interface CustomerPublicDto {
  id: string;
  name: string;
  phone: string;
  email: string;
  avatar: string;
  role: UserRole;
  referralCode: string;
  walletBalance: number;
  addresses: DeliveryAddress[];
}

export interface SessionBundle {
  accessToken: string;
  accessTokenExp: number;
  refreshToken: string;
  refreshTokenExp: number;
  sessionId: string;
}

export async function issueOtpForPhone(
  rawPhone: string,
  requestIp = ''
): Promise<{
  ok: boolean;
  status: number;
  retryAfterSeconds?: number;
  message: string;
}> {
  const phone = normalizeIranPhone(rawPhone);
  if (!/^09\d{9}$/.test(phone)) {
    return { ok: false, status: 400, message: 'شماره موبایل معتبر نیست.' };
  }

  // Persistent cooldown check inside PostgreSQL (survives restarts and multi-process)
  const recentRes = await query<{ seconds_ago: number }>(
    `SELECT EXTRACT(EPOCH FROM (NOW() - created_at))::int AS seconds_ago
     FROM otp_challenges
     WHERE phone = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [phone]
  );

  if (recentRes.rowCount && recentRes.rowCount > 0) {
    const wait = AUTH_CONSTANTS.otpCooldownSeconds - Number(recentRes.rows[0].seconds_ago || 0);
    if (wait > 0) {
      return {
        ok: false,
        status: 429,
        retryAfterSeconds: wait,
        message: `لطفاً ${wait} ثانیه دیگر مجدداً درخواست کد بدهید.`,
      };
    }
  }

  const otpCode = generateOtpCode(AUTH_CONSTANTS.otpLength);
  const codeHash = hashSecret(`${phone}:${otpCode}`);
  const challengeId = generateId();
  const expiresAt = new Date(Date.now() + AUTH_CONSTANTS.otpTtlSeconds * 1000);

  await query(
    `INSERT INTO otp_challenges (id, phone, code_hash, max_attempts, expires_at, request_ip)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [challengeId, phone, codeHash, AUTH_CONSTANTS.otpMaxAttempts, expiresAt, requestIp.slice(0, 64)]
  );

  const sms = await sendFarazOtpSms(phone, otpCode);
  if (!sms.ok) {
    // Delete unsent challenge so user isn't penalized by cooldown on SMS provider outage
    await query('DELETE FROM otp_challenges WHERE id = $1', [challengeId]).catch(() => {});
    return {
      ok: false,
      status: sms.configured ? 502 : 503,
      message: sms.message,
    };
  }

  return { ok: true, status: 200, message: sms.message };
}

export async function getCustomerAddresses(userId: string): Promise<DeliveryAddress[]> {
  const res = await query<{
    id: string;
    label: string;
    recipient_name: string;
    phone: string;
    city: string;
    postal_code: string;
    full_address: string;
    lat: number | null;
    lng: number | null;
    is_default: boolean;
  }>(
    `SELECT id, label, recipient_name, phone, city, postal_code, full_address, lat, lng, is_default
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, updated_at DESC`,
    [userId]
  );

  return res.rows.map((row) => ({
    id: row.id,
    label: row.label || 'آدرس',
    addressLine: row.full_address,
    city: row.city || '',
    postalCode: row.postal_code || undefined,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    isDefault: row.is_default,
  }));
}

export async function loadCustomerPublicById(userId: string): Promise<CustomerPublicDto | null> {
  const res = await query<{
    id: string;
    phone: string;
    full_name: string;
    email: string | null;
    avatar_url: string;
    role: UserRole;
    referral_code: string | null;
    wallet_balance: string | null;
  }>(
    `SELECT u.id, u.phone, u.full_name, u.email, u.avatar_url, u.role, u.referral_code,
            COALESCE(w.balance_toman, 0) AS wallet_balance
     FROM users u
     LEFT JOIN wallet_accounts w ON w.user_id = u.id
     WHERE u.id = $1 AND u.is_active = TRUE
     LIMIT 1`,
    [userId]
  );

  if (!res.rowCount || res.rowCount === 0) return null;
  const row = res.rows[0];
  const addresses = await getCustomerAddresses(row.id);

  return {
    id: row.id,
    name: row.full_name || 'کاربر زبیلو',
    phone: row.phone,
    email: row.email || '',
    avatar: row.avatar_url || '',
    role: row.role,
    referralCode: row.referral_code || '',
    walletBalance: Number(row.wallet_balance || 0),
    addresses,
  };
}

export async function verifyOtpAndCreateSession(params: {
  rawPhone: string;
  rawCode: string;
  name?: string;
  deviceLabel?: string;
  userAgent?: string;
  requestIp?: string;
}): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  isNewUser?: boolean;
  customer?: CustomerPublicDto;
  session?: SessionBundle;
}> {
  const phone = normalizeIranPhone(params.rawPhone);
  const code = String(params.rawCode || '').replace(/[۰-۹]/g, (d) =>
    String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  ).replace(/\D/g, '');
  const cleanName = typeof params.name === 'string'
    ? params.name.replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';

  if (!/^09\d{9}$/.test(phone) || code.length !== AUTH_CONSTANTS.otpLength) {
    return { ok: false, status: 400, message: 'شماره موبایل یا کد ۶ رقمی معتبر نیست.' };
  }

  return withTransaction(async (client) => {
    const chRes = await client.query<{
      id: string;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      consumed_at: Date | null;
      expires_at: Date;
    }>(
      `SELECT id, code_hash, attempts, max_attempts, consumed_at, expires_at
       FROM otp_challenges
       WHERE phone = $1
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [phone]
    );

    if (!chRes.rowCount || chRes.rowCount === 0) {
      return { ok: false, status: 401, message: 'ابتدا درخواست ارسال کد تایید بدهید.' };
    }

    const challenge = chRes.rows[0];
    if (challenge.consumed_at) {
      return { ok: false, status: 409, message: 'این کد قبلاً استفاده شده است. کد جدید بگیرید.' };
    }
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      return { ok: false, status: 410, message: 'اعتبار کد تایید به پایان رسیده است.' };
    }
    if (challenge.attempts >= challenge.max_attempts) {
      return { ok: false, status: 429, message: 'تعداد تلاش‌های اشتباه بیش از حد است. کد جدید بگیرید.' };
    }

    const matched = verifySecret(`${phone}:${code}`, challenge.code_hash);
    if (!matched) {
      const nextAttempts = challenge.attempts + 1;
      await client.query(
        'UPDATE otp_challenges SET attempts = $2 WHERE id = $1',
        [challenge.id, nextAttempts]
      );
      const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
      return {
        ok: false,
        status: remaining === 0 ? 429 : 401,
        message:
          remaining === 0
            ? 'به دلیل تلاش‌های ناموفق متعدد، این کد مسدود شد.'
            : `کد تایید نادرست است (${remaining} تلاش باقی‌مانده).`,
      };
    }

    // Atomically mark OTP consumed to prevent replay
    await client.query(
      'UPDATE otp_challenges SET consumed_at = NOW(), attempts = attempts + 1 WHERE id = $1',
      [challenge.id]
    );

    // Upsert user + wallet + loyalty + extended profile + notification prefs
    const userRes = await client.query<{
      id: string;
      full_name: string;
      role: UserRole;
    }>('SELECT id, full_name, role FROM users WHERE phone = $1 LIMIT 1', [phone]);

    let userId: string;
    let role: UserRole = 'customer';
    let isNewUser = false;

    if (!userRes.rowCount || userRes.rowCount === 0) {
      isNewUser = true;
      userId = generateId();
      const referralCode = generateReferralCode(phone);
      await client.query(
        `INSERT INTO users (id, phone, full_name, role, referral_code, last_login_at)
         VALUES ($1, $2, $3, 'customer', $4, NOW())`,
        [userId, phone, cleanName, referralCode]
      );
      await client.query(
        'INSERT INTO wallet_accounts (user_id, balance_toman) VALUES ($1, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      await client.query(
        'INSERT INTO loyalty_accounts (user_id, points_balance, lifetime_points) VALUES ($1, 0, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      await client.query(
        'INSERT INTO user_profiles_extended (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId]
      );
      await client.query(
        'INSERT INTO crm_notification_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId]
      );
      // Mark referral registered if invited
      await client.query(
        `UPDATE referrals
         SET friend_user_id = $2, status = CASE WHEN status = 'invited' THEN 'registered' ELSE status END
         WHERE friend_phone = $1 AND friend_user_id IS NULL`,
        [phone, userId]
      );
    } else {
      userId = userRes.rows[0].id;
      role = userRes.rows[0].role;
      const existingName = (userRes.rows[0].full_name || '').trim();
      isNewUser = existingName === '' || existingName === 'کاربر زبیلو';
      if (cleanName && isNewUser) {
        await client.query(
          'UPDATE users SET full_name = $2, last_login_at = NOW(), updated_at = NOW() WHERE id = $1',
          [userId, cleanName]
        );
      } else {
        await client.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [userId]);
      }
    }

    // Create persistent revocable refresh session + short-lived access JWT
    const sessionId = generateId();
    const refreshToken = generateOpaqueToken(36);
    const refreshTokenHash = sha256Hex(refreshToken);
    const refreshExpiresAt = new Date(Date.now() + AUTH_CONSTANTS.refreshTokenTtlSeconds * 1000);

    await client.query(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_label, user_agent, last_ip, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        sessionId,
        userId,
        refreshTokenHash,
        (params.deviceLabel || '').slice(0, 120),
        (params.userAgent || '').slice(0, 255),
        (params.requestIp || '').slice(0, 64),
        refreshExpiresAt,
      ]
    );

    const { secret } = getAuthSigningSecret();
    const access = signAccessToken(
      { sub: userId, phone, role, sid: sessionId },
      secret,
      AUTH_CONSTANTS.accessTokenTtlSeconds
    );

    const customer = await loadCustomerPublicById(userId);
    return {
      ok: true,
      status: 200,
      isNewUser,
      customer: customer ?? undefined,
      session: {
        accessToken: access.token,
        accessTokenExp: access.exp,
        refreshToken,
        refreshTokenExp: Math.floor(refreshExpiresAt.getTime() / 1000),
        sessionId,
      },
    };
  });
}

export async function authenticateAccessToken(
  token: string
): Promise<AccessTokenPayload | null> {
  const { secret } = getAuthSigningSecret();
  const payload = verifyAccessToken(token, secret);
  if (!payload) return null;

  // Verify session has not been revoked in PostgreSQL
  const res = await query<{ id: string }>(
    `SELECT id FROM user_sessions
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > NOW()
     LIMIT 1`,
    [payload.sid, payload.sub]
  );
  if (!res.rowCount || res.rowCount === 0) return null;
  return payload;
}

export async function refreshUserSession(
  rawRefreshToken: string,
  requestIp = ''
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  session?: SessionBundle;
  customer?: CustomerPublicDto;
}> {
  if (!rawRefreshToken || rawRefreshToken.length < 24) {
    return { ok: false, status: 401, message: 'توکن تمدید نشست معتبر نیست.' };
  }
  const currentHash = sha256Hex(rawRefreshToken.trim());

  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      user_id: string;
      phone: string;
      role: UserRole;
    }>(
      `SELECT s.id, s.user_id, u.phone, u.role
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.refresh_token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND u.is_active = TRUE
       LIMIT 1
       FOR UPDATE`,
      [currentHash]
    );

    if (!res.rowCount || res.rowCount === 0) {
      return { ok: false, status: 401, message: 'نشست کاربری منقضی شده است؛ لطفاً دوباره وارد شوید.' };
    }

    const row = res.rows[0];
    // Rotate refresh token on every use
    const nextRefreshToken = generateOpaqueToken(36);
    const nextRefreshHash = sha256Hex(nextRefreshToken);
    const nextExpiresAt = new Date(Date.now() + AUTH_CONSTANTS.refreshTokenTtlSeconds * 1000);

    await client.query(
      `UPDATE user_sessions
       SET refresh_token_hash = $2, expires_at = $3, last_used_at = NOW(), last_ip = $4
       WHERE id = $1`,
      [row.id, nextRefreshHash, nextExpiresAt, requestIp.slice(0, 64)]
    );

    const { secret } = getAuthSigningSecret();
    const access = signAccessToken(
      { sub: row.user_id, phone: row.phone, role: row.role, sid: row.id },
      secret,
      AUTH_CONSTANTS.accessTokenTtlSeconds
    );
    const customer = await loadCustomerPublicById(row.user_id);

    return {
      ok: true,
      status: 200,
      customer: customer ?? undefined,
      session: {
        accessToken: access.token,
        accessTokenExp: access.exp,
        refreshToken: nextRefreshToken,
        refreshTokenExp: Math.floor(nextExpiresAt.getTime() / 1000),
        sessionId: row.id,
      },
    };
  });
}

export async function revokeSession(sessionId: string): Promise<void> {
  await query(
    'UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL',
    [sessionId]
  );
}

export async function updateBasicProfile(
  userId: string,
  input: { name?: string; email?: string; avatar?: string }
): Promise<{ ok: boolean; status: number; message?: string; customer?: CustomerPublicDto }> {
  const fields: string[] = [];
  const values: unknown[] = [userId];

  if (typeof input.name === 'string') {
    const cleanName = input.name.replace(/\s+/g, ' ').trim();
    if (cleanName.length > 0 && (cleanName.length < 2 || cleanName.length > 80)) {
      return { ok: false, status: 400, message: 'نام و نام خانوادگی باید بین ۲ تا ۸۰ کاراکتر باشد.' };
    }
    values.push(cleanName);
    fields.push(`full_name = $${values.length}`);
  }

  if (typeof input.email === 'string') {
    const cleanEmail = input.email.trim().toLowerCase();
    if (cleanEmail.length > 0 && !isRealUserEmail(cleanEmail)) {
      return { ok: false, status: 400, message: 'فرمت ایمیل وارد شده معتبر نیست.' };
    }
    values.push(cleanEmail || null);
    fields.push(`email = $${values.length}`);
  }

  if (typeof input.avatar === 'string') {
    const cleanAvatar = input.avatar.trim();
    if (
      cleanAvatar.length > 0 &&
      !/^https?:\/\//i.test(cleanAvatar) &&
      !cleanAvatar.startsWith('data:image/')
    ) {
      return { ok: false, status: 400, message: 'آدرس تصویر پروفایل معتبر نیست.' };
    }
    values.push(cleanAvatar.slice(0, 500_000));
    fields.push(`avatar_url = $${values.length}`);
  }

  if (fields.length > 0) {
    fields.push('updated_at = NOW()');
    await query(`UPDATE users SET ${fields.join(', ')} WHERE id = $1`, values);
  }

  const customer = await loadCustomerPublicById(userId);
  if (!customer) {
    return { ok: false, status: 404, message: 'کاربر یافت نشد.' };
  }
  return { ok: true, status: 200, customer };
}
