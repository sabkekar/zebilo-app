import crypto from 'node:crypto';
import {
  buildCourierMapUrl,
  formatPersianDateLabel,
  getPaymentMethodTitle,
  type AppOrder,
  type PaymentMethodId,
  type ShippingMethodId,
  type SubstitutionPolicy,
} from '../../src/lib/storeLogic.ts';
import { generateId, hashSecret } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';
import {
  computeAuthoritativeOrderTotals,
  evaluateCouponRule,
  type AuthoritativeLineItem,
  type CouponRowForCalc,
  type PricingRuleInput,
} from './pricing.ts';

async function loadPricingRules(
  execQuery: (text: string, params?: unknown[]) => Promise<{
    rows: Array<{ value: Record<string, unknown> }>;
    rowCount: number | null;
  }>
): Promise<PricingRuleInput> {
  const res = await execQuery("SELECT value FROM store_config WHERE key = 'remote_config' LIMIT 1");
  const delivery = (res.rows[0]?.value?.delivery || {}) as Record<string, unknown>;
  return {
    standardDeliveryFee: Number(delivery.standardDeliveryFee ?? 35_000) || 35_000,
    expressDeliveryFee: Number(delivery.expressDeliveryFee ?? 55_000) || 55_000,
    freeShippingThreshold: Number(delivery.freeShippingThreshold ?? 600_000) || 600_000,
  };
}

export async function validateCouponForUser(params: {
  code: string;
  subtotalToman: number;
  userId?: string | null;
}): Promise<{
  ok: boolean;
  valid: boolean;
  discountAmount: number;
  message: string;
  coupon?: { code: string; type: 'fixed' | 'percent'; amount: number; maxDiscount?: number; minSpend?: number };
}> {
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode) {
    return { ok: true, valid: false, discountAmount: 0, message: 'کد تخفیف را وارد کنید.' };
  }
  const res = await query<CouponRowForCalc>(
    `SELECT code, discount_type, discount_value, max_discount_toman, min_order_toman,
            usage_limit, usage_count, user_id, starts_at, expires_at, is_active
     FROM coupons
     WHERE UPPER(code) = $1
     LIMIT 1`,
    [cleanCode]
  );
  if (!res.rowCount || res.rowCount === 0) {
    return { ok: true, valid: false, discountAmount: 0, message: 'کد تخفیف وارد شده یافت نشد.' };
  }
  const c = res.rows[0];
  const calc = evaluateCouponRule(
    {
      ...c,
      discount_value: Number(c.discount_value),
      max_discount_toman: c.max_discount_toman !== null ? Number(c.max_discount_toman) : null,
      min_order_toman: Number(c.min_order_toman || 0),
    },
    params.subtotalToman,
    params.userId
  );

  return {
    ok: true,
    valid: calc.valid,
    discountAmount: calc.discountToman,
    message: calc.message,
    coupon: calc.valid
      ? {
          code: c.code,
          type: c.discount_type,
          amount: Number(c.discount_value),
          maxDiscount: c.max_discount_toman !== null ? Number(c.max_discount_toman) : undefined,
          minSpend: Number(c.min_order_toman || 0),
        }
      : undefined,
  };
}

interface OrderDbRow {
  id: string;
  wp_order_id: number | null;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  status: string;
  payment_method: string;
  payment_status: string;
  shipping_method: string;
  delivery_slot: string;
  substitution_policy: string;
  address_snapshot: Record<string, unknown> | null;
  subtotal_toman: string;
  discount_toman: string;
  delivery_fee_toman: string;
  wallet_used_toman: string;
  loyalty_points_used: number;
  loyalty_discount_toman: string;
  total_payable_toman: string;
  coupon_code: string | null;
  note: string;
  created_at: Date;
}

