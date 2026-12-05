import { SEED_REMOTE_CONFIG } from '../data/seedCatalog';
import {
  buildCourierMapUrl,
  calculateCartSummary,
  getPaymentMethodTitle,
  isValidCoordinatePair,
  isValidWooCategory,
  mapWooCategoryToAppCategory,
  mapWooOrderToAppOrder,
  mapWooProductToAppProduct,
  mapWooStoreProductToAppProduct,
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
  type WooStoreProductRaw,
  type WordPressConfigStatus,
  type ZabiloRemoteConfig,
} from './storeLogic';

function sanitizeSiteUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

const envViteSiteUrl =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env?.VITE_WP_SITE_URL === 'string' &&
  import.meta.env.VITE_WP_SITE_URL.trim().startsWith('http')
    ? import.meta.env.VITE_WP_SITE_URL.trim()
    : '';

export const DEFAULT_WP_SITE_URL = sanitizeSiteUrl(
  envViteSiteUrl || 'https://zebilo.ir'
);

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
  source: 'wordpress' | 'unconfigured' | 'error';
  products: AppProduct[];
  categories: AppCategory[];
  lastSyncAt?: string;
  warning?: string;
}

const STORAGE_KEYS = {
  orders: 'zabilo_orders_v1',
  requests: 'zabilo_product_requests_v1',
};

const WP_PLUGIN_SNIPPET = `<?php
/**
 * Zabilo Android App - WordPress / WooCommerce Bridge Helper
 */
add_action('rest_api_init', function () {
  header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
  header("Access-Control-Allow-Headers: Authorization, Content-Type, X-Requested-With");
});`;

export interface CustomerProfile {
  name: string;
  phone: string;
  email?: string;
  avatar?: string;
}

// Session Bearer token lives strictly in memory on web and in Android private SharedPreferences inside Capacitor APK
let inMemorySessionToken = '';
let inMemoryCustomer: CustomerProfile | null = null;
const NATIVE_AUTH_PREFS_KEY = 'zabilo_native_auth_v1';

interface CapacitorPreferencesPlugin {
  get: (opts: { key: string }) => Promise<{ value: string | null }>;
  set: (opts: { key: string; value: string }) => Promise<void>;
  remove: (opts: { key: string }) => Promise<void>;
}

function getNativePreferences(): CapacitorPreferencesPlugin | null {
  if (typeof window === 'undefined' || !isNativeCapacitorRuntime()) return null;
  const prefs = (
    window as unknown as {
      Capacitor?: { Plugins?: { Preferences?: CapacitorPreferencesPlugin } };
    }
  ).Capacitor?.Plugins?.Preferences;
  return prefs ?? null;
}

async function saveNativeSession(token: string, customer: CustomerProfile): Promise<void> {
  const prefs = getNativePreferences();
  if (!prefs || !token) return;
  try {
    await prefs.set({
      key: NATIVE_AUTH_PREFS_KEY,
      value: JSON.stringify({ token, customer }),
    });
  } catch {
    // Non-fatal if native Preferences unavailable
  }
}

async function loadNativeSession(): Promise<{
  token: string;
  customer: CustomerProfile;
} | null> {
  const prefs = getNativePreferences();
  if (!prefs) return null;
  try {
    const res = await prefs.get({ key: NATIVE_AUTH_PREFS_KEY });
    if (!res?.value) return null;
    const parsed = JSON.parse(res.value) as {
      token?: string;
      customer?: CustomerProfile;
    };
    if (parsed.token && parsed.customer?.phone) {
      return { token: parsed.token, customer: parsed.customer };
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

async function clearNativeSession(): Promise<void> {
  const prefs = getNativePreferences();
  if (!prefs) return;
  try {
    await prefs.remove({ key: NATIVE_AUTH_PREFS_KEY });
  } catch {
    // Ignore cleanup error
  }
}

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

export async function getSessionStatus(): Promise<{
  authenticated: boolean;
  customer?: Partial<CustomerProfile>;
}> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/auth/session', {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
      if (res.ok) {
        return (await res.json()) as {
          authenticated: boolean;
          customer?: Partial<CustomerProfile>;
        };
      }
    } catch {
      return { authenticated: false };
    }
    return { authenticated: false };
  }

  if (!inMemorySessionToken || !inMemoryCustomer?.phone) {
    const restored = await loadNativeSession();
    if (restored) {
      inMemorySessionToken = restored.token;
      inMemoryCustomer = restored.customer;
    }
  }

  return {
    authenticated: Boolean(inMemorySessionToken && inMemoryCustomer?.phone),
    customer: inMemoryCustomer ?? undefined,
  };
}

