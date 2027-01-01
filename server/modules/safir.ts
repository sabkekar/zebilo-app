import {
  AUTH_CONSTANTS,
  getAuthSigningSecret,
} from '../core/config.ts';
import {
  generateId,
  signAccessToken,
  verifySecret,
} from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

export type CourierMissionStatus = 'assigned' | 'departed' | 'delivered' | 'cancelled';

export function canTransitionMissionStatus(
  from: CourierMissionStatus,
  to: CourierMissionStatus
): boolean {
  if (from === 'delivered' || from === 'cancelled') return false;
  if (from === 'assigned') return to === 'departed' || to === 'cancelled';
  if (from === 'departed') return to === 'delivered' || to === 'cancelled';
  return false;
}

export async function loginCourier(
  rawUsername: string,
  rawPassword: string
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  token?: string;
  exp?: number;
  courier?: { id: string; username: string; fullName: string; phone: string };
}> {
  const username = rawUsername.trim().toLowerCase();
  if (!username || !rawPassword) {
    return { ok: false, status: 400, message: 'نام کاربری و رمز عبور الزامی است.' };
  }

  const res = await query<{
    id: string;
    user_id: string | null;
    username: string;
    password_hash: string;
    full_name: string;
    phone: string;
    is_active: boolean;
  }>(
    `SELECT id, user_id, username, password_hash, full_name, phone, is_active
     FROM courier_users
     WHERE LOWER(username) = $1
     LIMIT 1`,
    [username]
  );

  if (!res.rowCount || res.rowCount === 0 || !res.rows[0].is_active) {
    return { ok: false, status: 401, message: 'نام کاربری یا رمز عبور اشتباه است.' };
  }

  const courier = res.rows[0];
  if (!verifySecret(rawPassword, courier.password_hash)) {
    return { ok: false, status: 401, message: 'نام کاربری یا رمز عبور اشتباه است.' };
  }

  // Create lightweight session row tied to courier user_id if present, else direct JWT
  const sessionId = generateId();
  if (courier.user_id) {
    await query(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_label, expires_at)
       VALUES ($1, $2, $3, 'zebilo-safir', NOW() + ($4::int * INTERVAL '1 second'))`,
      [sessionId, courier.user_id, `courier:${generateId()}`, AUTH_CONSTANTS.refreshTokenTtlSeconds]
    );
  }

  const { secret } = getAuthSigningSecret();
  const access = signAccessToken(
    {
      sub: courier.id,
      phone: courier.phone || courier.username,
      role: 'courier',
      sid: sessionId,
    },
    secret,
    24 * 60 * 60 // 24h shift token for courier app
  );

  return {
    ok: true,
    status: 200,
    token: access.token,
    exp: access.exp,
    courier: {
      id: courier.id,
      username: courier.username,
      fullName: courier.full_name,
      phone: courier.phone,
    },
  };
}

export async function listCourierOrders(courierId: string, statusFilter?: string) {
  const values: unknown[] = [courierId];
  let statusSql = '';
  if (
    statusFilter === 'assigned' ||
    statusFilter === 'departed' ||
    statusFilter === 'delivered' ||
    statusFilter === 'cancelled'
  ) {
    values.push(statusFilter);
    statusSql = ` AND m.status = $${values.length}`;
  }

  const res = await query<{
    mission_id: string;
    mission_status: CourierMissionStatus;
    departed_at: Date | null;
    delivered_at: Date | null;
    order_id: string;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    delivery_slot: string;
    address_snapshot: Record<string, unknown> | null;
    total_payable_toman: string;
    payment_status: string;
    note: string;
    created_at: Date;
  }>(
    `SELECT m.id AS mission_id, m.status AS mission_status, m.departed_at, m.delivered_at,
            o.id AS order_id, o.order_number, o.customer_name, o.customer_phone,
            o.delivery_slot, o.address_snapshot, o.total_payable_toman, o.payment_status,
            o.note, o.created_at
     FROM courier_missions m
     JOIN orders o ON o.id = m.order_id
     WHERE m.courier_id = $1${statusSql}
     ORDER BY m.created_at DESC
     LIMIT 80`,
    values
  );

  return res.rows.map((r) => ({
    id: r.order_id,
    missionId: r.mission_id,
    orderNumber: r.order_number,
    status: r.mission_status,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    deliverySlot: r.delivery_slot,
    address: r.address_snapshot || {},
    totalPayableToman: Number(r.total_payable_toman || 0),
    paymentStatus: r.payment_status,
    note: r.note || '',
    departedAt: r.departed_at ? new Date(r.departed_at).toISOString() : undefined,
    deliveredAt: r.delivered_at ? new Date(r.delivered_at).toISOString() : undefined,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function departCourierOrder(
  courierId: string,
  orderRef: string
): Promise<{ ok: boolean; status: number; message: string }> {
  return withTransaction(async (client) => {
    const res = await client.query<{
      mission_id: string;
      order_id: string;
      status: CourierMissionStatus;
    }>(
      `SELECT m.id AS mission_id, m.order_id, m.status
       FROM courier_missions m
       JOIN orders o ON o.id = m.order_id
       WHERE m.courier_id = $1 AND (o.id = $2 OR o.order_number = $2 OR m.id = $2)
       LIMIT 1
       FOR UPDATE`,
      [courierId, orderRef.trim()]
    );
    if (!res.rowCount || res.rowCount === 0) {
      return { ok: false, status: 404, message: 'مأموریت یافت نشد.' };
    }
    const row = res.rows[0];
    if (!canTransitionMissionStatus(row.status, 'departed')) {
      return { ok: false, status: 409, message: 'وضعیت فعلی اجازه شروع ارسال را نمی‌دهد.' };
    }

    await client.query(
      `UPDATE courier_missions
       SET status = 'departed', departed_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [row.mission_id]
    );
    await client.query(
      `UPDATE orders SET status = 'on_the_way', updated_at = NOW() WHERE id = $1`,
      [row.order_id]
    );
    return { ok: true, status: 200, message: 'وضعیت سفارش به «در حال ارسال» تغییر یافت.' };
  });
}

