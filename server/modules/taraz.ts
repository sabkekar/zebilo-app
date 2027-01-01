import { generateId } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

export const ALLOWED_TARAZ_ORDER_STATUSES = [
  'pending',
  'processing',
  'preparing',
  'on_the_way',
  'completed',
  'cancelled',
  'failed',
  'refunded',
] as const;

export type TarazOrderStatus = (typeof ALLOWED_TARAZ_ORDER_STATUSES)[number];

export function isAllowedTarazOrderStatus(raw: string): raw is TarazOrderStatus {
  return (ALLOWED_TARAZ_ORDER_STATUSES as readonly string[]).includes(raw);
}

export async function getTarazOverview() {
  const [ordersRes, revenueRes, lowStockRes, customersRes, ticketsRes] = await Promise.all([
    query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('pending', 'processing', 'preparing', 'on_the_way')`
    ),
    query<{ total: string }>(
      `SELECT COALESCE(SUM(total_payable_toman + wallet_used_toman), 0) AS total
       FROM orders
       WHERE payment_status = 'paid' AND created_at >= NOW() - INTERVAL '30 days'`
    ),
    query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM products
       WHERE is_active = TRUE AND (stock_status = 'outofstock' OR (stock_qty IS NOT NULL AND stock_qty <= 5))`
    ),
    query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'`),
    query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM support_tickets WHERE status = 'open'`),
  ]);

  return {
    ok: true,
    activeOrders: Number(ordersRes.rows[0]?.cnt || 0),
    revenueLast30DaysToman: Number(revenueRes.rows[0]?.total || 0),
    lowStockProducts: Number(lowStockRes.rows[0]?.cnt || 0),
    totalCustomers: Number(customersRes.rows[0]?.cnt || 0),
    openTickets: Number(ticketsRes.rows[0]?.cnt || 0),
  };
}

export async function listTarazOrders(statusFilter?: string, limit = 80) {
  const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit || 80)));
  const values: unknown[] = [];
  let whereSql = '';
  if (statusFilter && isAllowedTarazOrderStatus(statusFilter)) {
    values.push(statusFilter);
    whereSql = 'WHERE status = $1';
  }
  values.push(safeLimit);
  const res = await query(
    `SELECT id, order_number, customer_name, customer_phone, status, payment_status,
            shipping_method, delivery_slot, total_payable_toman, wallet_used_toman,
            subtotal_toman, discount_toman, delivery_fee_toman, created_at
     FROM orders
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${values.length}`,
    values
  );
  return res.rows;
}

export async function updateTarazOrderStatus(
  orderRef: string,
  nextStatus: TarazOrderStatus
): Promise<{ ok: boolean; status: number; message: string }> {
  const res = await query(
    `UPDATE orders SET status = $2, updated_at = NOW()
     WHERE id = $1 OR order_number = $1`,
    [orderRef.trim(), nextStatus]
  );
  if (!res.rowCount || res.rowCount === 0) {
    return { ok: false, status: 404, message: 'سفارش یافت نشد.' };
  }
  return { ok: true, status: 200, message: 'وضعیت سفارش به‌روزرسانی شد.' };
}

export async function listTarazInventory(limit = 200) {
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit || 200)));
  const res = await query(
    `SELECT id, sku, title, price_toman, sale_price_toman, stock_qty, stock_status, is_active, updated_at
     FROM products
     ORDER BY COALESCE(stock_qty, 999999) ASC, updated_at DESC
     LIMIT $1`,
    [safeLimit]
  );
  return res.rows;
}

export async function adjustTarazInventory(params: {
  productRef: string;
  deltaQty: number;
  reason: string;
}): Promise<{ ok: boolean; status: number; stockQty?: number; message: string }> {
  const delta = Math.trunc(params.deltaQty);
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 50_000) {
    return { ok: false, status: 400, message: 'مقدار تغییر موجودی نامعتبر است.' };
  }

  return withTransaction(async (client) => {
    const res = await client.query<{ id: string; stock_qty: number | null }>(
      `SELECT id, stock_qty FROM products WHERE id = $1 OR sku = $1 LIMIT 1 FOR UPDATE`,
      [params.productRef.trim()]
    );
    if (!res.rowCount || res.rowCount === 0) {
      return { ok: false, status: 404, message: 'محصول یافت نشد.' };
    }
    const prod = res.rows[0];
    const currentQty = Number(prod.stock_qty ?? 0);
    const nextQty = Math.max(0, currentQty + delta);

    await client.query(
      `UPDATE products
       SET stock_qty = $2,
           stock_status = CASE WHEN $2 <= 0 THEN 'outofstock' ELSE 'instock' END,
           updated_at = NOW()
       WHERE id = $1`,
      [prod.id, nextQty]
    );
    await client.query(
      `INSERT INTO inventory_movements (id, product_id, delta_qty, reason)
       VALUES ($1, $2, $3, $4)`,
      [generateId(), prod.id, nextQty - currentQty, params.reason.trim().slice(0, 80) || 'taraz_adjust']
    );
    return { ok: true, status: 200, stockQty: nextQty, message: 'موجودی به‌روزرسانی شد.' };
  });
}

export async function getTarazFinanceSummary() {
  const res = await query<{ entry_kind: string; total: string }>(
    `SELECT entry_kind, COALESCE(SUM(amount_toman), 0) AS total
     FROM finance_entries
     GROUP BY entry_kind`
  );
  const totals: Record<string, number> = { income: 0, expense: 0, purchase: 0, refund: 0 };
  for (const row of res.rows) {
    totals[row.entry_kind] = Number(row.total || 0);
  }
  const netToman = totals.income - totals.expense - totals.purchase - totals.refund;
  return { ok: true, ...totals, netToman };
}

export async function createTarazFinanceEntry(input: {
  entryKind: 'income' | 'expense' | 'purchase' | 'refund';
  amountToman: number;
  title: string;
  meta?: Record<string, unknown>;
}) {
  const id = generateId();
  await query(
    `INSERT INTO finance_entries (id, entry_kind, amount_toman, title, meta)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      id,
      input.entryKind,
      Math.max(0, Math.trunc(input.amountToman)),
      input.title.trim().slice(0, 200),
      JSON.stringify(input.meta || {}),
    ]
  );
  return { ok: true, id };
}

export async function listTarazTasks() {
  const res = await query(
    `SELECT id, title, status, priority, due_at, notes, created_at, updated_at
     FROM taraz_tasks
     ORDER BY created_at DESC
     LIMIT 100`
  );
  return res.rows;
}

export async function createTarazTask(input: {
  title: string;
  priority?: string;
  notes?: string;
}) {
  const id = generateId();
  await query(
    `INSERT INTO taraz_tasks (id, title, priority, notes)
     VALUES ($1, $2, $3, $4)`,
    [id, input.title.trim().slice(0, 200), (input.priority || 'normal').slice(0, 16), (input.notes || '').slice(0, 1000)]
  );
  return { ok: true, id };
}

export async function updateTarazTaskStatus(
  id: string,
  status: 'todo' | 'in_progress' | 'done'
): Promise<boolean> {
  const res = await query(
    'UPDATE taraz_tasks SET status = $2, updated_at = NOW() WHERE id = $1',
    [id.trim(), status]
  );
  return Boolean(res.rowCount && res.rowCount > 0);
}