export async function listUserOrders(userId: string): Promise<AppOrder[]> {
  const ordRes = await query<OrderDbRow>(
    `SELECT id, wp_order_id, order_number, customer_name, customer_phone, status,
            payment_method, payment_status, shipping_method, delivery_slot,
            substitution_policy, address_snapshot, subtotal_toman, discount_toman,
            delivery_fee_toman, wallet_used_toman, loyalty_points_used,
            loyalty_discount_toman, total_payable_toman, coupon_code, note, created_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 60`,
    [userId]
  );

  if (!ordRes.rowCount || ordRes.rowCount === 0) return [];
  const orderIds = ordRes.rows.map((o) => o.id);

  const itemsRes = await query<{
    order_id: string;
    product_id: string | null;
    title: string;
    unit_price_toman: string;
    quantity: number;
    total_toman: string;
    image_url: string;
  }>(
    `SELECT order_id, product_id, title, unit_price_toman, quantity, total_toman, image_url
     FROM order_items
     WHERE order_id = ANY($1::text[])`,
    [orderIds]
  );

  const itemsByOrder = new Map<string, typeof itemsRes.rows>();
  for (const row of itemsRes.rows) {
    const arr = itemsByOrder.get(row.order_id) || [];
    arr.push(row);
    itemsByOrder.set(row.order_id, arr);
  }

  return ordRes.rows.map((o) => {
    const snap = o.address_snapshot || {};
    const lat = typeof snap.lat === 'number' ? snap.lat : undefined;
    const lng = typeof snap.lng === 'number' ? snap.lng : undefined;
    const createdDate = new Date(o.created_at);
    const items = (itemsByOrder.get(o.id) || []).map((it, idx) => ({
      productId: idx + 1,
      name: it.title,
      quantity: it.quantity,
      unitPrice: Number(it.unit_price_toman || 0),
      lineTotal: Number(it.total_toman || 0),
      image: it.image_url || undefined,
      visualKey: 'canned',
    }));

    return {
      id: o.id,
      orderNumber: o.order_number,
      wpOrderId: o.wp_order_id ?? undefined,
      wpSynced: true,
      createdAtLabel: formatPersianDateLabel(createdDate.toISOString()),
      createdAtIso: createdDate.toISOString(),
      status: o.status as AppOrder['status'],
      deliveryWindowLabel: o.delivery_slot || 'ارسال استاندارد',
      shippingMethod: (o.shipping_method || 'standard') as ShippingMethodId,
      paymentMethod: (o.payment_method || 'aqayepardakht') as PaymentMethodId,
      paymentMethodTitle: getPaymentMethodTitle((o.payment_method || 'aqayepardakht') as PaymentMethodId),
      addressLabel: String(snap.label || 'آدرس'),
      addressLine: String(snap.addressLine || ''),
      deliveryLat: lat,
      deliveryLng: lng,
      deliveryMapUrl: lat !== undefined && lng !== undefined ? buildCourierMapUrl(lat, lng) : undefined,
      customerName: o.customer_name,
      customerPhone: o.customer_phone,
      customerNote: o.note || undefined,
      couponCode: o.coupon_code || undefined,
      substitutionPolicy: (o.substitution_policy || 'call') as SubstitutionPolicy,
      subtotal: Number(o.subtotal_toman || 0),
      shippingFee: Number(o.delivery_fee_toman || 0),
      discountAmount: Number(o.discount_toman || 0),
      walletUsed: Number(o.wallet_used_toman || 0),
      loyaltyRedeemedPoints: Number(o.loyalty_points_used || 0),
      loyaltyRedeemedDiscount: Number(o.loyalty_discount_toman || 0),
      totalAmount: Number(o.total_payable_toman || 0),
      items,
    };
  });
}

export interface CreateOrderItemInput {
  productId?: string | number;
  sku?: string;
  quantity: number;
}

export interface CreateOrderInput {
  items: CreateOrderItemInput[];
  address: {
    label?: string;
    addressLine: string;
    city?: string;
    postalCode?: string;
    lat?: number;
    lng?: number;
  };
  shippingMethod?: string;
  deliverySlot?: string;
  paymentMethod?: string;
  substitutionPolicy?: string;
  couponCode?: string;
  useWallet?: boolean;
  walletAmount?: number;
  note?: string;
}

