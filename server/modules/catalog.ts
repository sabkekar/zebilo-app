import {
  computeProductReviewSummary,
  formatPersianDateLabel,
  validateProductReviewInput,
  type AppCategory,
  type AppProduct,
  type CategoryId,
  type FaqItem,
  type ProductReview,
  type ProductReviewSummary,
} from '../../src/lib/storeLogic.ts';
import { generateId } from '../core/crypto.ts';
import { query } from '../db/client.ts';

const ALLOWED_VISUAL_KEYS = new Set<CategoryId>([
  'dairy',
  'fruits',
  'protein',
  'beverages',
  'bread',
  'snacks',
  'personal',
  'cleaning',
  'canned',
  'baby',
  'nuts',
  'pets',
]);

const PRODUCT_SORT_SQL: Record<string, string> = {
  newest: 'p.created_at DESC',
  price_asc: 'COALESCE(p.sale_price_toman, p.price_toman) ASC',
  price_desc: 'COALESCE(p.sale_price_toman, p.price_toman) DESC',
  discount: 'CASE WHEN p.sale_price_toman IS NOT NULL AND p.price_toman > 0 THEN (p.price_toman - p.sale_price_toman)::numeric / p.price_toman ELSE 0 END DESC',
  title: 'p.title ASC',
};

export function resolveSafeSortSql(sortRaw: string | undefined): string {
  const key = String(sortRaw || 'newest').trim().toLowerCase();
  return PRODUCT_SORT_SQL[key] || PRODUCT_SORT_SQL.newest;
}

function resolveVisualKey(slug: string): CategoryId {
  const lower = slug.toLowerCase();
  if (ALLOWED_VISUAL_KEYS.has(lower as CategoryId)) return lower as CategoryId;
  if (lower.includes('milk') || lower.includes('dairy') || lower.includes('لبنی')) return 'dairy';
  if (lower.includes('fruit') || lower.includes('veg') || lower.includes('میوه')) return 'fruits';
  if (lower.includes('meat') || lower.includes('protein') || lower.includes('پروتئ')) return 'protein';
  if (lower.includes('drink') || lower.includes('bev') || lower.includes('نوشید')) return 'beverages';
  if (lower.includes('bread') || lower.includes('bake') || lower.includes('نان')) return 'bread';
  if (lower.includes('snack') || lower.includes('تنقل')) return 'snacks';
  if (lower.includes('clean') || lower.includes('شوینده')) return 'cleaning';
  if (lower.includes('baby') || lower.includes('کودک')) return 'baby';
  if (lower.includes('nut') || lower.includes('آجیل')) return 'nuts';
  if (lower.includes('pet') || lower.includes('حیوان')) return 'pets';
  if (lower.includes('can') || lower.includes('کنسرو')) return 'canned';
  return 'personal';
}

interface RawCategoryRow {
  id: string;
  wp_id: number | null;
  slug: string;
  name: string;
  parent_id: string | null;
  image_url: string;
  product_count: string;
}

interface RawProductRow {
  id: string;
  wp_id: number | null;
  sku: string | null;
  slug: string;
  title: string;
  brand: string;
  description: string;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  image_url: string;
  gallery: string[] | null;
  price_toman: string;
  sale_price_toman: string | null;
  stock_qty: number | null;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  unit_label: string;
  metadata: Record<string, unknown> | null;
  avg_rating: string | null;
  review_count: string | null;
}

