import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_REMOTE_CONFIG,
} from './src/data/seedCatalog.ts';
import {
  buildWooOrderPayload,
  calculateCartSummary,
  getPaymentMethodTitle,
  isValidWooCategory,
  mapWooCategoryToAppCategory,
  mapWooOrderToAppOrder,
  mapWooProductToAppProduct,
  normalizeIranPhone,
  toPersianDigits,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type DeliverySlot,
  type PaymentMethodId,
  type ShippingMethodId,
  type WooCategoryRaw,
  type WooOrderRaw,
  type WooProductRaw,
  type WordPressConfigStatus,
  type ZabiloRemoteConfig,
} from './src/lib/storeLogic.ts';

interface InternalWpConfig {
  siteUrl: string;
  consumerKey: string;
  consumerSecret: string;
  mode: 'live' | 'demo';
  lastSyncAt?: string;
  lastError?: string;
}

interface ProductRequestEntry {
  id: string;
  query: string;
  phone?: string;
  createdAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.zabilo-data');
const CONFIG_FILE = path.join(DATA_DIR, 'wp-config.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'product-requests.json');

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // Fallback to in-memory only if filesystem is read-only
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore parse error and use fallback
  }
  return fallback;
}

function writeJsonSafe(filePath: string, value: unknown) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

function sanitizeSiteUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '****';
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

const envSiteUrl = process.env.WP_SITE_URL && process.env.WP_SITE_URL !== 'https://example.com'
  ? sanitizeSiteUrl(process.env.WP_SITE_URL)
  : '';
const envCk =
  process.env.WC_CONSUMER_KEY && process.env.WC_CONSUMER_KEY !== 'ck_your_woocommerce_consumer_key'
    ? process.env.WC_CONSUMER_KEY.trim()
    : '';
const envCs =
  process.env.WC_CONSUMER_SECRET &&
  process.env.WC_CONSUMER_SECRET !== 'cs_your_woocommerce_consumer_secret'
    ? process.env.WC_CONSUMER_SECRET.trim()
    : '';

let wpConfig: InternalWpConfig = readJsonSafe<InternalWpConfig>(CONFIG_FILE, {
  siteUrl: envSiteUrl,
  consumerKey: envCk,
  consumerSecret: envCs,
  mode: envSiteUrl && envCk && envCs ? 'live' : 'demo',
});

let localOrders: AppOrder[] = readJsonSafe<AppOrder[]>(ORDERS_FILE, SEED_ORDERS);
let productRequests: ProductRequestEntry[] = readJsonSafe<ProductRequestEntry[]>(
  REQUESTS_FILE,
  []
);

function getPublicConfig(): WordPressConfigStatus {
  return {
    siteUrl: wpConfig.siteUrl,
    consumerKeyMasked: maskKey(wpConfig.consumerKey),
    hasSecret: Boolean(wpConfig.consumerSecret),
    mode: wpConfig.mode,
    lastSyncAt: wpConfig.lastSyncAt,
    lastError: wpConfig.lastError,
  };
}