export async function logoutSession(): Promise<void> {
  inMemorySessionToken = '';
  inMemoryCustomer = null;
  await clearNativeSession();
  if (await hasBackendServer()) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
    } catch {
      // Ignore network errors on logout
    }
  }
}

export async function getWpConfig(): Promise<WordPressConfigStatus> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/wp/config');
      if (res.ok) {
        return (await res.json()) as WordPressConfigStatus;
      }
    } catch {
      // Fall through to safe default
    }
  }
  return {
    siteUrl: DEFAULT_WP_SITE_URL,
    consumerKeyMasked: '',
    hasSecret: false,
    mode: 'live',
    connectedByDefault: true,
  };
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

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/config`, {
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
): Promise<{ ok: boolean; message: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      message: 'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت خود را روشن کنید و دوباره تلاش کنید.',
    };
  }
  const normalized = normalizeIranPhone(phone);
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      return {
        ok: Boolean(res.ok && data.ok),
        message:
          data.message ||
          (res.ok ? 'کد تایید پیامکی ارسال شد.' : 'امکان ارسال پیامک تایید وجود نداشت. لطفاً دوباره تلاش کنید.'),
      };
    } catch {
      return {
        ok: false,
        message: 'اتصال اینترنت برقرار نیست یا دسترسی به زبیلو موقتاً قطع شده است. لطفاً اینترنت گوشی خود را بررسی کنید.',
      };
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: normalized }),
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);

    if (res.status === 404) {
      return {
        ok: false,
        message: 'سرویس ورود پیامکی زبیلو موقتاً در دسترس نیست. لطفاً چند لحظه دیگر تلاش کنید.',
      };
    }

    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (res.ok && data.ok) {
      return {
        ok: true,
        message: data.message || 'کد تایید ۶ رقمی برای شماره شما پیامک شد.',
      };
    }
    return {
      ok: false,
      message: data.message || 'خطا در ارسال پیامک تایید. لطفاً دوباره تلاش کنید.',
    };
  } catch {
    return {
      ok: false,
      message: 'ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت گوشی خود را بررسی کنید.',
    };
  }
}

export async function verifyOtpCode(
  phone: string,
  code: string,
  name?: string
): Promise<{
  ok: boolean;
  message?: string;
  customer?: Partial<CustomerProfile>;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      message: 'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت خود را روشن کنید و دوباره تلاش کنید.',
    };
  }
  const normalized = normalizeIranPhone(phone);
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ phone: normalized, code, name: cleanName }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        customer?: Partial<CustomerProfile>;
      };
      return {
        ok: Boolean(res.ok && data.ok),
        message: data.message,
        customer: data.customer,
      };
    } catch {
      return {
        ok: false,
        message: 'ارتباط با زبیلو برای بررسی کد برقرار نشد. لطفاً اینترنت خود را بررسی کنید.',
      };
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: normalized, code, name: cleanName }),
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);

    if (res.status === 404) {
      return {
        ok: false,
        message: 'سرویس تایید پیامکی زبیلو موقتاً در دسترس نیست.',
      };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      message?: string;
      token?: string;
      customer?: Partial<CustomerProfile>;
    };
    if (res.ok && data.ok) {
      if (data.token) {
        inMemorySessionToken = data.token;
      }
      inMemoryCustomer = {
        name: data.customer?.name || cleanName || 'کاربر زبیلو',
        phone: data.customer?.phone || normalized,
        email: data.customer?.email || '',
        avatar: data.customer?.avatar || '',
      };
      if (data.token) {
        await saveNativeSession(data.token, inMemoryCustomer);
      }
    }
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.message,
      customer: data.customer,
    };
  } catch {
    return {
      ok: false,
      message: 'ارتباط با زبیلو برای تایید کد برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.',
    };
  }
}

export async function getUserProfile(): Promise<{
  ok: boolean;
  customer?: Partial<CustomerProfile>;
}> {
  if (await hasBackendServer()) {
    try {
      const sess = await getSessionStatus();
      if (!sess.authenticated) {
        return { ok: false };
      }
      const res = await fetch('/api/auth/profile', {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
      if (!res.ok) return { ok: false };
      return (await res.json()) as {
        ok: boolean;
        customer?: Partial<CustomerProfile>;
      };
    } catch {
      return { ok: false };
    }
  }

  if (!inMemorySessionToken) {
    return { ok: false };
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/profile`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${inMemorySessionToken}`,
      },
    });
    if (res.status === 401) {
      inMemorySessionToken = '';
      inMemoryCustomer = null;
      await clearNativeSession();
      return { ok: false };
    }
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      ok?: boolean;
      customer?: Partial<CustomerProfile>;
    };
    if (data.ok && data.customer) {
      inMemoryCustomer = {
        name: data.customer.name || inMemoryCustomer?.name || 'کاربر زبیلو',
        phone: data.customer.phone || inMemoryCustomer?.phone || '',
        email: data.customer.email ?? inMemoryCustomer?.email ?? '',
        avatar: data.customer.avatar ?? inMemoryCustomer?.avatar ?? '',
      };
      await saveNativeSession(inMemorySessionToken, inMemoryCustomer);
      return { ok: true, customer: inMemoryCustomer };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function updateUserProfile(payload: {
  name: string;
  email?: string;
  avatar?: string;
}): Promise<{
  ok: boolean;
  message?: string;
  customer?: Partial<CustomerProfile>;
}> {
  if (await hasBackendServer()) {
    try {
      const sess = await getSessionStatus();
      if (!sess.authenticated) {
        return {
          ok: true,
          customer: {
            name: payload.name,
            email: payload.email || '',
            avatar: payload.avatar || '',
          },
        };
      }
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        customer?: Partial<CustomerProfile>;
      };
      return {
        ok: Boolean(res.ok && data.ok),
        message: data.message,
        customer: data.customer,
      };
    } catch {
      return {
        ok: false,
        message: 'خطا در ذخیره اطلاعات پروفایل.',
      };
    }
  }

  if (inMemorySessionToken) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${inMemorySessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status !== 404) {
        const data = (await res.json()) as {
          ok?: boolean;
          message?: string;
          customer?: Partial<CustomerProfile>;
        };
        if (res.ok && data.ok && data.customer) {
          inMemoryCustomer = {
            name: data.customer.name || payload.name,
            phone: data.customer.phone || inMemoryCustomer?.phone || '',
            email: data.customer.email ?? payload.email ?? '',
            avatar: data.customer.avatar ?? payload.avatar ?? '',
          };
          await saveNativeSession(inMemorySessionToken, inMemoryCustomer);
          return { ok: true, customer: inMemoryCustomer };
        }
        return {
          ok: false,
          message: data.message || 'ذخیره اطلاعات پروفایل در زبیلو ناموفق بود.',
        };
      }
    } catch {
      // Fallback to local update if temporarily offline
    }
  }

  return {
    ok: true,
    customer: {
      name: payload.name,
      email: payload.email || '',
      avatar: payload.avatar || '',
    },
  };
}

export async function testWpConnection(): Promise<{
  ok: boolean;
  message: string;
  pluginDetected?: boolean;
  productCount?: number;
}> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/wp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      return (await res.json()) as {
        ok: boolean;
        message: string;
        pluginDetected?: boolean;
        productCount?: number;
      };
    } catch {
      return {
        ok: false,
        message: 'خطا در بررسی وضعیت اتصال به فروشگاه.',
      };
    }
  }

  try {
    const [cfgRes, catRes, storeRes] = await Promise.all([
      fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/config`, {
        headers: { Accept: 'application/json' },
      }),
      fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/catalog`, {
        headers: { Accept: 'application/json' },
      }),
      fetch(`${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?per_page=20`, {
        headers: { Accept: 'application/json' },
      }),
    ]);

    if (!cfgRes.ok && !catRes.ok && !storeRes.ok) {
      return {
        ok: false,
        pluginDetected: false,
        message: 'اتصال با فروشگاه زبیلو برقرار نشد.',
      };
    }

    let productCount = 0;
    if (catRes.ok) {
      const catJson = (await catRes.json()) as { products?: unknown[] };
      productCount = Array.isArray(catJson.products) ? catJson.products.length : 0;
    } else if (storeRes.ok) {
      const storeJson = (await storeRes.json()) as unknown[];
      productCount = Array.isArray(storeJson) ? storeJson.length : 0;
    }

    if (cfgRes.ok && catRes.ok) {
      return {
        ok: true,
        pluginDetected: true,
        productCount,
        message: `اتصال خودکار و کامل به فروشگاه زبیلو برقرار است (${toPersianDigits(productCount)} محصول همگام‌سازی شد).`,
      };
    }

    return {
      ok: true,
      pluginDetected: cfgRes.ok,
      productCount,
      message: `فروشگاه متصل است (${toPersianDigits(productCount)} محصول).`,
    };
  } catch {
    return {
      ok: false,
      message: 'امکان برقراری ارتباط با سایت فروشگاه وجود ندارد.',
    };
  }
}

export async function getStoreCatalog(forceSync = false): Promise<CatalogResponse> {
  if (await hasBackendServer()) {
    const res = await fetch(`/api/store/catalog${forceSync ? '?sync=1' : ''}`);
    if (res.ok) {
      return (await res.json()) as CatalogResponse;
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 9000);
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/catalog`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        products?: WooProductRaw[];
        categories?: WooCategoryRaw[];
      };
      if (data.ok && Array.isArray(data.products)) {
        return {
          source: 'wordpress',
          products: data.products.map(mapWooProductToAppProduct),
          categories: Array.isArray(data.categories)
            ? data.categories
                .filter(isValidWooCategory)
                .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
            : [],
          lastSyncAt: new Date().toISOString(),
        };
      }
    }

    // Fallback to WooCommerce public Store API (/wc/store/v1) with zero credentials
    const [storeProdRes, storeCatRes] = await Promise.all([
      fetch(`${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?per_page=50`, {
        headers: { Accept: 'application/json' },
      }),
      fetch(`${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products/categories?per_page=30`, {
        headers: { Accept: 'application/json' },
      }),
    ]);

    if (storeProdRes.ok) {
      const rawProds = (await storeProdRes.json()) as WooStoreProductRaw[];
      const rawCats = storeCatRes.ok
        ? ((await storeCatRes.json()) as WooCategoryRaw[])
        : [];
      if (Array.isArray(rawProds)) {
        return {
          source: 'wordpress',
          products: rawProds.map(mapWooStoreProductToAppProduct),
          categories: Array.isArray(rawCats)
            ? rawCats
                .filter(isValidWooCategory)
                .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
            : [],
          lastSyncAt: new Date().toISOString(),
        };
      }
    }

    return {
      source: res.status === 404 ? 'unconfigured' : 'error',
      products: [],
      categories: [],
      warning:
        res.status === 404
          ? 'فروشگاه زبیلو موقتاً در حال بروزرسانی است.'
          : `خطا در دریافت محصولات از فروشگاه زبیلو (کد ${res.status}).`,
    };
  } catch {
    return {
      source: 'error',
      products: [],
      categories: [],
      warning: 'ارتباط با فروشگاه زبیلو برقرار نشد. اینترنت خود را بررسی کنید.',
    };
  }
}