function stableNumericId(id: string, wpId: number | null): number {
  if (wpId && Number.isFinite(wpId) && wpId > 0) return wpId;
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

function mapProductRow(row: RawProductRow): AppProduct {
  const numericId = stableNumericId(row.id, row.wp_id);
  const regular = Number(row.price_toman || 0);
  const sale = row.sale_price_toman !== null ? Number(row.sale_price_toman) : null;
  const hasDiscount = sale !== null && sale >= 0 && sale < regular;
  const price = hasDiscount ? sale! : regular;
  const discountPercent =
    hasDiscount && regular > 0 ? Math.round(((regular - sale!) / regular) * 100) : undefined;
  const gallery = Array.isArray(row.gallery) ? row.gallery.filter((g) => typeof g === 'string') : [];
  const meta = row.metadata || {};
  const categorySlug = row.category_slug || row.category_id || 'canned';
  const stockQuantity = typeof row.stock_qty === 'number' ? row.stock_qty : row.stock_status === 'instock' ? 99 : 0;

  return {
    id: numericId,
    wpProductId: row.wp_id ?? undefined,
    sku: row.sku ?? undefined,
    name: row.title,
    subtitle: row.unit_label || String(meta.subtitle || ''),
    categoryId: categorySlug,
    categoryName: row.category_name || 'عمومی',
    price,
    originalPrice: hasDiscount ? regular : undefined,
    discountPercent,
    rating: row.avg_rating ? Number(Number(row.avg_rating).toFixed(1)) : 0,
    reviewCount: Number(row.review_count || 0),
    salesCount: Number(meta.salesCount || 0),
    inStock: row.stock_status === 'instock' && (row.stock_qty === null || row.stock_qty > 0),
    stockQuantity,
    image: row.image_url || gallery[0] || undefined,
    thumbnail: row.image_url || gallery[0] || undefined,
    images: gallery.length > 0 ? gallery : row.image_url ? [row.image_url] : [],
    visualKey: resolveVisualKey(categorySlug),
    description: row.description || '',
    specs: {
      brand: row.brand || String(meta.brand || ''),
      productType: String(meta.productType || ''),
      weight: row.unit_label || String(meta.weight || ''),
      origin: String(meta.origin || 'ایران'),
      expiry: String(meta.expiry || ''),
      storage: String(meta.storage || ''),
    },
    isRecommended: Boolean(meta.isRecommended),
  };
}

export async function getCatalogSnapshot(): Promise<{
  ok: true;
  source: 'postgres';
  categories: AppCategory[];
  products: AppProduct[];
  totalProducts: number;
}> {
  const catRes = await query<RawCategoryRow>(
    `SELECT c.id, c.wp_id, c.slug, c.name, c.parent_id, c.image_url,
            COUNT(p.id) FILTER (WHERE p.is_active = TRUE) AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     WHERE c.is_active = TRUE
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );

  const categories: AppCategory[] = catRes.rows.map((r) => ({
    id: r.slug,
    slug: r.slug,
    name: r.name,
    productCount: Number(r.product_count || 0),
    wpCategoryId: r.wp_id ?? undefined,
    visualKey: resolveVisualKey(r.slug),
    image: r.image_url || undefined,
  }));

  const prodRes = await query<RawProductRow>(
    `SELECT p.id, p.wp_id, p.sku, p.slug, p.title, p.brand, p.description,
            p.category_id, c.slug AS category_slug, c.name AS category_name,
            p.image_url, p.gallery, p.price_toman, p.sale_price_toman,
            p.stock_qty, p.stock_status, p.unit_label, p.metadata,
            (SELECT AVG(r.rating) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS avg_rating,
            (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS review_count
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_active = TRUE
     ORDER BY p.created_at DESC
     LIMIT 500`
  );

  const products = prodRes.rows.map(mapProductRow);
  return {
    ok: true,
    source: 'postgres',
    categories,
    products,
    totalProducts: products.length,
  };
}

export async function searchProducts(params: {
  q?: string;
  category?: string;
  inStockOnly?: boolean;
  sort?: string;
  page?: number;
  perPage?: number;
}): Promise<{
  ok: true;
  products: AppProduct[];
  page: number;
  perPage: number;
  total: number;
}> {
  const page = Math.max(1, Math.trunc(params.page || 1));
  const perPage = Math.max(1, Math.min(100, Math.trunc(params.perPage || 24)));
  const offset = (page - 1) * perPage;
  const where: string[] = ['p.is_active = TRUE'];
  const values: unknown[] = [];

  if (params.q && params.q.trim().length > 0) {
    values.push(`%${params.q.trim()}%`);
    where.push(`(p.title ILIKE $${values.length} OR p.brand ILIKE $${values.length} OR COALESCE(p.sku, '') ILIKE $${values.length})`);
  }

  if (params.category && params.category.trim().length > 0 && params.category !== 'all') {
    values.push(params.category.trim());
    where.push(`(c.slug = $${values.length} OR p.category_id = $${values.length})`);
  }

  if (params.inStockOnly) {
    where.push(`p.stock_status = 'instock' AND (p.stock_qty IS NULL OR p.stock_qty > 0)`);
  }

  const whereSql = where.join(' AND ');
  const sortSql = resolveSafeSortSql(params.sort);

  const countRes = await query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${whereSql}`,
    values
  );

  const dataValues = [...values, perPage, offset];
  const res = await query<RawProductRow>(
    `SELECT p.id, p.wp_id, p.sku, p.slug, p.title, p.brand, p.description,
            p.category_id, c.slug AS category_slug, c.name AS category_name,
            p.image_url, p.gallery, p.price_toman, p.sale_price_toman,
            p.stock_qty, p.stock_status, p.unit_label, p.metadata,
            (SELECT AVG(r.rating) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS avg_rating,
            (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 'approved') AS review_count
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${whereSql}
     ORDER BY ${sortSql}
     LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
    dataValues
  );

  return {
    ok: true,
    products: res.rows.map(mapProductRow),
    page,
    perPage,
    total: Number(countRes.rows[0]?.cnt || 0),
  };
}

export async function listActiveFaqs(): Promise<FaqItem[]> {
  const res = await query<{
    id: string;
    question: string;
    answer: string;
    sort_order: number;
  }>(
    `SELECT id, question, answer, sort_order
     FROM faqs
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, created_at ASC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    question: r.question,
    answer: r.answer,
    sortOrder: r.sort_order,
  }));
}

async function resolveProductInternalId(rawId: string): Promise<{ id: string; numericId: number } | null> {
  const clean = rawId.trim();
  const asNum = /^\d+$/.test(clean) ? Number.parseInt(clean, 10) : null;
  const res = await query<{ id: string; wp_id: number | null }>(
    `SELECT id, wp_id FROM products
     WHERE id = $1 OR sku = $1 OR ($2::int IS NOT NULL AND wp_id = $2::int)
     LIMIT 1`,
    [clean, asNum]
  );
  if (!res.rowCount || res.rowCount === 0) return null;
  return {
    id: res.rows[0].id,
    numericId: stableNumericId(res.rows[0].id, res.rows[0].wp_id),
  };
}

export async function getProductReviewsById(rawProductId: string): Promise<{
  ok: boolean;
  reviews: ProductReview[];
  summary: ProductReviewSummary;
}> {
  const target = await resolveProductInternalId(rawProductId);
  if (!target) {
    return {
      ok: true,
      reviews: [],
      summary: computeProductReviewSummary([]),
    };
  }

  const res = await query<{
    id: string;
    author_name: string;
    rating: number;
    comment: string;
    created_at: Date;
  }>(
    `SELECT id, author_name, rating, comment, created_at
     FROM product_reviews
     WHERE product_id = $1 AND status = 'approved'
     ORDER BY created_at DESC
     LIMIT 100`,
    [target.id]
  );

  const reviews: ProductReview[] = res.rows.map((r) => ({
    id: r.id,
    productId: target.numericId,
    reviewerName: r.author_name,
    rating: Number(r.rating),
    comment: r.comment,
    verified: true,
    createdAtIso: new Date(r.created_at).toISOString(),
    createdAtLabel: formatPersianDateLabel(new Date(r.created_at).toISOString()),
  }));

  return {
    ok: true,
    reviews,
    summary: computeProductReviewSummary(reviews),
  };
}

export async function submitProductReview(params: {
  rawProductId: string;
  userId?: string | null;
  reviewerName: string;
  rating: number;
  comment: string;
}): Promise<{ ok: boolean; status: number; message: string; reviewId?: string }> {
  const validation = validateProductReviewInput({
    rating: params.rating,
    comment: params.comment,
  });
  if (!validation.ok) {
    return { ok: false, status: 400, message: validation.message || 'اطلاعات نظر معتبر نیست.' };
  }
  const cleanName = params.reviewerName.trim().slice(0, 120);
  if (cleanName.length < 2) {
    return { ok: false, status: 400, message: 'نام نویسنده نظر باید حداقل ۲ کاراکتر باشد.' };
  }
  const target = await resolveProductInternalId(params.rawProductId);
  if (!target) {
    return { ok: false, status: 404, message: 'محصول مورد نظر یافت نشد.' };
  }
  const reviewId = generateId();
  await query(
    `INSERT INTO product_reviews (id, product_id, user_id, author_name, rating, comment, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending')`,
    [
      reviewId,
      target.id,
      params.userId ?? null,
      cleanName,
      validation.rating,
      validation.comment.slice(0, 2000),
    ]
  );
  return {
    ok: true,
    status: 201,
    reviewId,
    message: 'نظر شما ثبت شد و پس از تایید نمایش داده می‌شود.',
  };
}

export async function createProductRequest(params: {
  userId?: string | null;
  phone?: string;
  customerName?: string;
  queryText: string;
}): Promise<{ ok: boolean; id: string; message: string }> {
  const id = generateId();
  await query(
    `INSERT INTO product_requests (id, user_id, phone, customer_name, query_text)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      id,
      params.userId ?? null,
      (params.phone || '').slice(0, 20),
      (params.customerName || '').slice(0, 120),
      params.queryText.trim().slice(0, 255),
    ]
  );
  return {
    ok: true,
    id,
    message: 'درخواست محصول شما با موفقیت ثبت شد.',
  };
}
