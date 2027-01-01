import crypto from 'node:crypto';
import { getJalaliMonthMaxDays } from '../../src/lib/storeLogic.ts';
import { generateId } from '../core/crypto.ts';
import { query } from '../db/client.ts';

export function buildAutomationIdempotencyKey(
  automationId: string,
  userId: string,
  windowTag: string
): string {
  return `auto:${automationId}:${userId}:${windowTag}`;
}

export function doesJalaliBirthdayMatch(
  birthMonth: number,
  birthDay: number,
  targetYear: number,
  targetMonth: number,
  targetDay: number
): boolean {
  if (birthMonth !== targetMonth) return false;
  // Leap-year safety: Esfand 30 matches Esfand 29 in non-leap years
  const effectiveBirthDay = Math.min(birthDay, getJalaliMonthMaxDays(targetYear, birthMonth));
  return effectiveBirthDay === targetDay;
}

export async function listUserNotifications(userId: string, limit = 50) {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit || 50)));
  const res = await query<{
    id: string;
    notif_type: string;
    title: string;
    body: string;
    action_url: string;
    is_read: boolean;
    created_at: Date;
  }>(
    `SELECT id, notif_type, title, body, action_url, is_read, created_at
     FROM crm_notifications
     WHERE (user_id = $1 OR user_id IS NULL)
       AND deleted_at IS NULL
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, safeLimit]
  );

  return res.rows.map((r) => ({
    id: r.id,
    type: r.notif_type,
    title: r.title,
    body: r.body,
    actionUrl: r.action_url || undefined,
    read: r.is_read,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function markNotificationRead(userId: string, notifId: string): Promise<boolean> {
  const res = await query(
    `UPDATE crm_notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [notifId.trim(), userId]
  );
  return Boolean(res.rowCount && res.rowCount > 0);
}

