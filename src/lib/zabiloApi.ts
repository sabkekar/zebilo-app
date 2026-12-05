import {
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_REMOTE_CONFIG,
} from '../data/seedCatalog';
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
} from './storeLogic';

interface StoredWpConfig {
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

export interface CreateOrderPayload {
  customerName: string;
  customerPhone: string;
  address: DeliveryAddress;
  deliverySlot: DeliverySlot;
  shippingMethod?: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  customerNote?: string;
  couponCode?: string;
  items: CartItem[];
}

export interface CatalogResponse {
  source: 'wordpress' | 'demo' | 'demo-fallback';
  products: AppProduct[];
  categories: AppCategory[];
  lastSyncAt?: string;
  warning?: string;
}

const STORAGE_KEYS = {
  wpConfig: 'zabilo_wp_config_v1',
  orders: 'zabilo_orders_v1',
  requests: 'zabilo_product_requests_v1',
};

const WP_PLUGIN_SNIPPET = `<?php
/**
 * Zabilo Android App - WordPress / WooCommerce Bridge Helper
 */
add_action('rest_api_init', function () {
  header("Access-Control-Allow-Origin: *");
  header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
  header("Access-Control-Allow-Headers: Authorization, Content-Type");
});`;

export function isNativeCapacitorRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

let cachedBackendReachable: boolean | null = null;

async function hasBackendServer(): Promise<boolean> {
  if (isNativeCapacitorRuntime()) {
    return false;
  }
  if (cachedBackendReachable !== null) {
    return cachedBackendReachable;
  }
  try {
    const res = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    cachedBackendReachable = res.ok && contentType.includes('application/json');
  } catch {
    cachedBackendReachable = false;
  }
  return cachedBackendReachable;
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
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

function getLocalWpConfig(): StoredWpConfig {
  return readStorage<StoredWpConfig>(STORAGE_KEYS.wpConfig, {
    siteUrl: '',
    consumerKey: '',
    consumerSecret: '',
    mode: 'demo',
  });
}

function toPublicConfig(cfg: StoredWpConfig): WordPressConfigStatus {
  return {
    siteUrl: cfg.siteUrl,
    consumerKeyMasked: maskKey(cfg.consumerKey),
    hasSecret: Boolean(cfg.consumerSecret),
    mode: cfg.mode,
    lastSyncAt: cfg.lastSyncAt,
    lastError: cfg.lastError,
  };
}

function buildBasicAuthHeaders(ck: string, cs: string): Record<string, string> {
  const token = btoa(`${ck}:${cs}`);
  return {
    Authorization: `Basic ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function fetchFromWooDirect<T>(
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
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 12000);
    const response = await fetch(url, {
      ...init,
      headers: {
        ...buildBasicAuthHeaders(cfg.consumerKey, cfg.consumerSecret),
        ...(init?.headers as Record<string, string> | undefined),
      },
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);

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
      return { ok: false, status: response.status, message: apiMsg };
    }

    return { ok: true, data: parsed as T };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'خطا در برقراری ارتباط با سایت وردپرسی';
    return { ok: false, status: 502, message: msg };
  }
}

export async function getWpConfig(): Promise<WordPressConfigStatus> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/wp/config');
    return (await res.json()) as WordPressConfigStatus;
  }
  return toPublicConfig(getLocalWpConfig());
}

export async function getWpPluginSnippet(): Promise<string> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/wp/plugin-snippet');
      const data = (await res.json()) as { snippet: string };
      if (data.snippet && data.snippet.trim().length > 0) {
        return data.snippet;
      }
    } catch {
      // Fallback to bundled raw plugin below
    }
  }
  if (typeof window !== 'undefined') {
    try {
      const mod = await import(
        '../../wordpress-plugin/zabilo-wp-bridge/zabilo-wp-bridge.php?raw'
      );
      if (typeof mod?.default === 'string' && mod.default.trim().length > 0) {
        return mod.default;
      }
    } catch {
      // Fallback snippet below
    }
  }
  return WP_PLUGIN_SNIPPET;
}

export async function getRemoteConfig(): Promise<ZabiloRemoteConfig> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/remote-config');
      if (res.ok) {
        return (await res.json()) as ZabiloRemoteConfig;
      }
    } catch {
      return SEED_REMOTE_CONFIG;
    }
  }

  const cfg = getLocalWpConfig();
  if (cfg.mode !== 'live' || !cfg.siteUrl) {
    return SEED_REMOTE_CONFIG;
  }

  const cleanUrl = sanitizeSiteUrl(cfg.siteUrl);
  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`${cleanUrl}/wp-json/zabilo/v1/config`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);
    if (!res.ok) return SEED_REMOTE_CONFIG;

    const raw = (await res.json()) as Partial<ZabiloRemoteConfig>;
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

export async function sendOtpCode(
  phone: string
): Promise<{ ok: boolean; demo?: boolean; message: string }> {
  const normalized = normalizeIranPhone(phone);
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized }),
      });
      return (await res.json()) as { ok: boolean; demo?: boolean; message: string };
    } catch {
      return {
        ok: true,
        demo: true,
        message: 'حالت آزمایشی فعال است. کد ۱۲۳۴۵۶ آماده است.',
      };
    }
  }

  const cfg = getLocalWpConfig();
  if (cfg.mode === 'live' && cfg.siteUrl) {
    try {
      const res = await fetch(`${sanitizeSiteUrl(cfg.siteUrl)}/wp-json/zabilo/v1/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized }),
      });
      if (res.status !== 404) {
        const data = (await res.json()) as { ok?: boolean; demo?: boolean; message?: string };
        if (res.ok && data.ok) {
          return {
            ok: true,
            demo: false,
            message: data.message || 'کد تایید پیامکی ارسال شد.',
          };
        }
        if (!data.demo) {
          return {
            ok: false,
            demo: false,
            message: data.message || 'خطا در ارسال پیامک تایید.',
          };
        }
      }
    } catch {
      // Fallback to demo mode when plugin is unreachable
    }
  }

  return {
    ok: true,
    demo: true,
    message: 'حالت آزمایشی فعال است. کد ۱۲۳۴۵۶ برای ورود آماده است.',
  };
}