export async function deliverCourierOrder(params: {
  courierId: string;
  orderRef: string;
  deliveryCode: string;
  lat?: number;
  lng?: number;
}): Promise<{ ok: boolean; status: number; message: string }> {
  const cleanCode = String(params.deliveryCode || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\D/g, '');
  if (cleanCode.length < 4 || cleanCode.length > 8) {
    return { ok: false, status: 400, message: 'کد تحویل معتبر نیست.' };
  }

  return withTransaction(async (client) => {
    const res = await client.query<{
      mission_id: string;
      order_id: string;
      order_number: string;
      mission_status: CourierMissionStatus;
      delivery_code_hash: string | null;
    }>(
      `SELECT m.id AS mission_id, m.order_id, o.order_number,
              m.status AS mission_status, o.delivery_code_hash
       FROM courier_missions m
       JOIN orders o ON o.id = m.order_id
       WHERE m.courier_id = $1 AND (o.id = $2 OR o.order_number = $2 OR m.id = $2)
       LIMIT 1
       FOR UPDATE`,
      [params.courierId, params.orderRef.trim()]
    );
    if (!res.rowCount || res.rowCount === 0) {
      return { ok: false, status: 404, message: 'مأموریت یافت نشد.' };
    }
    const row = res.rows[0];
    if (!canTransitionMissionStatus(row.mission_status, 'delivered')) {
      return { ok: false, status: 409, message: 'این سفارش قبلاً تحویل یا لغو شده است.' };
    }
    if (!row.delivery_code_hash || !verifySecret(`${row.order_number}:${cleanCode}`, row.delivery_code_hash)) {
      return { ok: false, status: 401, message: 'کد تحویل مشتری اشتباه است.' };
    }

    await client.query(
      `UPDATE courier_missions
       SET status = 'delivered',
           delivered_at = NOW(),
           delivered_lat = $2,
           delivered_lng = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [row.mission_id, params.lat ?? null, params.lng ?? null]
    );
    await client.query(
      `UPDATE orders
       SET status = 'completed', delivered_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [row.order_id]
    );
    // Clear live location after completion for privacy
    await client.query(
      `UPDATE courier_users
       SET last_lat = NULL, last_lng = NULL, last_heading = NULL, last_speed = NULL, last_accuracy = NULL
       WHERE id = $1`,
      [params.courierId]
    );
    return { ok: true, status: 200, message: 'تحویل سفارش با موفقیت ثبت شد.' };
  });
}

export async function updateCourierLiveLocation(
  courierId: string,
  payload: {
    lat: number;
    lng: number;
    heading?: number;
    speed?: number;
    accuracy?: number;
  }
) {
  await query(
    `UPDATE courier_users
     SET last_lat = $2,
         last_lng = $3,
         last_heading = $4,
         last_speed = $5,
         last_accuracy = $6,
         last_seen_at = NOW()
     WHERE id = $1 AND is_active = TRUE`,
    [
      courierId,
      payload.lat,
      payload.lng,
      payload.heading ?? null,
      payload.speed ?? null,
      payload.accuracy ?? null,
    ]
  );
  return { ok: true };
}
