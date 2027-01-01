/**
 * One-time idempotent WordPress/WooCommerce -> PostgreSQL migration script.
 *
 * Dry-run preview (default, writes nothing):
 *   npm run migrate:wp
 *
 * Apply into PostgreSQL:
 *   npm run migrate:wp -- --apply
 *
 * Required env vars:
 *   WP_SITE_URL, WC_CONSUMER_KEY, WC_CONSUMER_SECRET, and DATABASE_URL (or PG*)
 */
import 'dotenv/config';
import { generateId } from '../server/core/crypto.ts';
import { closePool, withTransaction } from '../server/db/client.ts';

const applyMode = process.argv.includes('--apply');
const siteUrl = (process.env.WP_SITE_URL || '').trim().replace(/\/+$/, '');
const ck = (process.env.WC_CONSUMER_KEY || '').trim();
const cs = (process.env.WC_CONSUMER_SECRET || '').trim();

if (!siteUrl || !/^https?:\/\//i.test(siteUrl) || !ck || !cs) {
  console.error('[migrate:wp] Missing WP_SITE_URL, WC_CONSUMER_KEY, or WC_CONSUMER_SECRET.');
  process.exit(1);
}

const authHeader = 'Basic ' + Buffer.from(`${ck}:${cs}`).toString('base64');

async function fetchAllWooPages(endpoint) {
  const out = [];
  for (let page = 1; page <= 50; page++) {
    const url = `${siteUrl}/wp-json/wc/v3/${endpoint}?per_page=100&page=${page}`;
    const res = await fetch(url, {
      headers: { Authorization: authHeader, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`WooCommerce HTTP ${res.status} on ${endpoint} page ${page}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

function toIntToman(raw) {
  const num = Number(String(raw || '').replace(/[^\d.]/g, ''));
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

async function run() {
  console.log(`[migrate:wp] Fetching categories & products from ${siteUrl}...`);
  const categories = await fetchAllWooPages('products/categories');
  const products = await fetchAllWooPages('products');
  console.log(
    `[migrate:wp] Found ${categories.length} categories and ${products.length} products (mode: ${applyMode ? 'APPLY' : 'DRY-RUN'}).`
  );

  if (!applyMode) {
    console.log('[migrate:wp] Dry-run complete. Re-run with `-- --apply` to write into PostgreSQL.');
    return;
  }

  await withTransaction(async (client) => {
    const wpCatToId = new Map();
    for (const c of categories) {
      const slug = String(c.slug || `cat-${c.id}`).trim().slice(0, 120);
      const id = generateId();
      const res = await client.query(
        `INSERT INTO categories (id, wp_id, slug, name, image_url, is_active, updated_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, NOW())
         ON CONFLICT (wp_id) DO UPDATE SET
           slug = EXCLUDED.slug,
           name = EXCLUDED.name,
           image_url = EXCLUDED.image_url,
           updated_at = NOW()
         RETURNING id`,
        [id, Number(c.id), slug, String(c.name || slug).slice(0, 160), String(c.image?.src || '')]
      );
      wpCatToId.set(Number(c.id), res.rows[0].id);
    }

    for (const p of products) {
      const wpId = Number(p.id);
      const slug = String(p.slug || `prod-${wpId}`).trim().slice(0, 180);
      const sku = p.sku ? String(p.sku).trim().slice(0, 100) : null;
      const regular = toIntToman(p.regular_price || p.price);
      const saleRaw = p.sale_price ? toIntToman(p.sale_price) : null;
      const sale = saleRaw !== null && saleRaw < regular ? saleRaw : null;
      const firstCatWpId = Array.isArray(p.categories) && p.categories[0] ? Number(p.categories[0].id) : null;
      const categoryId = firstCatWpId ? wpCatToId.get(firstCatWpId) ?? null : null;
      const gallery = Array.isArray(p.images) ? p.images.map((img) => String(img?.src || '')).filter(Boolean) : [];
      const stockQty = p.manage_stock && typeof p.stock_quantity === 'number' ? Math.max(0, Math.trunc(p.stock_quantity)) : null;
      const stockStatus =
        p.stock_status === 'outofstock' || p.stock_status === 'onbackorder'
          ? p.stock_status
          : 'instock';

      await client.query(
        `INSERT INTO products (
           id, wp_id, sku, slug, title, description, category_id,
           image_url, gallery, price_toman, sale_price_toman,
           stock_qty, stock_status, is_active, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, NOW())
         ON CONFLICT (wp_id) DO UPDATE SET
           sku = EXCLUDED.sku,
           slug = EXCLUDED.slug,
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           category_id = EXCLUDED.category_id,
           image_url = EXCLUDED.image_url,
           gallery = EXCLUDED.gallery,
           price_toman = EXCLUDED.price_toman,
           sale_price_toman = EXCLUDED.sale_price_toman,
           stock_qty = EXCLUDED.stock_qty,
           stock_status = EXCLUDED.stock_status,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()`,
        [
          generateId(),
          wpId,
          sku,
          slug,
          String(p.name || slug).slice(0, 255),
          String(p.description || ''),
          categoryId,
          gallery[0] || '',
          JSON.stringify(gallery),
          regular,
          sale,
          stockQty,
          stockStatus,
          p.status === 'publish',
        ]
      );
    }
  });

  console.log('[migrate:wp] Migration applied successfully.');
}

run()
  .catch((err) => {
    console.error('[migrate:wp] Error:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