export async function verifyOtpCode(
  phone: string,
  code: string
): Promise<{
  ok: boolean;
  demo?: boolean;
  message?: string;
  customer?: { name?: string; phone?: string };
}> {
  const normalized = normalizeIranPhone(phone);
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized, code }),
      });
      return (await res.json()) as {
        ok: boolean;
        demo?: boolean;
        message?: string;
        customer?: { name?: string; phone?: string };
      };
    } catch {
      return { ok: true, demo: true, customer: { name: '', phone: normalized } };
    }
  }

  const cfg = getLocalWpConfig();
  if (cfg.mode === 'live' && cfg.siteUrl) {
    try {
      const res = await fetch(`${sanitizeSiteUrl(cfg.siteUrl)}/wp-json/zabilo/v1/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized, code }),
      });
      if (res.status !== 404) {
        return (await res.json()) as {
          ok: boolean;
          demo?: boolean;
          message?: string;
          customer?: { name?: string; phone?: string };
        };
      }
    } catch {
      // Fallback to demo verification
    }
  }

  return { ok: true, demo: true, customer: { name: '', phone: normalized } };
}

export async function testWpConnection(input: {
  siteUrl: string;
  consumerKey?: string;
  consumerSecret?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/wp/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return (await res.json()) as { ok: boolean; message: string };
  }

  const stored = getLocalWpConfig();
  const siteUrl = sanitizeSiteUrl(input.siteUrl || stored.siteUrl);
  const ck =
    input.consumerKey && !input.consumerKey.includes('••••')
      ? input.consumerKey.trim()
      : stored.consumerKey;
  const cs = (input.consumerSecret || stored.consumerSecret).trim();

  if (!siteUrl || !ck || !cs) {
    return {
      ok: false,
      message: 'آدرس سایت، Consumer Key و Consumer Secret را کامل وارد کنید.',
    };
  }

  const result = await fetchFromWooDirect<WooProductRaw[]>(
    '/products?per_page=1',
    { siteUrl, consumerKey: ck, consumerSecret: cs }
  );

  if (!result.ok) {
    return {
      ok: false,
      message: `اتصال به ووکامرس ناموفق بود: ${result.message}`,
    };
  }

  return {
    ok: true,
    message: 'اتصال با موفقیت برقرار شد! ووکامرس REST API پاسخ داد.',
  };
}

export async function saveWpConfig(input: {
  mode: 'live' | 'demo';
  siteUrl: string;
  consumerKey?: string;
  consumerSecret?: string;
}): Promise<{ ok: boolean; message?: string; config?: WordPressConfigStatus }> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/wp/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as {
      ok: boolean;
      message?: string;
      config?: WordPressConfigStatus;
    };
    return data;
  }

  const stored = getLocalWpConfig();
  const cleanUrl = sanitizeSiteUrl(input.siteUrl || stored.siteUrl);
  const nextCk =
    input.consumerKey && !input.consumerKey.includes('••••')
      ? input.consumerKey.trim()
      : stored.consumerKey;
  const nextCs =
    input.consumerSecret && !input.consumerSecret.includes('••••')
      ? input.consumerSecret.trim()
      : stored.consumerSecret;

  if (input.mode === 'live' && (!cleanUrl || !nextCk || !nextCs)) {
    return {
      ok: false,
      message:
        'برای فعال‌سازی اتصال زنده، آدرس سایت و هر دو کلید Consumer Key و Consumer Secret الزامی است.',
    };
  }

  const nextCfg: StoredWpConfig = {
    siteUrl: cleanUrl,
    consumerKey: nextCk,
    consumerSecret: nextCs,
    mode: input.mode,
    lastSyncAt: new Date().toISOString(),
    lastError: undefined,
  };
  writeStorage(STORAGE_KEYS.wpConfig, nextCfg);

  return { ok: true, config: toPublicConfig(nextCfg) };
}

export async function getStoreCatalog(forceSync = false): Promise<CatalogResponse> {
  if (await hasBackendServer()) {
    const res = await fetch(`/api/store/catalog${forceSync ? '?sync=1' : ''}`);
    if (res.ok) {
      return (await res.json()) as CatalogResponse;
    }
  }

  const cfg = getLocalWpConfig();
  if (
    cfg.mode === 'live' &&
    cfg.siteUrl &&
    cfg.consumerKey &&
    cfg.consumerSecret
  ) {
    const [prodRes, catRes] = await Promise.all([
      fetchFromWooDirect<WooProductRaw[]>(
        '/products?per_page=40&status=publish',
        cfg
      ),
      fetchFromWooDirect<WooCategoryRaw[]>(
        '/products/categories?per_page=30&hide_empty=false',
        cfg
      ),
    ]);

    if (prodRes.ok) {
      const mappedProducts = prodRes.data.map(mapWooProductToAppProduct);
      const mappedCategories = catRes.ok
        ? catRes.data
            .filter(isValidWooCategory)
            .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
        : SEED_CATEGORIES;

      cfg.lastSyncAt = new Date().toISOString();
      cfg.lastError = undefined;
      writeStorage(STORAGE_KEYS.wpConfig, cfg);

      return {
        source: 'wordpress',
        products: mappedProducts.length > 0 ? mappedProducts : SEED_PRODUCTS,
        categories:
          mappedCategories.length > 0 ? mappedCategories : SEED_CATEGORIES,
        lastSyncAt: cfg.lastSyncAt,
      };
    }

    cfg.lastError = prodRes.message;
    writeStorage(STORAGE_KEYS.wpConfig, cfg);

    return {
      source: 'demo-fallback',
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      warning: prodRes.message,
    };
  }

  return {
    source: 'demo',
    products: SEED_PRODUCTS,
    categories: SEED_CATEGORIES,
  };
}

export async function getStoreOrders(): Promise<AppOrder[]> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/store/orders');
    if (res.ok) {
      const data = (await res.json()) as { orders: AppOrder[] };
      return data.orders;
    }
  }

  const localOrders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, SEED_ORDERS);
  const cfg = getLocalWpConfig();

  if (
    cfg.mode === 'live' &&
    cfg.siteUrl &&
    cfg.consumerKey &&
    cfg.consumerSecret
  ) {
    const wooOrdersRes = await fetchFromWooDirect<WooOrderRaw[]>(
      '/orders?per_page=20',
      cfg
    );
    if (wooOrdersRes.ok) {
      const mapped = wooOrdersRes.data.map(mapWooOrderToAppOrder);
      const unsyncedLocals = localOrders.filter((o) => !o.wpSynced);
      return [...unsyncedLocals, ...mapped];
    }
  }

  return localOrders;
}

export async function createStoreOrder(
  payload: CreateOrderPayload
): Promise<{ ok: boolean; order?: AppOrder; message?: string }> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok: boolean;
      order?: AppOrder;
      message?: string;
    };
    return data;
  }

  if (!payload.items || payload.items.length === 0) {
    return { ok: false, message: 'سبد خرید خالی است.' };
  }

  const coupon = payload.couponCode
    ? SEED_COUPONS.find((c) => c.code === payload.couponCode?.toUpperCase()) ?? null
    : null;
  const remoteConfig = await getRemoteConfig();
  const shippingMethod: ShippingMethodId =
    payload.shippingMethod || (payload.deliverySlot.isExpress ? 'express' : 'standard');
  const expressExtraFee =
    shippingMethod === 'express' ? remoteConfig.delivery.expressDeliveryFee : 0;
  const summary = calculateCartSummary(
    payload.items,
    coupon,
    (payload.deliverySlot.extraFee ?? 0) + expressExtraFee,
    {
      freeShippingThreshold: remoteConfig.delivery.freeShippingThreshold,
      standardDeliveryFee: remoteConfig.delivery.standardDeliveryFee,
    }
  );

  const now = new Date();
  const orderIdNum = Math.floor(4280 + Math.random() * 5000);
  const newOrder: AppOrder = {
    id: `ord-${Date.now()}`,
    orderNumber: String(orderIdNum),
    wpSynced: false,
    createdAtLabel: 'هم‌اکنون',
    createdAtIso: now.toISOString(),
    status: 'processing',
    deliveryWindowLabel: `${payload.deliverySlot.dayLabel} (${payload.deliverySlot.timeLabel})`,
    shippingMethod,
    paymentMethod: payload.paymentMethod,
    paymentMethodTitle: getPaymentMethodTitle(payload.paymentMethod),
    addressLabel: payload.address.label,
    addressLine: `${payload.address.city}، ${payload.address.addressLine}`,
    customerName: payload.customerName,
    customerPhone: normalizeIranPhone(payload.customerPhone),
    customerNote: payload.customerNote,
    couponCode: payload.couponCode,
    subtotal: summary.subtotal,
    shippingFee: summary.shippingFee,
    discountAmount: summary.discountAmount,
    totalAmount: summary.totalPayable,
    items: payload.items.map((item) => ({
      productId: item.product.id,
      wpProductId: item.product.wpProductId,
      name: item.product.name,
      quantity: item.quantity,
      unitPrice: item.product.price,
      image: item.product.image,
      visualKey: item.product.visualKey,
    })),
  };

  try {
    newOrder.createdAtLabel = new Intl.DateTimeFormat('fa-IR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
  } catch {
    newOrder.createdAtLabel = 'هم‌اکنون';
  }

  const cfg = getLocalWpConfig();
  if (
    cfg.mode === 'live' &&
    cfg.siteUrl &&
    cfg.consumerKey &&
    cfg.consumerSecret
  ) {
    const wooPayload = buildWooOrderPayload({
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      address: payload.address,
      deliverySlot: payload.deliverySlot,
      shippingMethod,
      paymentMethod: payload.paymentMethod,
      customerNote: payload.customerNote,
      couponCode: payload.couponCode,
      items: payload.items,
      shippingFee: summary.shippingFee,
      discountAmount: summary.discountAmount,
    });

    const wooCreateRes = await fetchFromWooDirect<WooOrderRaw>(
      '/orders',
      cfg,
      {
        method: 'POST',
        body: JSON.stringify(wooPayload),
      }
    );

    if (wooCreateRes.ok) {
      newOrder.wpOrderId = wooCreateRes.data.id;
      newOrder.orderNumber =
        wooCreateRes.data.number || String(wooCreateRes.data.id);
      newOrder.wpSynced = true;
    } else {
      newOrder.wpSynced = false;
      newOrder.syncError = wooCreateRes.message;
    }
  }

  const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, SEED_ORDERS);
  writeStorage(STORAGE_KEYS.orders, [newOrder, ...existing]);

  return {
    ok: true,
    order: newOrder,
    message: newOrder.wpSynced
      ? `سفارش شما با کد #${toPersianDigits(newOrder.orderNumber)} مستقیماً در وردپرس ثبت شد.`
      : 'سفارش شما در سیستم زبیلو ذخیره شد.',
  };
}

export async function syncOrderToWp(
  orderId: string
): Promise<{ ok: boolean; order?: AppOrder; message?: string }> {
  if (await hasBackendServer()) {
    const res = await fetch(`/api/store/orders/${orderId}/sync`, {
      method: 'POST',
    });
    return (await res.json()) as {
      ok: boolean;
      order?: AppOrder;
      message?: string;
    };
  }

  const orders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, SEED_ORDERS);
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx === -1) {
    return { ok: false, message: 'سفارش مورد نظر پیدا نشد.' };
  }

  const cfg = getLocalWpConfig();
  if (
    cfg.mode !== 'live' ||
    !cfg.siteUrl ||
    !cfg.consumerKey ||
    !cfg.consumerSecret
  ) {
    return {
      ok: false,
      message: 'ابتدا اتصال زنده به سایت وردپرسی را تنظیم و ذخیره کنید.',
    };
  }

  const order = orders[idx];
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
    items: order.items.map((item) => ({
      product: {
        id: item.productId,
        wpProductId: item.wpProductId,
        name: item.name,
        subtitle: '',
        categoryId: 'dairy',
        categoryName: 'فروشگاه',
        price: item.unitPrice,
        rating: 5,
        reviewCount: 1,
        salesCount: 1,
        inStock: true,
        stockQuantity: 10,
        visualKey: item.visualKey,
        description: '',
        specs: {
          brand: 'زبیلو',
          productType: 'کالا',
          weight: 'استاندارد',
          origin: 'ایران',
          expiry: 'تازه',
          storage: 'خنک',
        },
      },
      quantity: item.quantity,
    })),
    shippingFee: order.shippingFee,
    discountAmount: order.discountAmount,
  });

  const wooRes = await fetchFromWooDirect<WooOrderRaw>('/orders', cfg, {
    method: 'POST',
    body: JSON.stringify(wooPayload),
  });

  if (!wooRes.ok) {
    orders[idx] = { ...order, syncError: wooRes.message };
    writeStorage(STORAGE_KEYS.orders, orders);
    return { ok: false, message: wooRes.message, order: orders[idx] };
  }

  orders[idx] = {
    ...order,
    wpOrderId: wooRes.data.id,
    orderNumber: wooRes.data.number || String(wooRes.data.id),
    wpSynced: true,
    syncError: undefined,
  };
  writeStorage(STORAGE_KEYS.orders, orders);
  return { ok: true, order: orders[idx] };
}