function buildWooHeaders(ck: string, cs: string): Record<string, string> {
  const token = Buffer.from(`${ck}:${cs}`).toString('base64');
  return {
    Authorization: `Basic ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function fetchFromWoo<T>(
  endpoint: string,
  cfg: { siteUrl: string; consumerKey: string; consumerSecret: string },
  init?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const cleanUrl = sanitizeSiteUrl(cfg.siteUrl);
  if (!cleanUrl || !cleanUrl.startsWith('http')) {
    return {
      ok: false,
      status: 400,
      message: 'آدرس سایت وردپرسی معتبر نیست. لطفاً با http یا https وارد کنید.',
    };
  }
  const url = `${cleanUrl}/wp-json/wc/v3${endpoint}`;

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...buildWooHeaders(cfg.consumerKey, cfg.consumerSecret),
        ...(init?.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(9000),
    });

    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const apiMsg =
        parsed && typeof parsed === 'object' && 'message' in parsed
          ? String((parsed as { message: unknown }).message)
          : `خطای HTTP ${response.status}`;
      return {
        ok: false,
        status: response.status,
        message: apiMsg,
      };
    }

    return { ok: true, data: parsed as T };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'خطا در برقراری ارتباط با سایت وردپرسی';
    return {
      ok: false,
      status: 502,
      message: msg,
    };
  }
}

async function fetchRemoteConfigFromWp(): Promise<ZabiloRemoteConfig> {
  if (wpConfig.mode !== 'live' || !wpConfig.siteUrl) {
    return SEED_REMOTE_CONFIG;
  }

  const cleanUrl = sanitizeSiteUrl(wpConfig.siteUrl);
  if (!cleanUrl || !cleanUrl.startsWith('http')) {
    return SEED_REMOTE_CONFIG;
  }

  try {
    const response = await fetch(`${cleanUrl}/wp-json/zabilo/v1/config`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      return SEED_REMOTE_CONFIG;
    }
    const raw = (await response.json()) as Partial<ZabiloRemoteConfig>;
    return {
      ...SEED_REMOTE_CONFIG,
      ...raw,
      pluginDetected: Boolean(raw.pluginDetected ?? true),
      banners:
        Array.isArray(raw.banners) && raw.banners.length > 0
          ? raw.banners
          : SEED_REMOTE_CONFIG.banners,
      delivery: {
        ...SEED_REMOTE_CONFIG.delivery,
        ...(raw.delivery || {}),
        slots:
          Array.isArray(raw.delivery?.slots) && raw.delivery.slots.length > 0
            ? raw.delivery.slots
            : SEED_REMOTE_CONFIG.delivery.slots,
      },
    };
  } catch {
    return SEED_REMOTE_CONFIG;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: wpConfig.mode,
      hasWordPressConfig: Boolean(
        wpConfig.siteUrl && wpConfig.consumerKey && wpConfig.consumerSecret
      ),
    });
  });

  app.get('/api/wp/config', (_req, res) => {
    res.json(getPublicConfig());
  });

  app.post('/api/wp/test', async (req, res) => {
    const body = req.body as Partial<InternalWpConfig>;
    const siteUrl = sanitizeSiteUrl(body.siteUrl ?? wpConfig.siteUrl);
    const consumerKey = (body.consumerKey ?? wpConfig.consumerKey).trim();
    const consumerSecret = (body.consumerSecret ?? wpConfig.consumerSecret).trim();

    if (!siteUrl || !consumerKey || !consumerSecret) {
      res.status(400).json({
        ok: false,
        message: 'لطفاً آدرس سایت، Consumer Key و Consumer Secret ووکامرس را کامل وارد کنید.',
      });
      return;
    }

    const result = await fetchFromWoo<WooProductRaw[]>('/products?per_page=5', {
      siteUrl,
      consumerKey,
      consumerSecret,
    });

    if (!result.ok) {
      res.status(200).json({
        ok: false,
        status: result.status,
        message: `اتصال برقرار نشد: ${result.message}`,
      });
      return;
    }

    res.json({
      ok: true,
      productCountSample: Array.isArray(result.data) ? result.data.length : 0,
      message: `اتصال به ووکامرس با موفقیت برقرار شد (${toPersianDigits(
        Array.isArray(result.data) ? result.data.length : 0
      )} محصول نمونه دریافت شد).`,
    });
  });

  app.post('/api/wp/config', async (req, res) => {
    const body = req.body as Partial<InternalWpConfig>;
    const nextMode = body.mode === 'live' ? 'live' : 'demo';
    const nextSiteUrl =
      body.siteUrl !== undefined ? sanitizeSiteUrl(body.siteUrl) : wpConfig.siteUrl;
    const nextKey =
      body.consumerKey !== undefined && !body.consumerKey.includes('••••')
        ? body.consumerKey.trim()
        : wpConfig.consumerKey;
    const nextSecret =
      body.consumerSecret !== undefined && body.consumerSecret.trim() !== ''
        ? body.consumerSecret.trim()
        : wpConfig.consumerSecret;

    if (nextMode === 'live' && (!nextSiteUrl || !nextKey || !nextSecret)) {
      res.status(400).json({
        ok: false,
        message: 'برای فعال‌سازی حالت زنده، آدرس سایت و کلیدهای API ووکامرس الزامی است.',
      });
      return;
    }

    wpConfig = {
      siteUrl: nextSiteUrl,
      consumerKey: nextKey,
      consumerSecret: nextSecret,
      mode: nextMode,
      lastSyncAt: new Date().toISOString(),
      lastError: undefined,
    };
    writeJsonSafe(CONFIG_FILE, wpConfig);

    res.json({
      ok: true,
      config: getPublicConfig(),
    });
  });

  app.get('/api/store/catalog', async (req, res) => {
    const forceSync = req.query.sync === '1';

    if (
      wpConfig.mode === 'live' &&
      wpConfig.siteUrl &&
      wpConfig.consumerKey &&
      wpConfig.consumerSecret
    ) {
      const [prodRes, catRes] = await Promise.all([
        fetchFromWoo<WooProductRaw[]>('/products?per_page=50&status=publish', wpConfig),
        fetchFromWoo<WooCategoryRaw[]>(
          '/products/categories?per_page=30&hide_empty=false',
          wpConfig
        ),
      ]);

      if (prodRes.ok && Array.isArray(prodRes.data) && prodRes.data.length > 0) {
        const products: AppProduct[] = prodRes.data.map(mapWooProductToAppProduct);
        const categories: AppCategory[] =
          catRes.ok && Array.isArray(catRes.data) && catRes.data.length > 0
            ? catRes.data
                .filter(isValidWooCategory)
                .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
            : SEED_CATEGORIES;

        wpConfig.lastSyncAt = new Date().toISOString();
        wpConfig.lastError = undefined;
        writeJsonSafe(CONFIG_FILE, wpConfig);

        res.json({
          source: 'wordpress',
          syncedAt: wpConfig.lastSyncAt,
          products,
          categories,
        });
        return;
      }

      const errMsg = !prodRes.ok
        ? prodRes.message
        : 'محصول منتشرشده‌ای در سایت وردپرسی یافت نشد؛ کاتالوگ پیش‌فرض نمایش داده شد.';
      wpConfig.lastError = errMsg;
      writeJsonSafe(CONFIG_FILE, wpConfig);

      res.json({
        source: 'demo-fallback',
        warning: errMsg,
        syncedAt: new Date().toISOString(),
        products: SEED_PRODUCTS,
        categories: SEED_CATEGORIES,
      });
      return;
    }

    res.json({
      source: forceSync ? 'demo' : 'demo',
      syncedAt: wpConfig.lastSyncAt || new Date().toISOString(),
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
    });
  });

  app.get('/api/store/orders', async (_req, res) => {
    let mergedOrders = [...localOrders];
    let source: 'wordpress' | 'demo' = 'demo';
    let warning: string | undefined;

    if (
      wpConfig.mode === 'live' &&
      wpConfig.siteUrl &&
      wpConfig.consumerKey &&
      wpConfig.consumerSecret
    ) {
      const wcRes = await fetchFromWoo<WooOrderRaw[]>('/orders?per_page=25', wpConfig);
      if (wcRes.ok && Array.isArray(wcRes.data)) {
        const wpMapped = wcRes.data.map(mapWooOrderToAppOrder);
        const wpOrderIds = new Set(wpMapped.map((o) => o.wpOrderId));
        const localOnly = localOrders.filter(
          (o) => !o.wpOrderId || !wpOrderIds.has(o.wpOrderId)
        );
        mergedOrders = [...wpMapped, ...localOnly];
        source = 'wordpress';
      } else if (!wcRes.ok) {
        warning = wcRes.message;
      }
    }

    res.json({
      source,
      warning,
      orders: mergedOrders,
    });
  });

  app.post('/api/store/orders', async (req, res) => {
    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      address?: DeliveryAddress;
      deliverySlot?: DeliverySlot;
      shippingMethod?: ShippingMethodId;
      paymentMethod?: PaymentMethodId;
      customerNote?: string;
      couponCode?: string;
      items?: CartItem[];
    };

    if (!body.items || body.items.length === 0) {
      res.status(400).json({ ok: false, message: 'سبد خرید خالی است.' });
      return;
    }
    if (!body.address || !body.address.addressLine) {
      res.status(400).json({ ok: false, message: 'لطفاً آدرس ارسال را انتخاب کنید.' });
      return;
    }
    if (!body.deliverySlot) {
      res.status(400).json({ ok: false, message: 'لطفاً زمان ارسال را انتخاب کنید.' });
      return;
    }

    const couponObj: CouponInfo | null = body.couponCode
      ? SEED_COUPONS.find(
          (c) => c.code.toUpperCase() === body.couponCode?.trim().toUpperCase()
        ) ?? null
      : null;

    const remoteDelivery = await fetchRemoteConfigFromWp();
    const shippingMethod: ShippingMethodId = body.shippingMethod || 'standard';
    const expressExtraFee =
      shippingMethod === 'express' ? remoteDelivery.delivery.expressDeliveryFee : 0;
    const summary = calculateCartSummary(
      body.items,
      couponObj,
      (body.deliverySlot.extraFee ?? 0) + expressExtraFee,
      {
        freeShippingThreshold: remoteDelivery.delivery.freeShippingThreshold,
        standardDeliveryFee: remoteDelivery.delivery.standardDeliveryFee,
      }
    );

    const paymentMethod: PaymentMethodId = body.paymentMethod || 'online';
    const customerName = body.customerName?.trim() || 'احمد رضایی';
    const customerPhone = normalizeIranPhone(body.customerPhone || '09121234567');

    const wooPayload = buildWooOrderPayload({
      customerName,
      customerPhone,
      address: body.address,
      deliverySlot: body.deliverySlot,
      shippingMethod,
      paymentMethod,
      customerNote: body.customerNote,
      couponCode: couponObj?.code,
      items: body.items,
      shippingFee: summary.shippingFee,
      discountAmount: summary.discountAmount,
    });

    let wpOrderId: number | undefined;
    let wpSynced = false;
    let syncError: string | undefined;

    if (
      wpConfig.mode === 'live' &&
      wpConfig.siteUrl &&
      wpConfig.consumerKey &&
      wpConfig.consumerSecret
    ) {
      const wooRes = await fetchFromWoo<WooOrderRaw>('/orders', wpConfig, {
        method: 'POST',
        body: JSON.stringify(wooPayload),
      });

      if (wooRes.ok && wooRes.data?.id) {
        wpOrderId = wooRes.data.id;
        wpSynced = true;
      } else if (!wooRes.ok) {
        syncError = wooRes.message;
      }
    }

    const nextNumber = wpOrderId
      ? String(wpOrderId)
      : String(548763 + localOrders.length);

    let nowFa = 'امروز، هم‌اکنون';
    try {
      nowFa = new Intl.DateTimeFormat('fa-IR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
    } catch {
      nowFa = 'امروز';
    }

    const createdOrder: AppOrder = {
      id: `ord-${nextNumber}-${Date.now()}`,
      orderNumber: nextNumber,
      wpOrderId,
      wpSynced,
      syncError,
      createdAtLabel: nowFa,
      createdAtIso: new Date().toISOString(),
      status: 'processing',
      deliveryWindowLabel: `${body.deliverySlot.dayLabel}، ${body.deliverySlot.timeLabel}`,
      shippingMethod,
      paymentMethod,
      paymentMethodTitle: getPaymentMethodTitle(paymentMethod),
      addressLabel: body.address.label,
      addressLine: body.address.addressLine,
      customerName,
      customerPhone,
      customerNote: body.customerNote,
      couponCode: couponObj?.code,
      subtotal: summary.subtotal,
      shippingFee: summary.shippingFee,
      discountAmount: summary.discountAmount,
      totalAmount: summary.totalPayable,
      items: body.items.map((item) => ({
        productId: item.product.id,
        wpProductId: item.product.wpProductId,
        name: item.product.name,
        quantity: item.quantity,
        unitPrice: item.product.price,
        image: item.product.image,
        visualKey: item.product.visualKey,
      })),
    };

    localOrders = [createdOrder, ...localOrders];
    writeJsonSafe(ORDERS_FILE, localOrders);

    res.status(201).json({
      ok: true,
      order: createdOrder,
      wooPayloadPreview: wooPayload,
    });
  });

  app.post('/api/store/orders/:id/sync', async (req, res) => {
    const order = localOrders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ ok: false, message: 'سفارش یافت نشد.' });
      return;
    }

    if (
      wpConfig.mode !== 'live' ||
      !wpConfig.siteUrl ||
      !wpConfig.consumerKey ||
      !wpConfig.consumerSecret
    ) {
      res.status(400).json({
        ok: false,
        message: 'ابتدا در تنظیمات، اتصال زنده به سایت وردپرسی را فعال کنید.',
      });
      return;
    }

    const wooPayload = buildWooOrderPayload({
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      address: {
        id: 'sync',
        label: order.addressLabel,
        addressLine: order.addressLine,
        city: 'رامسر',
      },
      deliverySlot: {
        id: 'sync',
        dayLabel: order.deliveryWindowLabel,
        timeLabel: '',
      },
      paymentMethod: order.paymentMethod,
      customerNote: order.customerNote,
      couponCode: order.couponCode,
      items: order.items.map((it) => ({
        product: {
          id: it.productId,
          wpProductId: it.wpProductId,
          name: it.name,
          subtitle: '',
          categoryId: 'dairy',
          categoryName: 'فروشگاه',
          price: it.unitPrice,
          rating: 5,
          reviewCount: 0,
          salesCount: 0,
          inStock: true,
          stockQuantity: 10,
          visualKey: it.visualKey,
          description: '',
          specs: {
            brand: 'زبیلو',
            productType: '',
            weight: '',
            origin: 'ایران',
            expiry: '',
            storage: '',
          },
        },
        quantity: it.quantity,
      })),
      shippingFee: order.shippingFee,
      discountAmount: order.discountAmount,
    });

    const wooRes = await fetchFromWoo<WooOrderRaw>('/orders', wpConfig, {
      method: 'POST',
      body: JSON.stringify(wooPayload),
    });

    if (!wooRes.ok) {
      order.syncError = wooRes.message;
      writeJsonSafe(ORDERS_FILE, localOrders);
      res.status(502).json({ ok: false, message: wooRes.message, order });
      return;
    }

    order.wpOrderId = wooRes.data.id;
    order.wpSynced = true;
    order.syncError = undefined;
    writeJsonSafe(ORDERS_FILE, localOrders);

    res.json({ ok: true, order });
  });

  app.post('/api/store/coupons/validate', async (req, res) => {
    const code = String((req.body as { code?: string })?.code || '')
      .trim()
      .toUpperCase();
    if (!code) {
      res.status(400).json({ ok: false, message: 'لطفاً کد تخفیف را وارد کنید.' });
      return;
    }

    if (
      wpConfig.mode === 'live' &&
      wpConfig.siteUrl &&
      wpConfig.consumerKey &&
      wpConfig.consumerSecret
    ) {
      const wooCouponRes = await fetchFromWoo<
        Array<{
          code: string;
          discount_type: string;
          amount: string;
          free_shipping: boolean;
          description?: string;
        }>
      >(`/coupons?code=${encodeURIComponent(code)}`, wpConfig);

      if (wooCouponRes.ok && Array.isArray(wooCouponRes.data) && wooCouponRes.data.length > 0) {
        const c = wooCouponRes.data[0];
        const mapped: CouponInfo = {
          code: c.code.toUpperCase(),
          type: c.free_shipping
            ? 'free_shipping'
            : c.discount_type === 'percent'
              ? 'percent'
              : 'fixed',
          amount: Number(c.amount || 0),
          description: c.description || `کد تخفیف ${c.code} ووکامرس`,
        };
        res.json({ ok: true, coupon: mapped });
        return;
      }
    }

    const found = SEED_COUPONS.find((c) => c.code === code);
    if (!found) {
      res.status(404).json({
        ok: false,
        message: 'کد تخفیف معتبر نیست. (کدهای نمونه: ZABILO20، WELCOME10، FREESHIP)',
      });
      return;
    }

    res.json({ ok: true, coupon: found });
  });

  app.post('/api/store/product-request', async (req, res) => {
    const body = req.body as { query?: string; phone?: string };
    const query = (body.query || '').trim();
    if (!query) {
      res.status(400).json({ ok: false, message: 'نام محصول درخواستی را وارد کنید.' });
      return;
    }

    if (wpConfig.mode === 'live' && wpConfig.siteUrl) {
      try {
        await fetch(`${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/product-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, phone: body.phone }),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // Store locally even if companion plugin is not installed yet
      }
    }

    const entry: ProductRequestEntry = {
      id: `req-${Date.now()}`,
      query,
      phone: body.phone,
      createdAt: new Date().toISOString(),
    };
    productRequests = [entry, ...productRequests];
    writeJsonSafe(REQUESTS_FILE, productRequests);

    res.status(201).json({
      ok: true,
      message: `درخواست «${query}» ثبت شد و به زودی به موجودی فروشگاه اضافه می‌شود.`,
    });
  });

  app.get('/api/store/remote-config', async (_req, res) => {
    const config = await fetchRemoteConfigFromWp();
    res.json(config);
  });

  app.post('/api/auth/otp/send', async (req, res) => {
    const phone = normalizeIranPhone(String((req.body as { phone?: string })?.phone || ''));
    if (!/^09\d{9}$/.test(phone)) {
      res.status(400).json({ ok: false, message: 'شماره موبایل معتبر نیست.' });
      return;
    }

    if (wpConfig.siteUrl) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/otp/send`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone }),
            signal: AbortSignal.timeout(9000),
          }
        );
        const data = (await remote.json()) as {
          ok?: boolean;
          demo?: boolean;
          message?: string;
        };
        if (remote.ok && data.ok) {
          res.json({ ok: true, demo: false, message: data.message });
          return;
        }
        if (!data.demo && remote.status !== 404) {
          res.status(remote.status).json({
            ok: false,
            message: data.message || 'خطا در ارسال پیامک تایید.',
          });
          return;
        }
      } catch {
        // Fallback cleanly to demo mode if plugin isn't installed yet
      }
    }

    res.json({
      ok: true,
      demo: true,
      message: 'حالت آزمایشی فعال است. کد ۱۲۳۴۵۶ برای ورود آماده است.',
    });
  });

  app.post('/api/auth/otp/verify', async (req, res) => {
    const body = req.body as { phone?: string; code?: string };
    const phone = normalizeIranPhone(String(body.phone || ''));
    const code = String(body.code || '').replace(/\D/g, '');
    if (!/^09\d{9}$/.test(phone) || code.length !== 6) {
      res.status(400).json({ ok: false, message: 'شماره موبایل یا کد ۶ رقمی معتبر نیست.' });
      return;
    }

    if (wpConfig.siteUrl) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/otp/verify`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, code }),
            signal: AbortSignal.timeout(9000),
          }
        );
        if (remote.status !== 404) {
          const data = (await remote.json()) as {
            ok?: boolean;
            message?: string;
            customer?: { name?: string; phone?: string };
          };
          res.status(remote.status).json(data);
          return;
        }
      } catch {
        // Fall through to demo verification when bridge plugin is absent
      }
    }

    res.json({
      ok: true,
      demo: true,
      customer: { name: '', phone },
    });
  });

  app.get('/api/wp/plugin-snippet', (_req, res) => {
    const pluginPath = path.resolve(
      process.cwd(),
      'wordpress-plugin/zabilo-wp-bridge/zabilo-wp-bridge.php'
    );
    let snippet = '';
    try {
      snippet = fs.readFileSync(pluginPath, 'utf-8');
    } catch {
      snippet = '<?php // Plugin file not found';
    }
    res.json({ snippet });
  });

  app.get('/api/wp/plugin-download', (_req, res) => {
    const pluginPath = path.resolve(
      process.cwd(),
      'wordpress-plugin/zabilo-wp-bridge/zabilo-wp-bridge.php'
    );
    if (!fs.existsSync(pluginPath)) {
      res.status(404).send('Plugin file not found');
      return;
    }
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="zabilo-wp-bridge.php"'
    );
    res.setHeader('Content-Type', 'application/x-php; charset=utf-8');
    res.sendFile(pluginPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Zabilo server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Zabilo server:', err);
  process.exit(1);
});