export async function createAtomicOrder(
  userId: string,
  userPhone: string,
  userName: string,
  input: CreateOrderInput
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  orderId?: string;
  orderNumber?: string;
  totalPayableToman?: number;
  paymentStatus?: 'paid' | 'unpaid';
}> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, status: 400, message: 'سبد خرید خالی است.' };
  }

  return withTransaction(async (client) => {
    const lineItems: AuthoritativeLineItem[] = [];

    // Resolve and lock each product row; ignore any client-supplied prices
    for (const reqItem of input.items) {
      const qty = Math.trunc(Number(reqItem.quantity || 0));
      if (qty <= 0 || qty > 200) {
        return { ok: false, status: 400, message: 'تعداد یکی از محصولات نامعتبر است.' };
      }
      const idStr = reqItem.productId !== undefined ? String(reqItem.productId).trim() : '';
      const skuStr = reqItem.sku ? reqItem.sku.trim() : '';
      const asNum = /^\d+$/.test(idStr) ? Number.parseInt(idStr, 10) : null;

      const prodRes = await client.query<{
        id: string;
        sku: string | null;
        title: string;
        image_url: string;
        price_toman: string;
        sale_price_toman: string | null;
        stock_qty: number | null;
        stock_status: string;
        is_active: boolean;
      }>(
        `SELECT id, sku, title, image_url, price_toman, sale_price_toman,
                stock_qty, stock_status, is_active
         FROM products
         WHERE id = $1
            OR ($2 <> '' AND sku = $2)
            OR ($3::int IS NOT NULL AND wp_id = $3::int)
         LIMIT 1
         FOR UPDATE`,
        [idStr, skuStr, asNum]
      );

      if (!prodRes.rowCount || prodRes.rowCount === 0 || !prodRes.rows[0].is_active) {
        return { ok: false, status: 404, message: 'یکی از کالاهای سبد خرید در فروشگاه یافت نشد.' };
      }

      const prod = prodRes.rows[0];
      if (prod.stock_status !== 'instock') {
        return { ok: false, status: 409, message: `کالای «${prod.title}» در حال حاضر ناموجود است.` };
      }
      if (prod.stock_qty !== null && prod.stock_qty < qty) {
        return { ok: false, status: 409, message: `موجودی کالای «${prod.title}» کافی نیست.` };
      }

      const regular = Number(prod.price_toman || 0);
      const sale = prod.sale_price_toman !== null ? Number(prod.sale_price_toman) : null;
      const unitPriceToman = sale !== null && sale >= 0 && sale < regular ? sale : regular;

      lineItems.push({
        productId: prod.id,
        sku: prod.sku || '',
        title: prod.title,
        unitPriceToman,
        quantity: qty,
        totalToman: unitPriceToman * qty,
        imageUrl: prod.image_url || '',
      });

      if (prod.stock_qty !== null) {
        const nextQty = prod.stock_qty - qty;
        await client.query(
          `UPDATE products
           SET stock_qty = $2,
               stock_status = CASE WHEN $2 <= 0 THEN 'outofstock' ELSE stock_status END,
               updated_at = NOW()
           WHERE id = $1`,
          [prod.id, nextQty]
        );
      }
    }

    const subtotalBeforeDiscount = lineItems.reduce((sum, i) => sum + i.totalToman, 0);

    // Lock & validate coupon if provided
    let discountToman = 0;
    let appliedCouponCode: string | null = null;
    if (input.couponCode && input.couponCode.trim().length > 0) {
      const code = input.couponCode.trim().toUpperCase();
      const cRes = await client.query<CouponRowForCalc & { id: string }>(
        `SELECT id, code, discount_type, discount_value, max_discount_toman, min_order_toman,
                usage_limit, usage_count, user_id, starts_at, expires_at, is_active
         FROM coupons
         WHERE UPPER(code) = $1
         LIMIT 1
         FOR UPDATE`,
        [code]
      );
      if (!cRes.rowCount || cRes.rowCount === 0) {
        return { ok: false, status: 400, message: 'کد تخفیف وارد شده معتبر نیست.' };
      }
      const coupon = cRes.rows[0];
      const check = evaluateCouponRule(
        {
          ...coupon,
          discount_value: Number(coupon.discount_value),
          max_discount_toman: coupon.max_discount_toman !== null ? Number(coupon.max_discount_toman) : null,
          min_order_toman: Number(coupon.min_order_toman || 0),
        },
        subtotalBeforeDiscount,
        userId
      );
      if (!check.valid) {
        return { ok: false, status: 400, message: check.message };
      }
      discountToman = check.discountToman;
      appliedCouponCode = coupon.code;
      await client.query('UPDATE coupons SET usage_count = usage_count + 1 WHERE id = $1', [
        coupon.id,
      ]);
    }

    // Lock wallet row if using wallet balance
    let walletBalance = 0;
    if (input.useWallet || (input.walletAmount && input.walletAmount > 0)) {
      await client.query(
        'INSERT INTO wallet_accounts (user_id, balance_toman) VALUES ($1, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      const wRes = await client.query<{ balance_toman: string }>(
        'SELECT balance_toman FROM wallet_accounts WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      walletBalance = Number(wRes.rows[0]?.balance_toman || 0);
    }

    const rules = await loadPricingRules((t, p) => client.query(t, p));
    const shippingMethod = input.shippingMethod === 'express' ? 'express' : 'standard';
    const totals = computeAuthoritativeOrderTotals({
      items: lineItems,
      shippingMethod,
      rules,
      discountToman,
      walletBalanceToman: walletBalance,
      requestedWalletUseToman: input.walletAmount,
      useWallet: input.useWallet,
    });

    const orderId = generateId();
    const orderNumber = `ZBL-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
    const deliveryCode = String(crypto.randomInt(10000, 99999));
    const deliveryCodeHash = hashSecret(`${orderNumber}:${deliveryCode}`);
    const isPaidImmediately = totals.totalPayableToman === 0;
    const initialStatus = isPaidImmediately ? 'processing' : 'pending';
    const initialPaymentStatus = isPaidImmediately ? 'paid' : 'unpaid';

    await client.query(
      `INSERT INTO orders (
         id, order_number, user_id, customer_phone, customer_name,
         status, payment_method, payment_status, shipping_method,
         delivery_slot, substitution_policy, address_snapshot,
         subtotal_toman, discount_toman, delivery_fee_toman,
         wallet_used_toman, total_payable_toman, coupon_code,
         delivery_code_hash, note, paid_at
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9,
         $10, $11, $12::jsonb,
         $13, $14, $15,
         $16, $17, $18,
         $19, $20, $21
       )`,
      [
        orderId,
        orderNumber,
        userId,
        userPhone,
        userName,
        initialStatus,
        (input.paymentMethod || 'aqayepardakht').slice(0, 32),
        initialPaymentStatus,
        shippingMethod,
        (input.deliverySlot || '').slice(0, 80),
        (input.substitutionPolicy || 'call').slice(0, 40),
        JSON.stringify(input.address),
        totals.subtotalToman,
        totals.discountToman,
        totals.deliveryFeeToman,
        totals.walletUsedToman,
        totals.totalPayableToman,
        appliedCouponCode,
        deliveryCodeHash,
        (input.note || '').slice(0, 500),
        isPaidImmediately ? new Date() : null,
      ]
    );

    for (const item of lineItems) {
      await client.query(
        `INSERT INTO order_items (id, order_id, product_id, sku, title, unit_price_toman, quantity, total_toman, image_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          generateId(),
          orderId,
          item.productId,
          item.sku,
          item.title,
          item.unitPriceToman,
          item.quantity,
          item.totalToman,
          item.imageUrl,
        ]
      );
    }

    if (totals.walletUsedToman > 0) {
      const nextBalance = walletBalance - totals.walletUsedToman;
      await client.query(
        'UPDATE wallet_accounts SET balance_toman = $2, updated_at = NOW() WHERE user_id = $1',
        [userId, nextBalance]
      );
      await client.query(
        `INSERT INTO wallet_transactions
           (id, user_id, tx_type, amount_toman, balance_after, description, reference_type, reference_id, idempotency_key)
         VALUES ($1, $2, 'debit', $3, $4, $5, 'order', $6, $7)`,
        [
          generateId(),
          userId,
          totals.walletUsedToman,
          nextBalance,
          `پرداخت بخشی از سفارش ${orderNumber}`,
          orderId,
          `order_wallet_debit:${orderId}`,
        ]
      );
    }

    return {
      ok: true,
      status: 201,
      orderId,
      orderNumber,
      totalPayableToman: totals.totalPayableToman,
      paymentStatus: initialPaymentStatus,
    };
  });
}

