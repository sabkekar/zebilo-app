import crypto from 'node:crypto';
import { generateId } from '../core/crypto.ts';
import { withTransaction } from '../db/client.ts';

export interface OkalaSyncItemInput {
  sku: string;
  priceToman: number;
  salePriceToman?: number | null;
  stockQty?: number | null;
  stockStatus?: 'instock' | 'outofstock' | 'onbackorder';
}

export function verifyConstantTimeApiKey(
  provided: string | undefined,
  expectedEnvKey: string | undefined
): boolean {
  const expected = String(expectedEnvKey || '').trim();
  const actual = String(provided || '').trim();
  if (!expected || !actual) return false;
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeOkalaSyncItem(raw: OkalaSyncItemInput): OkalaSyncItemInput | null {
  const sku = String(raw.sku || '').trim().slice(0, 100);
  if (!sku) return null;
  const priceToman = Math.trunc(Number(raw.priceToman));
  if (!Number.isFinite(priceToman) || priceToman < 0 || priceToman > 500_000_000) return null;

  let salePriceToman: number | null | undefined = undefined;
  if (raw.salePriceToman === null) {
    salePriceToman = null;
  } else if (raw.salePriceToman !== undefined) {
    const s = Math.trunc(Number(raw.salePriceToman));
    if (Number.isFinite(s) && s >= 0 && s < priceToman) salePriceToman = s;
    else salePriceToman = null;
  }

  let stockQty: number | null | undefined = undefined;
  if (raw.stockQty === null) {
    stockQty = null;
  } else if (raw.stockQty !== undefined) {
    const q = Math.trunc(Number(raw.stockQty));
    if (Number.isFinite(q) && q >= 0 && q <= 100_000) stockQty = q;
  }

  const stockStatus =
    raw.stockStatus === 'outofstock' || raw.stockStatus === 'onbackorder' || raw.stockStatus === 'instock'
      ? raw.stockStatus
      : stockQty === 0
        ? 'outofstock'
        : stockQty !== undefined && stockQty !== null && stockQty > 0
          ? 'instock'
          : undefined;

  return { sku, priceToman, salePriceToman, stockQty, stockStatus };
}

export async function applyOkalaBatchSync(
  rawItems: OkalaSyncItemInput[]
): Promise<{
  ok: true;
  totalReceived: number;
  updated: number;
  notFound: number;
  skipped: number;
}> {
  let updated = 0;
  let notFound = 0;
  let skipped = 0;

  await withTransaction(async (client) => {
    for (const raw of rawItems) {
      const item = sanitizeOkalaSyncItem(raw);
      if (!item) {
        skipped++;
        continue;
      }

      const existing = await client.query<{
        id: string;
        stock_qty: number | null;
      }>('SELECT id, stock_qty FROM products WHERE sku = $1 LIMIT 1 FOR UPDATE', [item.sku]);

      if (!existing.rowCount || existing.rowCount === 0) {
        notFound++;
        continue;
      }

      const prod = existing.rows[0];
      const sets: string[] = ['price_toman = $2', 'source_updated_at = NOW()', 'updated_at = NOW()'];
      const vals: unknown[] = [prod.id, item.priceToman];

      if (item.salePriceToman !== undefined) {
        vals.push(item.salePriceToman);
        sets.push(`sale_price_toman = $${vals.length}`);
      }
      if (item.stockQty !== undefined) {
        vals.push(item.stockQty);
        sets.push(`stock_qty = $${vals.length}`);
      }
      if (item.stockStatus !== undefined) {
        vals.push(item.stockStatus);
        sets.push(`stock_status = $${vals.length}`);
      }

      await client.query(`UPDATE products SET ${sets.join(', ')} WHERE id = $1`, vals);

      if (
        item.stockQty !== undefined &&
        item.stockQty !== null &&
        prod.stock_qty !== null &&
        item.stockQty !== prod.stock_qty
      ) {
        await client.query(
          `INSERT INTO inventory_movements (id, product_id, delta_qty, reason, reference_id)
           VALUES ($1, $2, $3, 'okala_sync', $4)`,
          [generateId(), prod.id, item.stockQty - prod.stock_qty, item.sku]
        );
      }
      updated++;
    }
  });

  return {
    ok: true,
    totalReceived: rawItems.length,
    updated,
    notFound,
    skipped,
  };
}
