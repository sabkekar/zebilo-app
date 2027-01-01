import crypto from 'node:crypto';
import { getAllowedCorsOrigins } from '../core/config.ts';
import { generateId } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

export type PaymentGatewayId = 'aqayepardakht' | 'zarinpal' | 'behpardakht';

const ephemeralPaymentSecret = crypto.randomBytes(32).toString('hex');

export function getPaymentSigningSecret(): { secret: string; configured: boolean } {
  const raw = (process.env.PAYMENT_SIGNING_SECRET || '').trim();
  if (raw.length >= 16) {
    return { secret: raw, configured: true };
  }
  return { secret: ephemeralPaymentSecret, configured: false };
}

export interface PaymentStatePayload {
  v: 1;
  txId: string;
  orderId: string;
  orderNumber: string;
  gateway: PaymentGatewayId;
  nonce: string;
  exp: number;
}

export function signPaymentStateToken(
  payload: Omit<PaymentStatePayload, 'v' | 'exp'>,
  secret: string,
  ttlSeconds = 3600
): string {
  const full: PaymentStatePayload = {
    v: 1,
    ...payload,
    exp: Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds),
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('base64url');
  return `${body}.${sig}`;
}

export function verifyPaymentStateToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000)
): PaymentStatePayload | null {
  if (!token || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PaymentStatePayload;
    if (
      !parsed ||
      parsed.v !== 1 ||
      !parsed.txId ||
      !parsed.orderId ||
      !parsed.nonce ||
      !parsed.exp ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveSafeCallbackRedirectUrl(
  baseAppUrl: string | undefined,
  params: Record<string, string>
): string {
  const allowed = getAllowedCorsOrigins();
  let safeOrigin = 'http://localhost:3000';
  const candidate = String(baseAppUrl || process.env.APP_URL || '').trim();
  if (candidate && /^https?:\/\//i.test(candidate) && !candidate.includes('MY_APP_URL')) {
    try {
      const origin = new URL(candidate).origin;
      if (allowed.has(origin) || origin.startsWith('https://')) {
        safeOrigin = origin;
      }
    } catch {
      // Keep default origin
    }
  }
  const qs = new URLSearchParams(params).toString();
  return `${safeOrigin}/?${qs}`;
}

export function isGatewaySandbox(gateway: PaymentGatewayId): boolean {
  if (gateway === 'aqayepardakht') return process.env.AQAYEPARDAKHT_SANDBOX !== 'false';
  if (gateway === 'zarinpal') return process.env.ZARINPAL_SANDBOX !== 'false';
  return process.env.BEHPARDAKHT_SANDBOX !== 'false';
}

export function getGatewayConfigured(gateway: PaymentGatewayId): boolean {
  if (gateway === 'aqayepardakht') return Boolean((process.env.AQAYEPARDAKHT_PIN || '').trim());
  if (gateway === 'zarinpal') return Boolean((process.env.ZARINPAL_MERCHANT_ID || '').trim());
  return Boolean(
    (process.env.BEHPARDAKHT_TERMINAL_ID || '').trim() &&
      (process.env.BEHPARDAKHT_USERNAME || '').trim()
  );
}

export async function initiateOrderPayment(params: {
  orderId: string;
  orderNumber: string;
  userId: string;
  gateway: PaymentGatewayId;
  callbackBaseUrl: string;
  mobile?: string;
}): Promise<{
  ok: boolean;
  status: number;
  txId?: string;
  paymentUrl?: string;
  authority?: string;
  isSandbox?: boolean;
  message?: string;
}> {
  // Always read authoritative payable amount from the database order row
  const ordRes = await query<{
    total_payable_toman: string;
    payment_status: string;
    status: string;
  }>(
    `SELECT total_payable_toman, payment_status, status
     FROM orders
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [params.orderId, params.userId]
  );

  if (!ordRes.rowCount || ordRes.rowCount === 0) {
    return { ok: false, status: 404, message: 'سفارش یافت نشد.' };
  }
  const order = ordRes.rows[0];
  if (order.payment_status === 'paid') {
    return { ok: false, status: 409, message: 'این سفارش قبلاً پرداخت شده است.' };
  }
  if (order.status === 'cancelled') {
    return { ok: false, status: 409, message: 'این سفارش لغو شده است.' };
  }

  const amountToman = Number(order.total_payable_toman || 0);
  if (amountToman <= 0) {
    return { ok: false, status: 400, message: 'مبلغ قابل پرداخت این سفارش صفر است.' };
  }

  const txId = generateId();
  const nonce = crypto.randomBytes(16).toString('hex');
  const sandbox = isGatewaySandbox(params.gateway);
  const { secret } = getPaymentSigningSecret();
  const stateToken = signPaymentStateToken(
    {
      txId,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      gateway: params.gateway,
      nonce,
    },
    secret
  );

  const callbackUrl = `${params.callbackBaseUrl.replace(/\/+$/, '')}/api/store/payment/callback?state=${encodeURIComponent(stateToken)}`;

  await query(
    `INSERT INTO payment_transactions
       (id, order_id, user_id, gateway, amount_toman, nonce, status, is_sandbox)
     VALUES ($1, $2, $3, $4, $5, $6, 'initiated', $7)`,
    [txId, params.orderId, params.userId, params.gateway, amountToman, nonce, sandbox]
  );

  if (!getGatewayConfigured(params.gateway)) {
    return {
      ok: false,
      status: 503,
      txId,
      isSandbox: sandbox,
      message: 'کلیدهای درگاه پرداخت هنوز روی سرور تنظیم نشده‌اند.',
    };
  }

  try {
    if (params.gateway === 'aqayepardakht') {
      const pin = sandbox ? 'sandbox' : (process.env.AQAYEPARDAKHT_PIN || '').trim();
      const resp = await fetch('https://panel.aqayepardakht.ir/api/v2/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          pin,
          amount: amountToman,
          callback: callbackUrl,
          invoice_id: params.orderNumber,
          mobile: params.mobile || '',
          description: `پرداخت سفارش ${params.orderNumber} زبیلو`,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        status?: string;
        transid?: string;
        code?: string | number;
      };
      if (!resp.ok || data.status !== 'success' || !data.transid) {
        await query(
          `UPDATE payment_transactions SET status = 'failed', raw_meta = $2::jsonb, updated_at = NOW() WHERE id = $1`,
          [txId, JSON.stringify({ createError: data.code ?? 'gateway_error' })]
        );
        return { ok: false, status: 502, txId, message: 'اتصال به درگاه آقای پرداخت ناموفق بود.' };
      }
      const payBase = sandbox
        ? 'https://panel.aqayepardakht.ir/startpay/sandbox/'
        : 'https://panel.aqayepardakht.ir/startpay/';
      const paymentUrl = `${payBase}${encodeURIComponent(data.transid)}`;
      await query(
        `UPDATE payment_transactions SET status = 'pending', authority = $2, updated_at = NOW() WHERE id = $1`,
        [txId, data.transid]
      );
      return { ok: true, status: 200, txId, authority: data.transid, paymentUrl, isSandbox: sandbox };
    }

    if (params.gateway === 'zarinpal') {
      const merchantId = (process.env.ZARINPAL_MERCHANT_ID || '').trim();
      const apiBase = sandbox ? 'https://sandbox.zarinpal.com' : 'https://api.zarinpal.com';
      const resp = await fetch(`${apiBase}/pg/v4/payment/request.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          merchant_id: merchantId,
          amount: amountToman * 10, // Zarinpal v4 uses Rials
          callback_url: callbackUrl,
          description: `پرداخت سفارش ${params.orderNumber} زبیلو`,
          metadata: params.mobile ? { mobile: params.mobile } : undefined,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        data?: { code?: number; authority?: string };
      };
      const authority = json.data?.authority;
      if (!resp.ok || json.data?.code !== 100 || !authority) {
        await query(
          `UPDATE payment_transactions SET status = 'failed', updated_at = NOW() WHERE id = $1`,
          [txId]
        );
        return { ok: false, status: 502, txId, message: 'اتصال به درگاه زرین‌پال ناموفق بود.' };
      }
      const startHost = sandbox ? 'https://sandbox.zarinpal.com' : 'https://www.zarinpal.com';
      const paymentUrl = `${startHost}/pg/StartPay/${encodeURIComponent(authority)}`;
      await query(
        `UPDATE payment_transactions SET status = 'pending', authority = $2, updated_at = NOW() WHERE id = $1`,
        [txId, authority]
      );
      return { ok: true, status: 200, txId, authority, paymentUrl, isSandbox: sandbox };
    }

    return {
      ok: false,
      status: 503,
      txId,
      message: 'درگاه به‌پرداخت هنوز برای فعال‌سازی آماده نیست.',
    };
  } catch {
    await query(`UPDATE payment_transactions SET status = 'failed', updated_at = NOW() WHERE id = $1`, [
      txId,
    ]).catch(() => {});
    return { ok: false, status: 502, txId, message: 'خطای ارتباط با درگاه پرداخت.' };
  }
}

export async function verifyPaymentCallback(params: {
  stateToken: string;
  transId?: string;
  authority?: string;
}): Promise<{
  ok: boolean;
  orderNumber?: string;
  refId?: string;
  reason: string;
}> {
  const { secret } = getPaymentSigningSecret();
  const state = verifyPaymentStateToken(params.stateToken, secret);
  if (!state) {
    return { ok: false, reason: 'invalid_state' };
  }

  return withTransaction(async (client) => {
    const txRes = await client.query<{
      id: string;
      order_id: string;
      gateway: PaymentGatewayId;
      amount_toman: string;
      authority: string | null;
      nonce: string;
      status: string;
      is_sandbox: boolean;
    }>(
      `SELECT id, order_id, gateway, amount_toman, authority, nonce, status, is_sandbox
       FROM payment_transactions
       WHERE id = $1
       LIMIT 1
       FOR UPDATE`,
      [state.txId]
    );

    if (!txRes.rowCount || txRes.rowCount === 0) {
      return { ok: false, orderNumber: state.orderNumber, reason: 'tx_not_found' };
    }
    const tx = txRes.rows[0];
    if (tx.nonce !== state.nonce || tx.order_id !== state.orderId) {
      return { ok: false, orderNumber: state.orderNumber, reason: 'nonce_mismatch' };
    }
    if (tx.status === 'verified') {
      return { ok: true, orderNumber: state.orderNumber, reason: 'already_verified' };
    }

    const amountToman = Number(tx.amount_toman || 0);
    let verified = false;
    let refId = '';

    try {
      if (tx.gateway === 'aqayepardakht') {
        const transId = params.transId || tx.authority || '';
        const pin = tx.is_sandbox ? 'sandbox' : (process.env.AQAYEPARDAKHT_PIN || '').trim();
        const resp = await fetch('https://panel.aqayepardakht.ir/api/v2/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ pin, amount: amountToman, transid: transId }),
          signal: AbortSignal.timeout(12_000),
        });
        const data = (await resp.json().catch(() => ({}))) as { status?: string; code?: string | number };
        verified = resp.ok && data.status === 'success' && String(data.code) === '1';
        refId = transId;
      } else if (tx.gateway === 'zarinpal') {
        const authority = params.authority || tx.authority || '';
        const merchantId = (process.env.ZARINPAL_MERCHANT_ID || '').trim();
        const apiBase = tx.is_sandbox ? 'https://sandbox.zarinpal.com' : 'https://api.zarinpal.com';
        const resp = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            merchant_id: merchantId,
            amount: amountToman * 10,
            authority,
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const json = (await resp.json().catch(() => ({}))) as {
          data?: { code?: number; ref_id?: number | string };
        };
        verified = resp.ok && (json.data?.code === 100 || json.data?.code === 101);
        refId = json.data?.ref_id ? String(json.data.ref_id) : authority;
      }
    } catch {
      verified = false;
    }

    if (!verified) {
      await client.query(
        `UPDATE payment_transactions SET status = 'failed', updated_at = NOW() WHERE id = $1`,
        [tx.id]
      );
      return { ok: false, orderNumber: state.orderNumber, reason: 'verification_failed' };
    }

    await client.query(
      `UPDATE payment_transactions
       SET status = 'verified', ref_id = $2, verified_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [tx.id, refId]
    );
    await client.query(
      `UPDATE orders
       SET payment_status = 'paid',
           status = CASE WHEN status = 'pending' THEN 'processing' ELSE status END,
           paid_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [tx.order_id]
    );

    return { ok: true, orderNumber: state.orderNumber, refId, reason: 'verified' };
  });
}

export async function getOrderPaymentStatus(
  userId: string,
  orderRef: string
): Promise<{
  ok: boolean;
  status: number;
  paid?: boolean;
  orderStatus?: string;
  orderNumber?: string;
  refId?: string;
  message?: string;
}> {
  const res = await query<{
    id: string;
    order_number: string;
    status: string;
    payment_status: string;
    ref_id: string | null;
  }>(
    `SELECT o.id, o.order_number, o.status, o.payment_status,
            (SELECT p.ref_id FROM payment_transactions p WHERE p.order_id = o.id AND p.status = 'verified' ORDER BY p.verified_at DESC LIMIT 1) AS ref_id
     FROM orders o
     WHERE o.user_id = $1 AND (o.id = $2 OR o.order_number = $2)
     LIMIT 1`,
    [userId, orderRef.trim()]
  );
  if (!res.rowCount || res.rowCount === 0) {
    return { ok: false, status: 404, message: 'سفارش یافت نشد.' };
  }
  const row = res.rows[0];
  return {
    ok: true,
    status: 200,
    paid: row.payment_status === 'paid',
    orderStatus: row.status,
    orderNumber: row.order_number,
    refId: row.ref_id || undefined,
  };
}