export async function cancelPendingOrder(
  userId: string,
  orderRef: string
): Promise<{ ok: boolean; status: number; message: string }> {
  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      order_number: string;
      status: string;
      payment_status: string;
      wallet_used_toman: string;
      coupon_code: string | null;
    }>(
      `SELECT id, order_number, status, payment_status, wallet_used_toman, coupon_code
       FROM orders
       WHERE user_id = $1 AND (id = $2 OR order_number = $2)
       LIMIT 1
       FOR UPDATE`,
      [userId, orderRef.trim()]
    );

    if (!res.rowCount || res.rowCount === 0) {
      return { ok: false, status: 404, message: 'سفارش یافت نشد.' };
    }
    const order = res.rows[0];
    if (order.status !== 'pending' || order.payment_status === 'paid') {
      return { ok: false, status: 409, message: 'فقط سفارش‌های در انتظار پرداخت قابل لغو هستند.' };
    }

    await client.query(
      `UPDATE orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [order.id]
    );

    // Restore managed stock quantities
    const items = await client.query<{ product_id: string | null; quantity: number }>(
      'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
      [order.id]
    );
    for (const item of items.rows) {
      if (!item.product_id) continue;
      await client.query(
        `UPDATE products
         SET stock_qty = CASE WHEN stock_qty IS NOT NULL THEN stock_qty + $2 ELSE NULL END,
             stock_status = CASE WHEN stock_qty IS NOT NULL AND stock_qty + $2 > 0 THEN 'instock' ELSE stock_status END,
             updated_at = NOW()
         WHERE id = $1`,
        [item.product_id, item.quantity]
      );
    }

    if (order.coupon_code) {
      await client.query(
        'UPDATE coupons SET usage_count = GREATEST(0, usage_count - 1) WHERE UPPER(code) = UPPER($1)',
        [order.coupon_code]
      );
    }

    const walletRefund = Number(order.wallet_used_toman || 0);
    if (walletRefund > 0) {
      await client.query(
        'INSERT INTO wallet_accounts (user_id, balance_toman) VALUES ($1, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      const wRes = await client.query<{ balance_toman: string }>(
        'SELECT balance_toman FROM wallet_accounts WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const nextBalance = Number(wRes.rows[0]?.balance_toman || 0) + walletRefund;
      const refundInsert = await client.query(
        `INSERT INTO wallet_transactions
           (id, user_id, tx_type, amount_toman, balance_after, description, reference_type, reference_id, idempotency_key)
         VALUES ($1, $2, 'refund', $3, $4, $5, 'order_cancel', $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          generateId(),
          userId,
          walletRefund,
          nextBalance,
          `بازگشت مبلغ کیف پول بابت لغو سفارش ${order.order_number}`,
          order.id,
          `order_wallet_refund:${order.id}`,
        ]
      );
      if (refundInsert.rowCount && refundInsert.rowCount > 0) {
        await client.query(
          'UPDATE wallet_accounts SET balance_toman = $2, updated_at = NOW() WHERE user_id = $1',
          [userId, nextBalance]
        );
      }
    }

    return { ok: true, status: 200, message: 'سفارش لغو شد و موجودی کالا/کیف پول بازگردانده شد.' };
  });
}