export async function deleteSingleNotification(userId: string, notifId: string): Promise<boolean> {
  const res = await query(
    `UPDATE crm_notifications
     SET deleted_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [notifId.trim(), userId]
  );
  return Boolean(res.rowCount && res.rowCount > 0);
}

export async function clearAllUserNotifications(userId: string): Promise<number> {
  const res = await query(
    `UPDATE crm_notifications
     SET deleted_at = NOW()
     WHERE user_id = $1 AND deleted_at IS NULL`,
    [userId]
  );
  return Number(res.rowCount || 0);
}

export async function getNotificationPreferences(userId: string) {
  await query(
    'INSERT INTO crm_notification_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
    [userId]
  );
  const res = await query<{
    push_enabled: boolean;
    offers_enabled: boolean;
    orders_enabled: boolean;
    loyalty_enabled: boolean;
  }>(
    `SELECT push_enabled, offers_enabled, orders_enabled, loyalty_enabled
     FROM crm_notification_preferences
     WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  const row = res.rows[0];
  return {
    ok: true,
    pushEnabled: Boolean(row?.push_enabled ?? true),
    offersEnabled: Boolean(row?.offers_enabled ?? true),
    ordersEnabled: Boolean(row?.orders_enabled ?? true),
    loyaltyEnabled: Boolean(row?.loyalty_enabled ?? true),
  };
}

export async function updateNotificationPreferences(
  userId: string,
  input: {
    pushEnabled?: boolean;
    offersEnabled?: boolean;
    ordersEnabled?: boolean;
    loyaltyEnabled?: boolean;
  }
) {
  await query(
    'INSERT INTO crm_notification_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
    [userId]
  );
  const current = await getNotificationPreferences(userId);
  const next = {
    pushEnabled: input.pushEnabled ?? current.pushEnabled,
    offersEnabled: input.offersEnabled ?? current.offersEnabled,
    ordersEnabled: input.ordersEnabled ?? current.ordersEnabled,
    loyaltyEnabled: input.loyaltyEnabled ?? current.loyaltyEnabled,
  };
  await query(
    `UPDATE crm_notification_preferences
     SET push_enabled = $2, offers_enabled = $3, orders_enabled = $4, loyalty_enabled = $5, updated_at = NOW()
     WHERE user_id = $1`,
    [userId, next.pushEnabled, next.offersEnabled, next.ordersEnabled, next.loyaltyEnabled]
  );
  return { ok: true, ...next };
}

export async function registerPushDevice(params: {
  userId?: string | null;
  deviceId: string;
  fcmToken: string;
  platform?: string;
  appVersion?: string;
  isEnabled?: boolean;
}) {
  const id = generateId();
  await query(
    `INSERT INTO push_devices (id, user_id, device_id, fcm_token, platform, app_version, is_enabled, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (device_id) DO UPDATE SET
       user_id = COALESCE(EXCLUDED.user_id, push_devices.user_id),
       fcm_token = EXCLUDED.fcm_token,
       platform = EXCLUDED.platform,
       app_version = EXCLUDED.app_version,
       is_enabled = EXCLUDED.is_enabled,
       last_seen_at = NOW()`,
    [
      id,
      params.userId ?? null,
      params.deviceId.trim().slice(0, 128),
      params.fcmToken.trim(),
      (params.platform || 'android').slice(0, 24),
      (params.appVersion || '').slice(0, 32),
      params.isEnabled !== false,
    ]
  );
  return { ok: true, success: true };
}

export async function unregisterPushDevice(deviceId: string, userId?: string | null) {
  if (userId) {
    await query(
      `UPDATE push_devices SET is_enabled = FALSE, last_seen_at = NOW()
       WHERE device_id = $1 AND user_id = $2`,
      [deviceId.trim(), userId]
    );
  } else {
    await query(
      `UPDATE push_devices SET is_enabled = FALSE, last_seen_at = NOW()
       WHERE device_id = $1`,
      [deviceId.trim()]
    );
  }
  return { ok: true, success: true };
}

/**
 * Pure RS256 Google OAuth2 JWT builder for FCM HTTP v1 (zero extra dependencies).
 */
export function buildFcmServiceAccountJwt(
  clientEmail: string,
  privateKeyPem: string,
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const signature = signer.sign(privateKeyPem).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

export async function sendFcmPushToToken(params: {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<{ ok: boolean; configured: boolean; error?: string }> {
  const projectId = (process.env.FCM_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || '').trim();
  const rawKey = (process.env.FCM_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (!projectId || !clientEmail || !rawKey) {
    return { ok: false, configured: false, error: 'fcm_not_configured' };
  }

  try {
    const assertion = buildFcmServiceAccountJwt(clientEmail, rawKey);
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const tokenJson = (await tokenResp.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenResp.ok || !tokenJson.access_token) {
      return { ok: false, configured: true, error: 'fcm_oauth_failed' };
    }

    const sendResp = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: params.token,
            notification: { title: params.title, body: params.body },
            data: params.data || {},
          },
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    return {
      ok: sendResp.ok,
      configured: true,
      error: sendResp.ok ? undefined : `fcm_http_${sendResp.status}`,
    };
  } catch {
    return { ok: false, configured: true, error: 'fcm_network_error' };
  }
}

export async function runDueCrmAutomations(): Promise<{
  checked: number;
  triggered: number;
}> {
  const autos = await query<{
    id: string;
    trigger_type: string;
    trigger_config: Record<string, unknown>;
    action_config: Record<string, unknown>;
  }>(
    `SELECT id, trigger_type, trigger_config, action_config
     FROM crm_automations
     WHERE is_active = TRUE`
  );

  let triggered = 0;
  const todayTag = new Date().toISOString().slice(0, 10);

  for (const auto of autos.rows) {
    const title = String(auto.action_config?.title || 'پیام ویژه زبیلو');
    const body = String(auto.action_config?.body || 'پیشنهاد جدیدی برای شما در اپلیکیشن آماده است.');

    if (auto.trigger_type === 'inactivity') {
      const days = Math.max(1, Math.min(365, Number(auto.trigger_config?.days ?? 30) || 30));
      const candidates = await query<{ id: string }>(
        `SELECT u.id
         FROM users u
         WHERE u.role = 'customer' AND u.is_active = TRUE
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.user_id = u.id
               AND o.created_at >= NOW() - ($1::int * INTERVAL '1 day')
           )
         LIMIT 200`,
        [days]
      );
      for (const u of candidates.rows) {
        const key = buildAutomationIdempotencyKey(auto.id, u.id, todayTag);
        const ins = await query(
          `INSERT INTO crm_automation_logs (id, automation_id, user_id, idempotency_key, status, detail)
           VALUES ($1, $2, $3, $4, 'sent', 'inactivity')
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [generateId(), auto.id, u.id, key]
        );
        if (ins.rowCount && ins.rowCount > 0) {
          await query(
            `INSERT INTO crm_notifications (id, user_id, notif_type, title, body)
             VALUES ($1, $2, 'winback', $3, $4)`,
            [generateId(), u.id, title, body]
          );
          triggered++;
        }
      }
    } else if (auto.trigger_type === 'points_expiring') {
      const warnDays = Math.max(1, Math.min(90, Number(auto.trigger_config?.expiry_warn_days ?? 7) || 7));
      const candidates = await query<{ user_id: string }>(
        `SELECT DISTINCT user_id
         FROM loyalty_ledger
         WHERE expires_at IS NOT NULL
           AND expires_at > NOW()
           AND expires_at <= NOW() + ($1::int * INTERVAL '1 day')
         LIMIT 200`,
        [warnDays]
      );
      for (const row of candidates.rows) {
        const key = buildAutomationIdempotencyKey(auto.id, row.user_id, todayTag);
        const ins = await query(
          `INSERT INTO crm_automation_logs (id, automation_id, user_id, idempotency_key, status, detail)
           VALUES ($1, $2, $3, $4, 'sent', 'points_expiring')
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [generateId(), auto.id, row.user_id, key]
        );
        if (ins.rowCount && ins.rowCount > 0) {
          await query(
            `INSERT INTO crm_notifications (id, user_id, notif_type, title, body)
             VALUES ($1, $2, 'loyalty', $3, $4)`,
            [generateId(), row.user_id, title, body]
          );
          triggered++;
        }
      }
    }
  }

  return { checked: autos.rows.length, triggered };
}