export async function validateCoupon(
  rawCode: string
): Promise<{ ok: boolean; coupon?: CouponInfo; message?: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, message: 'لطفاً کد تخفیف را وارد کنید.' };
  }

  if (await hasBackendServer()) {
    const res = await fetch('/api/store/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    return (await res.json()) as {
      ok: boolean;
      coupon?: CouponInfo;
      message?: string;
    };
  }

  const cfg = getLocalWpConfig();
  if (
    cfg.mode === 'live' &&
    cfg.siteUrl &&
    cfg.consumerKey &&
    cfg.consumerSecret
  ) {
    const wooCouponRes = await fetchFromWooDirect<
      Array<{
        code: string;
        discount_type: string;
        amount: string;
        free_shipping: boolean;
        description?: string;
      }>
    >(`/coupons?code=${encodeURIComponent(code)}`, cfg);

    if (
      wooCouponRes.ok &&
      Array.isArray(wooCouponRes.data) &&
      wooCouponRes.data.length > 0
    ) {
      const c = wooCouponRes.data[0];
      return {
        ok: true,
        coupon: {
          code: c.code.toUpperCase(),
          type: c.free_shipping
            ? 'free_shipping'
            : c.discount_type === 'percent'
              ? 'percent'
              : 'fixed',
          amount: Number(c.amount || 0),
          description: c.description || `کد تخفیف ${c.code} ووکامرس`,
        },
      };
    }
  }

  const found = SEED_COUPONS.find((c) => c.code === code);
  if (!found) {
    return {
      ok: false,
      message:
        'کد تخفیف معتبر نیست. (کدهای نمونه: ZABILO20، WELCOME10، FREESHIP)',
    };
  }

  return { ok: true, coupon: found };
}

export async function submitProductRequest(
  rawQuery: string,
  phone?: string
): Promise<{ ok: boolean; message: string }> {
  const query = rawQuery.trim();
  if (!query) {
    return { ok: false, message: 'نام محصول درخواستی را وارد کنید.' };
  }

  if (await hasBackendServer()) {
    const res = await fetch('/api/store/product-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, phone }),
    });
    return (await res.json()) as { ok: boolean; message: string };
  }

  const cfg = getLocalWpConfig();
  if (cfg.mode === 'live' && cfg.siteUrl) {
    try {
      await fetch(`${sanitizeSiteUrl(cfg.siteUrl)}/wp-json/zabilo/v1/product-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, phone }),
      });
    } catch {
      // Ignore if bridge plugin is absent
    }
  }

  const entries = readStorage<ProductRequestEntry[]>(STORAGE_KEYS.requests, []);
  entries.unshift({
    id: `req-${Date.now()}`,
    query,
    phone,
    createdAt: new Date().toISOString(),
  });
  writeStorage(STORAGE_KEYS.requests, entries);

  return {
    ok: true,
    message: `درخواست «${query}» ثبت شد و به زودی به موجودی فروشگاه اضافه می‌شود.`,
  };
}