export async function getOrderTrackingForUser(
  userId: string,
  orderRef: string
): Promise<{
  ok: boolean;
  status: number;
  tracking?: {
    active: boolean;
    missionStatus?: string;
    courierName?: string;
    courierPhone?: string;
    lat?: number;
    lng?: number;
    heading?: number;
    speed?: number;
    updatedAt?: string;
  };
  message?: string;
}> {
  const res = await query<{
    order_status: string;
    mission_status: string | null;
    courier_name: string | null;
    courier_phone: string | null;
    last_lat: number | null;
    last_lng: number | null;
    last_heading: number | null;
    last_speed: number | null;
    last_seen_at: Date | null;
  }>(
    `SELECT o.status AS order_status,
            m.status AS mission_status,
            c.full_name AS courier_name,
            c.phone AS courier_phone,
            c.last_lat, c.last_lng, c.last_heading, c.last_speed, c.last_seen_at
     FROM orders o
     LEFT JOIN courier_missions m ON m.order_id = o.id
     LEFT JOIN courier_users c ON c.id = m.courier_id
     WHERE o.user_id = $1 AND (o.id = $2 OR o.order_number = $2)
     LIMIT 1`,
    [userId, orderRef.trim()]
  );

  if (!res.rowCount || res.rowCount === 0) {
    return { ok: false, status: 404, message: 'سفارش یافت نشد.' };
  }
  const row = res.rows[0];
  const isLive = row.mission_status === 'departed' && row.last_lat !== null && row.last_lng !== null;
  return {
    ok: true,
    status: 200,
    tracking: {
      active: isLive,
      missionStatus: row.mission_status || undefined,
      courierName: row.courier_name || undefined,
      courierPhone: row.courier_phone || undefined,
      lat: isLive ? Number(row.last_lat) : undefined,
      lng: isLive ? Number(row.last_lng) : undefined,
      heading: isLive && row.last_heading !== null ? Number(row.last_heading) : undefined,
      speed: isLive && row.last_speed !== null ? Number(row.last_speed) : undefined,
      updatedAt: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : undefined,
    },
  };
}