export async function getStoreOrders(): Promise<AppOrder[]> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/orders', { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as { orders: AppOrder[] };
        return data.orders;
      }
    } catch {
      // Fall through to local storage fallback
    }
  }

  const localOrders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  if (!inMemorySessionToken) {
    return localOrders;
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${inMemorySessionToken}`,
      },
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; orders?: WooOrderRaw[] };
      if (data.ok && Array.isArray(data.orders)) {
        const mapped = data.orders.map(mapWooOrderToAppOrder);
        const wpOrderIds = new Set(mapped.map((o) => o.wpOrderId));
        const unsyncedLocals = localOrders.filter(
          (o) => !o.wpSynced && (!o.wpOrderId || !wpOrderIds.has(o.wpOrderId))
        );
        return [...unsyncedLocals, ...mapped];
      }
    }
  } catch {
    // Keep locally saved orders on transient offline error
  }

  return localOrders;
}

export async function createStoreOrder(
  payload: CreateOrderPayload
): Promise<{ ok: boolean; order?: AppOrder; message?: string }> {
  if (await hasBackendServer()) {
    const res = await fetch('/api/store/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    return (await res.json()) as {
      ok: boolean;
      order?: AppOrder;
      message?: string;
    };
  }

  if (!payload.items || payload.items.length === 0) {
    return { ok: false, message: 'سبد خرید خالی است.' };
  }

  let coupon: CouponInfo | null = null;
  if (payload.couponCode) {
    const couponCheck = await validateCoupon(payload.couponCode);
    if (couponCheck.ok && couponCheck.coupon) {
      coupon = couponCheck.coupon;
    }
  }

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

  const hasValidCoords = isValidCoordinatePair(payload.address.lat, payload.address.lng);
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
    ...(hasValidCoords
      ? {
          deliveryLat: payload.address.lat,
          deliveryLng: payload.address.lng,
          deliveryMapUrl: buildCourierMapUrl(payload.address.lat!, payload.address.lng!),
        }
      : {}),
    customerName: payload.customerName,
    customerPhone: normalizeIranPhone(payload.customerPhone),
    customerNote: payload.customerNote,
    couponCode: coupon?.code,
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

  if (inMemorySessionToken) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${inMemorySessionToken}`,
        },
        body: JSON.stringify({
          customerName: payload.customerName,
          address: payload.address,
          deliverySlot: payload.deliverySlot,
          shippingMethod,
          paymentMethod: payload.paymentMethod,
          customerNote: payload.customerNote,
          couponCode: coupon?.code,
          items: payload.items.map((it) => ({
            productId: it.product.wpProductId || it.product.id,
            quantity: it.quantity,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        order?: WooOrderRaw;
        message?: string;
      };
      if (res.ok && data.ok && data.order) {
        const mapped = mapWooOrderToAppOrder(data.order);
        const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
        writeStorage(STORAGE_KEYS.orders, [mapped, ...existing]);
        return {
          ok: true,
          order: mapped,
          message: `سفارش شما با کد #${toPersianDigits(mapped.orderNumber)} به‌صورت مستقیم و ایمن در فروشگاه ثبت شد.`,
        };
      }
      newOrder.syncError =
        data.message ||
        (res.status === 404
          ? 'درگاه ثبت سفارش زبیلو در حال بروزرسانی است.'
          : 'خطا در ارسال سفارش به فروشگاه زبیلو.');
    } catch {
      newOrder.syncError = 'عدم دسترسی موقت به فروشگاه زبیلو.';
    }
  } else {
    newOrder.syncError = 'برای ثبت نهایی سفارش در زبیلو، با شماره موبایل خود وارد شوید.';
  }

  const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  writeStorage(STORAGE_KEYS.orders, [newOrder, ...existing]);

  return {
    ok: true,
    order: newOrder,
    message: newOrder.wpSynced
      ? `سفارش شما با کد #${toPersianDigits(newOrder.orderNumber)} ثبت شد.`
      : 'سفارش موقتاً ذخیره شد و به‌محض برقراری اتصال به زبیلو ارسال می‌شود.',
  };
}

export async function syncOrderToWp(
  orderId: string
): Promise<{ ok: boolean; order?: AppOrder; message?: string }> {
  if (await hasBackendServer()) {
    const res = await fetch(`/api/store/orders/${orderId}/sync`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'include',
    });
    return (await res.json()) as {
      ok: boolean;
      order?: AppOrder;
      message?: string;
    };
  }

  const orders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx === -1) {
    return { ok: false, message: 'سفارش مورد نظر پیدا نشد.' };
  }

  if (!inMemorySessionToken) {
    return {
      ok: false,
      message: 'برای ثبت مستقیم سفارش در فروشگاه، لطفاً با کد پیامکی وارد شوید.',
    };
  }

  const order = orders[idx];
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemorySessionToken}`,
      },
      body: JSON.stringify({
        customerName: order.customerName,
        address: {
          id: 'sync',
          label: order.addressLabel,
          addressLine: order.addressLine,
          city: '',
          ...(isValidCoordinatePair(order.deliveryLat, order.deliveryLng)
            ? { lat: order.deliveryLat, lng: order.deliveryLng }
            : {}),
        },
        deliverySlot: {
          id: 'sync',
          dayLabel: order.deliveryWindowLabel,
          timeLabel: '',
        },
        shippingMethod: order.shippingMethod || 'standard',
        paymentMethod: order.paymentMethod,
        customerNote: order.customerNote,
        couponCode: order.couponCode,
        items: order.items.map((item) => ({
          productId: item.wpProductId || item.productId,
          quantity: item.quantity,
        })),
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      order?: WooOrderRaw;
      message?: string;
    };

    if (!res.ok || !data.ok || !data.order) {
      const errMsg = data.message || 'خطا در ارسال سفارش به فروشگاه.';
      orders[idx] = { ...order, syncError: errMsg };
      writeStorage(STORAGE_KEYS.orders, orders);
      return { ok: false, message: errMsg, order: orders[idx] };
    }

    const mapped = mapWooOrderToAppOrder(data.order);
    orders[idx] = mapped;
    writeStorage(STORAGE_KEYS.orders, orders);
    return { ok: true, order: mapped };
  } catch {
    return {
      ok: false,
      message: 'عدم دسترسی به سایت فروشگاه برای همگام‌سازی سفارش.',
      order,
    };
  }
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

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      message?: string;
      coupon?: {
        code: string;
        discount_type: string;
        amount: string;
        free_shipping: boolean;
        description?: string;
      };
    };
    if (res.ok && data.ok && data.coupon) {
      const c = data.coupon;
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
          description: c.description || `کد تخفیف ${c.code} فروشگاه`,
        },
      };
    }
    return {
      ok: false,
      message: data.message || 'کد تخفیف وارد شده معتبر نیست یا در فروشگاه یافت نشد.',
    };
  } catch {
    return {
      ok: false,
      message: 'کد تخفیف وارد شده معتبر نیست یا در فروشگاه یافت نشد.',
    };
  }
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

  try {
    await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/product-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, phone }),
    });
  } catch {
    // Ignore if bridge plugin is absent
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
    message: `درخواست «${query}» ثبت شد و به مدیریت فروشگاه ارسال گردید.`,
  };
}
