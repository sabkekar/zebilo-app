import { SEED_FAQS, SEED_REFERRAL_CONFIG, SEED_REMOTE_CONFIG } from '../data/seedCatalog';
import {
  buildCourierMapUrl,
  buildInviteMessage,
  calculateCartSummary,
  calculateOrderCashback,
  canAddItemsToOrder,
  CATALOG_CACHE_KEY,
  computeProductReviewSummary,
  computeWalletSplit,
  DEFAULT_LOYALTY_CONFIG,
  getPaymentMethodTitle,
  getTehranClockParts,
  isValidCoordinatePair,
  isValidWooCategory,
  mapWooCategoryToAppCategory,
  mapWooOrderToAppOrder,
  mapWooProductToAppProduct,
  mapWooStoreProductToAppProduct,
  mergeCategoryParentIds,
  mapWooStoreReviewToProductReview,
  mergeProductReviews,
  mergePushNotifications,
  normalizeIranPhone,
  normalizePromoBundles,
  parseCachedCatalog,
  safeDecodeSlug,
  sanitizeSafeUpdateUrl,
  serializeCachedCatalog,
  toPersianDigits,
  validateProductReviewInput,
  validateReferralPhone,
  type AiAssistantPlanResponse,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type DeliverySlot,
  type FaqItem,
  type LoyaltyBenefitsSummary,
  type LoyaltyCampaign,
  type LoyaltyMission,
  type LoyaltyRedemptionEvaluation,
  type LoyaltyReward,
  type LoyaltyRewardRedemption,
  type LoyaltySummaryResponse,
  type LoyaltyTierInfo,
  type OnlineGatewayProvider,
  type OrderTrackingSnapshot,
  type PaymentMethodId,
  type ProductReview,
  type ProductReviewSummary,
  type PushNotificationItem,
  type ReferralConfig,
  type ReferralEntry,
  type ShippingMethodId,
  type SubstitutionPolicy,
  type SupportTicket,
  type WalletSummary,
  type WalletTransaction,
  type WooCategoryRaw,
  type WooOrderRaw,
  type WooProductRaw,
  type WooStoreProductRaw,
  type WooStoreReviewRaw,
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
  paymentGateway?: OnlineGatewayProvider;
  useWallet?: boolean;
  loyaltyPointsToRedeem?: number;
  customerNote?: string;
  isOtherRecipient?: boolean;
  recipientName?: string;
  recipientPhone?: string;
  couponCode?: string;
  substitutionPolicy?: SubstitutionPolicy;
  idempotencyKey?: string;
  paymentReturnUrl?: string;
  items: CartItem[];
}

export interface PaymentSessionInfo {
  required: boolean;
  provider: string;
  transid: string;
  amount: number;
  sandbox?: boolean;
  paymentUrl: string;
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
  faqs: 'zabilo_faqs_v1',
  tickets: 'zabilo_tickets_v1',
  wallet: 'zabilo_wallet_summary_v1',
  referrals: 'zabilo_referrals_v1',
  pushNotifications: 'zabilo_push_notifications_v1',
  pushReadIds: 'zabilo_push_read_ids_v1',
  pushDismissedIds: 'zabilo_push_dismissed_ids_v1',
  crmDismissedIds: 'zabilo_crm_dismissed_ids_v1',
  pushDeviceId: 'zabilo_push_device_id_v1',
  pushToken: 'zabilo_push_token_v1',
  pushConsent: 'zabilo_push_consent_v1',
  remoteConfig: 'zabilo_remote_config_v1',
  reviewsPrefix: 'zabilo_product_reviews_v1_',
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
  walletBalance?: number;
  addresses?: DeliveryAddress[];
}

// Session Bearer token lives strictly in memory on web and in Android private SharedPreferences inside Capacitor APK
let inMemorySessionToken = '';
let inMemoryCustomer: CustomerProfile | null = null;
let backendAuthenticatedState: boolean | null = null;
let pendingBackendSessionCheck: Promise<boolean> | null = null;
const NATIVE_AUTH_PREFS_KEY = 'zabilo_native_auth_v1';

interface CapacitorPreferencesPlugin {
  get: (opts: { key: string }) => Promise<{ value: string | null }>;
  set: (opts: { key: string; value: string }) => Promise<void>;
  remove: (opts: { key: string }) => Promise<void>;
}

interface NativeStorageBridge {
  saveAuthSession?: (json: string) => boolean;
  loadAuthSession?: () => string;
  clearAuthSession?: () => boolean;
}

function getNativeStorageBridge(): NativeStorageBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (
    window as unknown as {
      ZabiloNativeStorage?: NativeStorageBridge;
    }
  ).ZabiloNativeStorage;
  return bridge ?? null;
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

function buildWpCustomerHeaders(
  token: string,
  extra?: Record<string, string>
): Record<string, string> {
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    'X-Zabilo-Token': token,
    ...extra,
  };
}

async function saveNativeSession(token: string, customer: CustomerProfile): Promise<void> {
  if (!token) return;
  const serialized = JSON.stringify({ token, customer });
  const nativeStorage = getNativeStorageBridge();
  try {
    nativeStorage?.saveAuthSession?.(serialized);
  } catch {
    // Non-fatal
  }

  const prefs = getNativePreferences();
  if (!prefs) return;
  try {
    await prefs.set({
      key: NATIVE_AUTH_PREFS_KEY,
      value: serialized,
    });
  } catch {
    // Non-fatal if native Preferences plugin absent
  }
}

async function loadNativeSession(): Promise<{
  token: string;
  customer: CustomerProfile;
} | null> {
  const nativeStorage = getNativeStorageBridge();
  if (nativeStorage?.loadAuthSession) {
    try {
      const raw = nativeStorage.loadAuthSession();
      if (raw) {
        const parsed = JSON.parse(raw) as {
          token?: string;
          customer?: CustomerProfile;
        };
        if (parsed.token && parsed.customer?.phone) {
          return { token: parsed.token, customer: parsed.customer };
        }
      }
    } catch {
      // Fall through to Capacitor Preferences
    }
  }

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
      try {
        nativeStorage?.saveAuthSession?.(res.value);
      } catch {
        // Ignore backfill error
      }
      return { token: parsed.token, customer: parsed.customer };
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

async function clearNativeSession(): Promise<void> {
  const nativeStorage = getNativeStorageBridge();
  try {
    nativeStorage?.clearAuthSession?.();
  } catch {
    // Ignore
  }
  const prefs = getNativePreferences();
  if (!prefs) return;
  try {
    await prefs.remove({ key: NATIVE_AUTH_PREFS_KEY });
  } catch {
    // Ignore cleanup error
  }
}

async function ensureNativeTokenLoaded(): Promise<string> {
  if (inMemorySessionToken) return inMemorySessionToken;
  const restored = await loadNativeSession();
  if (restored) {
    inMemorySessionToken = restored.token;
    inMemoryCustomer = restored.customer;
    return restored.token;
  }
  return '';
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
        const data = (await res.json()) as {
          authenticated: boolean;
          customer?: Partial<CustomerProfile>;
        };
        backendAuthenticatedState = Boolean(data.authenticated);
        return data;
      }
    } catch {
      backendAuthenticatedState = false;
      return { authenticated: false };
    }
    backendAuthenticatedState = false;
    return { authenticated: false };
  }

  const restoredToken = await ensureNativeTokenLoaded();

  return {
    authenticated: Boolean(restoredToken && inMemoryCustomer?.phone),
    customer: inMemoryCustomer ?? undefined,
  };
}

async function isBackendSessionAuthenticated(): Promise<boolean> {
  if (backendAuthenticatedState !== null) {
    return backendAuthenticatedState;
  }
  if (!pendingBackendSessionCheck) {
    pendingBackendSessionCheck = getSessionStatus()
      .then((s) => Boolean(s.authenticated))
      .catch(() => false)
      .finally(() => {
        pendingBackendSessionCheck = null;
      });
  }
  return pendingBackendSessionCheck;
}

export async function logoutSession(): Promise<void> {
  inMemorySessionToken = '';
  inMemoryCustomer = null;
  backendAuthenticatedState = false;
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

function normalizeInlineBundleProducts(raw: unknown): AppProduct[] {
  if (!Array.isArray(raw)) return [];
  const mapped: AppProduct[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if ('visualKey' in rec && typeof rec.price === 'number' && typeof rec.inStock === 'boolean') {
      mapped.push(rec as unknown as AppProduct);
    } else {
      mapped.push(mapWooProductToAppProduct(rec as unknown as WooProductRaw));
    }
  }
  return mapped;
}

function sanitizeSameOriginStaticUrl(rawUrl: unknown): string | undefined {
  const safe = sanitizeSafeUpdateUrl(typeof rawUrl === 'string' ? rawUrl : undefined);
  if (!safe) return undefined;
  try {
    const parsed = new URL(safe);
    const allowedOrigin = new URL(DEFAULT_WP_SITE_URL).origin;
    if (parsed.origin !== allowedOrigin || !parsed.pathname.endsWith('.json')) {
      return undefined;
    }
    return safe;
  } catch {
    return undefined;
  }
}

function normalizeRemoteConfigPayload(raw: Partial<ZabiloRemoteConfig>): ZabiloRemoteConfig {
  return {
    ...SEED_REMOTE_CONFIG,
    ...raw,
    pluginDetected: Boolean(raw.pluginDetected ?? true),
    banners: Array.isArray(raw.banners) ? raw.banners : SEED_REMOTE_CONFIG.banners,
    delivery: {
      ...SEED_REMOTE_CONFIG.delivery,
      ...(raw.delivery || {}),
      slots:
        Array.isArray(raw.delivery?.slots) && raw.delivery.slots.length > 0
          ? raw.delivery.slots
          : SEED_REMOTE_CONFIG.delivery.slots,
    },
    bundles: normalizePromoBundles(raw.bundles),
    bundleProducts: normalizeInlineBundleProducts(
      (raw as { bundleProducts?: unknown }).bundleProducts
    ),
    staticCatalogUrl: sanitizeSameOriginStaticUrl(
      (raw as { staticCatalogUrl?: unknown }).staticCatalogUrl
    ),
    personalBundle: (() => {
      const pb = (raw as { personalBundle?: { enabled?: unknown; discountPercent?: unknown } }).personalBundle;
      if (!pb || typeof pb !== 'object') {
        return { enabled: true, discountPercent: 0 };
      }
      const pct = Number(pb.discountPercent);
      return {
        enabled: pb.enabled !== false,
        discountPercent: Number.isFinite(pct) ? Math.max(0, Math.min(50, Math.round(pct))) : 0,
      };
    })(),
    cashback:
      raw.cashback && typeof raw.cashback === 'object'
        ? {
            ...SEED_REMOTE_CONFIG.cashback!,
            ...raw.cashback,
          }
        : SEED_REMOTE_CONFIG.cashback,
    loyalty:
      raw.loyalty && typeof raw.loyalty === 'object'
        ? {
            ...DEFAULT_LOYALTY_CONFIG,
            ...raw.loyalty,
          }
        : DEFAULT_LOYALTY_CONFIG,
    aiAssistant:
      raw.aiAssistant && typeof raw.aiAssistant === 'object'
        ? { enabled: Boolean(raw.aiAssistant.enabled) }
        : { enabled: false },
  };
}

export function readCachedRemoteConfig(): ZabiloRemoteConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.remoteConfig);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ZabiloRemoteConfig> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.pluginDetected) {
      return null;
    }
    return normalizeRemoteConfigPayload(parsed);
  } catch {
    return null;
  }
}

function persistCachedRemoteConfig(cfg: ZabiloRemoteConfig): void {
  if (typeof window === 'undefined' || !cfg.pluginDetected) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.remoteConfig, JSON.stringify(cfg));
  } catch {
    // Ignore quota errors
  }
}

export async function getRemoteConfig(): Promise<ZabiloRemoteConfig> {
  if (await hasBackendServer()) {
    const res = await fetchJsonWithRetry<Partial<ZabiloRemoteConfig>>(
      '/api/store/remote-config',
      { timeoutMs: 18000, retries: 1, retryDelayMs: 700 }
    );
    if (res.ok && res.data) {
      const normalized = normalizeRemoteConfigPayload(res.data);
      persistCachedRemoteConfig(normalized);
      return normalized;
    }
    return readCachedRemoteConfig() || SEED_REMOTE_CONFIG;
  }

  const res = await fetchJsonWithRetry<Partial<ZabiloRemoteConfig>>(
    `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/config`,
    { timeoutMs: 18000, retries: 2, retryDelayMs: 900 }
  );
  if (res.ok && res.data) {
    const normalized = normalizeRemoteConfigPayload(res.data);
    persistCachedRemoteConfig(normalized);
    return normalized;
  }

  return readCachedRemoteConfig() || SEED_REMOTE_CONFIG;
}

export async function getAppVersionConfig(): Promise<ZabiloRemoteConfig['appUpdate']> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/app/version', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          appUpdate?: ZabiloRemoteConfig['appUpdate'];
        };
        if (data?.appUpdate) return data.appUpdate;
      }
    } catch {
      // Fall through to remote config
    }
  } else {
    try {
      const controller = new AbortController();
      const timeoutId = globalThis.setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/app-version`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      globalThis.clearTimeout(timeoutId);
      if (res.ok) {
        return (await res.json()) as ZabiloRemoteConfig['appUpdate'];
      }
    } catch {
      // Fall through to remote config
    }
  }

  const remote = await getRemoteConfig();
  return remote.appUpdate || SEED_REMOTE_CONFIG.appUpdate;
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
  isNewUser?: boolean;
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
        isNewUser?: boolean;
        message?: string;
        customer?: Partial<CustomerProfile>;
      };
      if (res.ok && data.ok) {
        backendAuthenticatedState = true;
      }
      return {
        ok: Boolean(res.ok && data.ok),
        isNewUser: typeof data.isNewUser === 'boolean' ? data.isNewUser : undefined,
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
      isNewUser?: boolean;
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
        walletBalance:
          typeof data.customer?.walletBalance === 'number'
            ? data.customer.walletBalance
            : 0,
        addresses: Array.isArray(data.customer?.addresses)
          ? data.customer.addresses
          : undefined,
      };
      if (data.token) {
        await saveNativeSession(data.token, inMemoryCustomer);
      }
    }
    return {
      ok: Boolean(res.ok && data.ok),
      isNewUser: typeof data.isNewUser === 'boolean' ? data.isNewUser : undefined,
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
    if (!(await isBackendSessionAuthenticated())) {
      return { ok: false };
    }
    try {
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

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return { ok: false };
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/profile`, {
      headers: buildWpCustomerHeaders(token),
    });
    if (res.status === 401) {
      try {
        const errData = (await res.json()) as { code?: string };
        if (errData?.code === 'zabilo_invalid_token') {
          inMemorySessionToken = '';
          inMemoryCustomer = null;
          await clearNativeSession();
        }
      } catch {
        // Keep stored native session if 401 body wasn't JSON
      }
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
        walletBalance:
          typeof data.customer.walletBalance === 'number'
            ? data.customer.walletBalance
            : (inMemoryCustomer?.walletBalance ?? 0),
        addresses: Array.isArray(data.customer.addresses)
          ? data.customer.addresses
          : inMemoryCustomer?.addresses,
      };
      await saveNativeSession(token, inMemoryCustomer);
      return { ok: true, customer: inMemoryCustomer };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function getCustomerAddresses(): Promise<DeliveryAddress[]> {
  if (await hasBackendServer()) {
    if (!(await isBackendSessionAuthenticated())) {
      return readStorage<DeliveryAddress[]>('zabilo_addresses_v1', []);
    }
    try {
      const res = await fetch('/api/store/addresses', {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          addresses?: DeliveryAddress[];
        };
        if (Array.isArray(data.addresses)) {
          return data.addresses;
        }
      }
    } catch {
      // Fallback below
    }
  }

  const token = await ensureNativeTokenLoaded();
  const phoneKey = inMemoryCustomer?.phone
    ? `zabilo_addresses_${normalizeIranPhone(inMemoryCustomer.phone)}`
    : '';
  const localCached = phoneKey ? readStorage<DeliveryAddress[]>(phoneKey, []) : [];

  if (!token) {
    return localCached;
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/addresses`, {
      headers: buildWpCustomerHeaders(token),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        addresses?: DeliveryAddress[];
      };
      if (data.ok && Array.isArray(data.addresses)) {
        if (phoneKey) {
          writeStorage(phoneKey, data.addresses);
        }
        return data.addresses;
      }
    }
  } catch {
    // Keep offline cached addresses on network error
  }

  return localCached;
}

export async function saveCustomerAddresses(
  addresses: DeliveryAddress[]
): Promise<{ ok: boolean; addresses: DeliveryAddress[] }> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/addresses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ addresses }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          addresses?: DeliveryAddress[];
        };
        return {
          ok: Boolean(data.ok),
          addresses: Array.isArray(data.addresses) ? data.addresses : addresses,
        };
      }
    } catch {
      // Fall back to direct/local below
    }
  }

  const phoneKey = inMemoryCustomer?.phone
    ? `zabilo_addresses_${normalizeIranPhone(inMemoryCustomer.phone)}`
    : '';
  if (phoneKey) {
    writeStorage(phoneKey, addresses);
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return { ok: true, addresses };
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/addresses`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ addresses }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        addresses?: DeliveryAddress[];
      };
      const cleanList = Array.isArray(data.addresses) ? data.addresses : addresses;
      if (phoneKey) {
        writeStorage(phoneKey, cleanList);
      }
      return { ok: Boolean(data.ok), addresses: cleanList };
    }
  } catch {
    // Kept locally on transient offline error
  }

  return { ok: true, addresses };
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

  const token = await ensureNativeTokenLoaded();
  if (token) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/profile`, {
        method: 'POST',
        headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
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
            walletBalance:
              typeof data.customer.walletBalance === 'number'
                ? data.customer.walletBalance
                : (inMemoryCustomer?.walletBalance ?? 0),
            addresses: Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : inMemoryCustomer?.addresses,
          };
          await saveNativeSession(token, inMemoryCustomer);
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

export function readCachedStoreCatalog(allowStale = false): CatalogResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    const parsed = parseCachedCatalog(raw, allowStale ? 0 : 24 * 60 * 60 * 1000);
    if (!parsed) return null;
    return {
      source: 'wordpress',
      products: parsed.products,
      categories: parsed.categories,
      lastSyncAt: parsed.syncedAt,
    };
  } catch {
    return null;
  }
}

function persistCachedStoreCatalog(data: CatalogResponse): void {
  if (typeof window === 'undefined') return;
  if (data.source !== 'wordpress' || !Array.isArray(data.products) || data.products.length === 0) {
    return;
  }
  try {
    const syncedAt =
      data.lastSyncAt ||
      (data as { syncedAt?: string }).syncedAt ||
      new Date().toISOString();
    const serialized = serializeCachedCatalog({
      products: data.products,
      categories: Array.isArray(data.categories) ? data.categories : [],
      syncedAt,
    });
    window.localStorage.setItem(CATALOG_CACHE_KEY, serialized);
  } catch {
    // Ignore localStorage quota or private-mode errors
  }
}

async function fetchJsonWithRetry<T>(
  url: string,
  options: { timeoutMs: number; retries?: number; retryDelayMs?: number }
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const maxAttempts = Math.max(1, (options.retries ?? 0) + 1);
  let lastStatus = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      lastStatus = res.status;
      if (res.ok) {
        const data = (await res.json()) as T;
        return { ok: true, status: res.status, data };
      }
      // Retry only on transient server/rate-limit errors
      if ((res.status >= 500 || res.status === 429) && attempt + 1 < maxAttempts) {
        await new Promise((r) => globalThis.setTimeout(r, options.retryDelayMs ?? 900));
        continue;
      }
      return { ok: false, status: res.status, data: null };
    } catch {
      lastStatus = 0;
      if (attempt + 1 < maxAttempts) {
        await new Promise((r) => globalThis.setTimeout(r, options.retryDelayMs ?? 900));
        continue;
      }
    } finally {
      globalThis.clearTimeout(timeoutId);
    }
  }

  return { ok: false, status: lastStatus, data: null };
}

export async function fetchProductsByIds(ids: number[]): Promise<AppProduct[]> {
  const uniqueIds = Array.from(
    new Set(ids.map((id) => Math.round(Number(id) || 0)).filter((id) => id > 0))
  ).slice(0, 50);
  if (uniqueIds.length === 0) return [];

  const res = await fetchJsonWithRetry<WooStoreProductRaw[]>(
    `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?include=${uniqueIds.join(',')}&per_page=${uniqueIds.length}`,
    { timeoutMs: 12000, retries: 1, retryDelayMs: 600 }
  );
  if (res.ok && Array.isArray(res.data)) {
    return res.data.map(mapWooStoreProductToAppProduct);
  }
  return [];
}

export async function getStoreCatalog(
  forceSync = false,
  options?: { onPartial?: (partial: CatalogResponse) => void; staticCatalogUrl?: string }
): Promise<CatalogResponse> {
  if (await hasBackendServer()) {
    try {
      const res = await fetchJsonWithRetry<CatalogResponse>(
        `/api/store/catalog${forceSync ? '?sync=1' : ''}`,
        { timeoutMs: 25000, retries: 1, retryDelayMs: 600 }
      );
      if (res.ok && res.data) {
        persistCachedStoreCatalog(res.data);
        return res.data;
      }
    } catch {
      // Fall through to direct WordPress endpoints
    }
  }

  const fetchAllDirectStoreCategories = async (
    timeoutMs = 15000,
    retries = 1,
    retryDelayMs = 700
  ): Promise<AppCategory[]> => {
    const collected: WooCategoryRaw[] = [];
    for (let page = 1; page <= 5; page += 1) {
      const pageRes = await fetchJsonWithRetry<WooCategoryRaw[]>(
        `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products/categories?per_page=100&page=${page}`,
        { timeoutMs, retries, retryDelayMs }
      );
      if (!pageRes.ok || !Array.isArray(pageRes.data) || pageRes.data.length === 0) break;
      collected.push(...pageRes.data);
      if (pageRes.data.length < 100) break;
    }
    return collected
      .filter(isValidWooCategory)
      .map((c, idx) => mapWooCategoryToAppCategory(c, idx));
  };

  let cachedStoreCatsRef: AppCategory[] | null = null;
  const ensureCategoriesHaveParents = async (cats: AppCategory[]): Promise<AppCategory[]> => {
    if (cats.length === 0) return cats;
    if (cats.some((c) => typeof c.parentId === 'number' && c.parentId > 0)) {
      return cats;
    }
    if (!cachedStoreCatsRef || cachedStoreCatsRef.length === 0) {
      cachedStoreCatsRef = await fetchAllDirectStoreCategories(12000, 0, 500);
    }
    return cachedStoreCatsRef.length > 0
      ? mergeCategoryParentIds(cats, cachedStoreCatsRef)
      : cats;
  };

  // Fast progressive first-paint for mobile/direct WordPress mode:
  // WooCommerce Store API categories + first 80 products is ~250KB (~2s) vs 5.7MB full catalog.
  let partialResult: CatalogResponse | null = null;
  if (options?.onPartial) {
    try {
      const [fastCats, fastProdsRes] = await Promise.all([
        fetchAllDirectStoreCategories(15000, 1, 700),
        fetchJsonWithRetry<WooStoreProductRaw[]>(
          `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?per_page=80`,
          { timeoutMs: 15000, retries: 1, retryDelayMs: 700 }
        ),
      ]);
      if (fastCats.length > 0) {
        cachedStoreCatsRef = fastCats;
      }
      const fastProds =
        fastProdsRes.ok && Array.isArray(fastProdsRes.data)
          ? fastProdsRes.data.map(mapWooStoreProductToAppProduct)
          : [];

      if (fastCats.length > 0 || fastProds.length > 0) {
        partialResult = {
          source: 'wordpress',
          products: fastProds,
          categories: fastCats,
          lastSyncAt: new Date().toISOString(),
        };
        if (fastProds.length > 0) {
          persistCachedStoreCatalog(partialResult);
        }
        options.onPartial(partialResult);
      }
    } catch {
      // Continue to full bridge catalog fetch below
    }
  }

  const safeStaticUrl = !forceSync
    ? sanitizeSameOriginStaticUrl(options?.staticCatalogUrl)
    : undefined;
  if (safeStaticUrl) {
    const staticRes = await fetchJsonWithRetry<{
      ok?: boolean;
      products?: WooProductRaw[];
      categories?: WooCategoryRaw[];
    }>(safeStaticUrl, {
      timeoutMs: 25000,
      retries: 0,
    });
    if (staticRes.ok && staticRes.data?.ok && Array.isArray(staticRes.data.products)) {
      const staticCatsRaw = Array.isArray(staticRes.data.categories)
        ? staticRes.data.categories
            .filter(isValidWooCategory)
            .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
        : partialResult?.categories || [];
      const staticResult: CatalogResponse = {
        source: 'wordpress',
        products: staticRes.data.products.map(mapWooProductToAppProduct),
        categories: await ensureCategoriesHaveParents(staticCatsRaw),
        lastSyncAt: new Date().toISOString(),
      };
      persistCachedStoreCatalog(staticResult);
      return staticResult;
    }
  }

  const fullQs = new URLSearchParams();
  if (forceSync) fullQs.set('sync', '1');
  fullQs.set('compact', '1');
  const fullCatalogRes = await fetchJsonWithRetry<{
    ok?: boolean;
    products?: WooProductRaw[];
    categories?: WooCategoryRaw[];
  }>(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/catalog?${fullQs.toString()}`, {
    timeoutMs: 30000,
    retries: 1,
    retryDelayMs: 1200,
  });

  if (fullCatalogRes.ok && fullCatalogRes.data?.ok && Array.isArray(fullCatalogRes.data.products)) {
    const bridgeCatsRaw = Array.isArray(fullCatalogRes.data.categories)
      ? fullCatalogRes.data.categories
          .filter(isValidWooCategory)
          .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
      : partialResult?.categories || [];
    const result: CatalogResponse = {
      source: 'wordpress',
      products: fullCatalogRes.data.products.map(mapWooProductToAppProduct),
      categories: await ensureCategoriesHaveParents(bridgeCatsRaw),
      lastSyncAt: new Date().toISOString(),
    };
    persistCachedStoreCatalog(result);
    return result;
  }

  // If the fast Store API batch already succeeded, keep it instead of failing the home screen.
  if (partialResult && (partialResult.products.length > 0 || partialResult.categories.length > 0)) {
    return partialResult;
  }

  // Fallback to WooCommerce public Store API (/wc/store/v1) with retries (even if bridge timed out)
  const [storeProdRes, storeCats] = await Promise.all([
    fetchJsonWithRetry<WooStoreProductRaw[]>(
      `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?per_page=100`,
      { timeoutMs: 18000, retries: 1, retryDelayMs: 800 }
    ),
    fetchAllDirectStoreCategories(18000, 1, 800),
  ]);

  if (storeProdRes.ok && Array.isArray(storeProdRes.data)) {
    const result: CatalogResponse = {
      source: 'wordpress',
      products: storeProdRes.data.map(mapWooStoreProductToAppProduct),
      categories: storeCats,
      lastSyncAt: new Date().toISOString(),
    };
    persistCachedStoreCatalog(result);
    return result;
  }

  if (storeCats.length > 0) {
    return {
      source: 'wordpress',
      products: [],
      categories: storeCats,
      lastSyncAt: new Date().toISOString(),
    };
  }

  return {
    source: fullCatalogRes.status === 404 ? 'unconfigured' : 'error',
    products: [],
    categories: [],
    warning:
      fullCatalogRes.status === 404
        ? 'فروشگاه زبیلو موقتاً در حال بروزرسانی است.'
        : fullCatalogRes.status > 0
          ? `خطا در دریافت محصولات از فروشگاه زبیلو (کد ${fullCatalogRes.status}).`
          : 'ارتباط با فروشگاه زبیلو برقرار نشد. اینترنت خود را بررسی کنید.',
  };
}

export async function fetchStoreProductsByFilter(params: {
  categoryId?: string;
  slug?: string;
  wpCategoryId?: number;
  categoryName?: string;
  search?: string;
}): Promise<{ ok: boolean; products: AppProduct[] }> {
  const categoryId = String(params.categoryId || '').trim();
  const slug = String(params.slug || '').trim();
  const wpCategoryId =
    typeof params.wpCategoryId === 'number' &&
    Number.isFinite(params.wpCategoryId) &&
    params.wpCategoryId > 0
      ? Math.round(params.wpCategoryId)
      : 0;
  const categoryName = String(params.categoryName || '').trim();
  const search = String(params.search || '').trim();

  if (await hasBackendServer()) {
    try {
      const qs = new URLSearchParams();
      if (categoryId) qs.set('categoryId', categoryId);
      if (slug) qs.set('slug', slug);
      if (wpCategoryId > 0) qs.set('wpCategoryId', String(wpCategoryId));
      if (categoryName) qs.set('categoryName', categoryName);
      if (search) qs.set('search', search);
      const res = await fetch(`/api/store/products?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; products?: AppProduct[] };
        if (Array.isArray(data.products)) {
          return { ok: data.ok !== false, products: data.products };
        }
      }
    } catch {
      // Fall through to direct WooCommerce requests
    }
  }

  const hasCategoryFilter = Boolean(categoryId || slug || wpCategoryId > 0 || categoryName);
  const hasSearchFilter = search.length > 0;
  const bridgeCategoryToken =
    wpCategoryId > 0 ? String(wpCategoryId) : slug || categoryId || categoryName;

  try {
    const bridgeParams = new URLSearchParams();
    if (hasCategoryFilter && bridgeCategoryToken) {
      bridgeParams.set('category', bridgeCategoryToken);
    }
    if (hasSearchFilter) {
      bridgeParams.set('search', search);
    }
    const bridgeQs = bridgeParams.toString();
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 9000);
    const bridgeRes = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/catalog${bridgeQs ? `?${bridgeQs}` : ''}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    globalThis.clearTimeout(timeoutId);

    if (bridgeRes.ok) {
      const data = (await bridgeRes.json()) as {
        ok?: boolean;
        products?: WooProductRaw[];
        filteredByCategory?: boolean;
        filteredBySearch?: boolean;
      };
      const categoryHonored = !hasCategoryFilter || data.filteredByCategory === true;
      const searchHonored = !hasSearchFilter || data.filteredBySearch === true;
      if (data.ok && Array.isArray(data.products) && categoryHonored && searchHonored) {
        return {
          ok: true,
          products: data.products.map(mapWooProductToAppProduct),
        };
      }
    }
  } catch {
    // Fall through to WooCommerce public Store API
  }

  let resolvedWpCategoryId = wpCategoryId;
  if (resolvedWpCategoryId <= 0 && hasCategoryFilter) {
    for (const candidate of [categoryId, slug]) {
      if (/^\d+$/.test(candidate)) {
        resolvedWpCategoryId = Number(candidate);
        break;
      }
    }
  }

  if (resolvedWpCategoryId <= 0 && hasCategoryFilter) {
    try {
      const catRes = await fetch(
        `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products/categories?per_page=100`,
        { headers: { Accept: 'application/json' } }
      );
      if (catRes.ok) {
        const rawCats = (await catRes.json()) as WooCategoryRaw[];
        if (Array.isArray(rawCats)) {
          const targetTokens = new Set<string>();
          for (const cand of [categoryId, slug]) {
            if (!cand) continue;
            targetTokens.add(cand.toLowerCase());
            const dec = safeDecodeSlug(cand);
            if (dec) targetTokens.add(dec);
          }
          const cleanTargetName = categoryName.toLowerCase();
          const foundCat = rawCats.find((c) => {
            const rawSlug = String(c.slug || '').trim().toLowerCase();
            const decSlug = safeDecodeSlug(c.slug);
            const cName = String(c.name || '').trim().toLowerCase();
            return (
              (rawSlug && targetTokens.has(rawSlug)) ||
              (decSlug && targetTokens.has(decSlug)) ||
              (cleanTargetName && cName === cleanTargetName)
            );
          });
          if (foundCat && foundCat.id > 0) {
            resolvedWpCategoryId = foundCat.id;
          }
        }
      }
    } catch {
      // Ignore lookup error
    }
  }

  if (!hasCategoryFilter || resolvedWpCategoryId > 0 || hasSearchFilter) {
    try {
      const collected: WooStoreProductRaw[] = [];
      for (let page = 1; page <= 3; page++) {
        const qs = new URLSearchParams({
          per_page: '100',
          page: String(page),
        });
        if (resolvedWpCategoryId > 0) {
          qs.set('category', String(resolvedWpCategoryId));
        }
        if (hasSearchFilter) {
          qs.set('search', search);
        }
        const storeRes = await fetch(
          `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products?${qs.toString()}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!storeRes.ok) break;
        const pageItems = (await storeRes.json()) as WooStoreProductRaw[];
        if (!Array.isArray(pageItems) || pageItems.length === 0) break;
        collected.push(...pageItems);
        if (pageItems.length < 100) break;
      }
      return {
        ok: true,
        products: collected.map(mapWooStoreProductToAppProduct),
      };
    } catch {
      // Network error
    }
  }

  return { ok: false, products: [] };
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

  const token = await ensureNativeTokenLoaded();
  const phoneFilter = inMemoryCustomer?.phone
    ? normalizeIranPhone(inMemoryCustomer.phone)
    : '';
  const allLocalOrders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  const userLocalOrders = phoneFilter
    ? allLocalOrders.filter((o) => normalizeIranPhone(o.customerPhone) === phoneFilter)
    : allLocalOrders;

  if (!token) {
    return userLocalOrders;
  }

  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
      headers: buildWpCustomerHeaders(token),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; orders?: WooOrderRaw[] };
      if (data.ok && Array.isArray(data.orders)) {
        const mapped = data.orders.map(mapWooOrderToAppOrder);
        const wpOrderIds = new Set(mapped.map((o) => o.wpOrderId));
        const unsyncedLocals = userLocalOrders.filter(
          (o) => !o.wpSynced && (!o.wpOrderId || !wpOrderIds.has(o.wpOrderId))
        );
        const combined = [...unsyncedLocals, ...mapped];
        const otherUsers = phoneFilter
          ? allLocalOrders.filter((o) => normalizeIranPhone(o.customerPhone) !== phoneFilter)
          : [];
        writeStorage(STORAGE_KEYS.orders, [...combined, ...otherUsers]);
        return combined;
      }
    }
  } catch {
    // Keep locally saved orders on transient offline error
  }

  return userLocalOrders;
}

export function getPaymentReturnUrl(): string {
  if (typeof window === 'undefined') return '';
  if (isNativeCapacitorRuntime()) {
    return 'zebilo://payment-result';
  }
  const origin = window.location.origin;
  return /^https?:\/\//i.test(origin) ? `${origin}/` : '';
}

export async function createStoreOrder(
  payload: CreateOrderPayload
): Promise<{
  ok: boolean;
  order?: AppOrder;
  walletBalance?: number;
  loyaltyBalance?: number;
  payment?: PaymentSessionInfo;
  message?: string;
}> {
  const idempotencyKey =
    payload.idempotencyKey ||
    `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const paymentReturnUrl = payload.paymentReturnUrl || getPaymentReturnUrl();
  const bodyPayload = { ...payload, idempotencyKey, paymentReturnUrl };

  if (await hasBackendServer()) {
    const res = await fetch('/api/store/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify(bodyPayload),
    });
    return (await res.json()) as {
      ok: boolean;
      order?: AppOrder;
      walletBalance?: number;
      loyaltyBalance?: number;
      payment?: PaymentSessionInfo;
      message?: string;
    };
  }

  if (!payload.items || payload.items.length === 0) {
    return { ok: false, message: 'سبد خرید خالی است.' };
  }
  const outOfStockEntry = payload.items.find((entry) => !entry.product?.inStock);
  if (outOfStockEntry) {
    return {
      ok: false,
      message: `محصول «${outOfStockEntry.product.name}» در حال حاضر ناموجود است.`,
    };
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
      bundles: remoteConfig.bundles,
    }
  );
  const offlineCashback = calculateOrderCashback(summary.subtotal, remoteConfig.cashback);

  const storedWallet = readStorage<WalletSummary>(STORAGE_KEYS.wallet, {
    balance: 0,
    transactions: [],
    referralConfig: SEED_REFERRAL_CONFIG,
    referrals: [],
  });
  const cachedBalance = Number(
    inMemoryCustomer?.walletBalance ?? storedWallet.balance ?? 0
  );
  const useWalletFlag = Boolean(payload.useWallet) || payload.paymentMethod === 'wallet';
  const offlineSplit = computeWalletSplit(cachedBalance, summary.totalPayable, useWalletFlag);
  const offlineEffectiveMethod: PaymentMethodId = offlineSplit.coveredByWalletFull
    ? 'wallet'
    : 'online';
  const offlinePaymentTitle =
    offlineSplit.walletUsed > 0 && offlineSplit.remainingPayable > 0
      ? `${getPaymentMethodTitle(offlineEffectiveMethod)} (مابقی پس از کسر کیف پول)`
      : getPaymentMethodTitle(offlineEffectiveMethod);

  const hasValidCoords = isValidCoordinatePair(payload.address.lat, payload.address.lng);
  const now = new Date();
  const tehranDateInfo = getTehranClockParts(
    now,
    payload.deliverySlot.isSameDay === false ? 1 : 0
  );
  const resolvedDeliveryDate = payload.deliverySlot.deliveryDate || tehranDateInfo.ymd;
  const resolvedJalaliYmd =
    payload.deliverySlot.deliveryDateJalali || tehranDateInfo.jalaliYmd;
  const resolvedJalaliLabel =
    payload.deliverySlot.deliveryDateLabel || tehranDateInfo.jalaliLabel;
  const resolvedWindowLabel = resolvedJalaliLabel
    ? `${payload.deliverySlot.dayLabel} · ${resolvedJalaliLabel} (${payload.deliverySlot.timeLabel})`
    : `${payload.deliverySlot.dayLabel} (${payload.deliverySlot.timeLabel})`;
  const orderIdNum = Math.floor(4280 + Math.random() * 5000);
  const newOrder: AppOrder = {
    id: `ord-${Date.now()}`,
    orderNumber: String(orderIdNum),
    wpSynced: false,
    createdAtLabel: 'هم‌اکنون',
    createdAtIso: now.toISOString(),
    status: offlineEffectiveMethod === 'online' ? 'pending' : 'processing',
    deliveryWindowLabel: resolvedWindowLabel,
    deliverySlotId: payload.deliverySlot.id,
    deliveryDate: resolvedDeliveryDate,
    deliveryDateJalali: resolvedJalaliYmd,
    deliveryDateLabel: resolvedJalaliLabel,
    shippingMethod,
    paymentMethod: offlineEffectiveMethod,
    paymentMethodTitle: offlinePaymentTitle,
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
    ...(payload.isOtherRecipient && payload.recipientName && payload.recipientPhone
      ? {
          isOtherRecipient: true,
          recipientName: payload.recipientName.trim(),
          recipientPhone: normalizeIranPhone(payload.recipientPhone),
        }
      : {}),
    couponCode: coupon?.code,
    substitutionPolicy: payload.substitutionPolicy || 'call_first',
    subtotal: summary.subtotal,
    shippingFee: summary.shippingFee,
    discountAmount: summary.discountAmount,
    ...(summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0
      ? { bundleDiscountAmount: summary.bundleDiscountAmount }
      : {}),
    ...(offlineCashback.eligible && offlineCashback.amount > 0
      ? { cashbackEarned: offlineCashback.amount }
      : {}),
    ...(offlineSplit.walletUsed > 0 ? { walletUsed: offlineSplit.walletUsed } : {}),
    totalAmount: offlineSplit.remainingPayable,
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

  const sessionToken = await ensureNativeTokenLoaded();
  if (sessionToken) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
        method: 'POST',
        headers: buildWpCustomerHeaders(sessionToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          customerName: payload.customerName,
          address: payload.address,
          deliverySlot: payload.deliverySlot,
          shippingMethod,
          paymentMethod: payload.paymentMethod,
          ...(payload.paymentGateway === 'zarinpal' ||
          payload.paymentGateway === 'aqayepardakht' ||
          payload.paymentGateway === 'behpardakht'
            ? { paymentGateway: payload.paymentGateway }
            : {}),
          useWallet: Boolean(payload.useWallet),
          ...(typeof payload.loyaltyPointsToRedeem === 'number' && payload.loyaltyPointsToRedeem > 0
            ? { loyaltyPointsToRedeem: Math.floor(payload.loyaltyPointsToRedeem) }
            : {}),
          customerNote: payload.customerNote,
          ...(payload.isOtherRecipient && payload.recipientName && payload.recipientPhone
            ? {
                isOtherRecipient: true,
                recipientName: payload.recipientName.trim(),
                recipientPhone: normalizeIranPhone(payload.recipientPhone),
              }
            : {}),
          couponCode: coupon?.code,
          substitutionPolicy: payload.substitutionPolicy || 'call_first',
          idempotencyKey,
          paymentReturnUrl,
          items: payload.items.map((it) => ({
            productId: it.product.wpProductId || it.product.id,
            quantity: it.quantity,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        order?: WooOrderRaw;
        walletBalance?: number;
        loyaltyBalance?: number;
        payment?: PaymentSessionInfo;
        message?: string;
      };
      if (res.ok && data.ok && data.order) {
        const mapped = mapWooOrderToAppOrder(data.order);
        const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
        writeStorage(STORAGE_KEYS.orders, [mapped, ...existing]);
        if (typeof data.walletBalance === 'number' && inMemoryCustomer) {
          inMemoryCustomer = { ...inMemoryCustomer, walletBalance: data.walletBalance };
          await saveNativeSession(sessionToken, inMemoryCustomer);
        }
        return {
          ok: true,
          order: mapped,
          ...(typeof data.walletBalance === 'number'
            ? { walletBalance: data.walletBalance }
            : {}),
          ...(typeof data.loyaltyBalance === 'number'
            ? { loyaltyBalance: data.loyaltyBalance }
            : {}),
          ...(data.payment ? { payment: data.payment } : {}),
          message: data.payment?.required
            ? `سفارش #${toPersianDigits(mapped.orderNumber)} ثبت شد. در حال انتقال به درگاه پرداخت...`
            : `سفارش شما با کد #${toPersianDigits(mapped.orderNumber)} به‌صورت مستقیم و ایمن در فروشگاه ثبت شد.`,
        };
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 404) {
        return {
          ok: false,
          message: data.message || 'امکان ثبت سفارش در فروشگاه وجود نداشت.',
        };
      }
      if (res.status >= 500 && payload.paymentMethod !== 'wallet') {
        return {
          ok: false,
          message:
            data.message ||
            'خطای موقت در برقراری ارتباط با درگاه پرداخت یا سرور فروشگاه. لطفاً دوباره تلاش کنید.',
        };
      }
      newOrder.syncError =
        data.message ||
        (res.status === 404
          ? 'درگاه ثبت سفارش زبیلو در حال بروزرسانی است.'
          : 'خطا در ارسال سفارش به فروشگاه زبیلو.');
    } catch {
      if (payload.paymentMethod !== 'wallet') {
        return {
          ok: false,
          message:
            'پاسخ از درگاه پرداخت یا سرور فروشگاه دریافت نشد. لطفاً اتصال اینترنت را بررسی و دوباره تلاش کنید.',
        };
      }
      newOrder.syncError = 'عدم دسترسی موقت به فروشگاه زبیلو.';
    }
  } else {
    newOrder.syncError = 'برای ثبت نهایی سفارش در زبیلو، با شماره موبایل خود وارد شوید.';
  }

  let nextOfflineWalletBalance: number | undefined;
  if (offlineSplit.walletUsed > 0) {
    nextOfflineWalletBalance = Math.max(0, cachedBalance - offlineSplit.walletUsed);
    writeStorage(STORAGE_KEYS.wallet, {
      ...storedWallet,
      balance: nextOfflineWalletBalance,
      transactions: [
        {
          id: `tx-off-${Date.now()}`,
          amount: offlineSplit.walletUsed,
          type: 'debit',
          source: 'order',
          description: offlineSplit.coveredByWalletFull
            ? `پرداخت کامل سفارش #${newOrder.orderNumber}`
            : `کسر بخشی از مبلغ سفارش #${newOrder.orderNumber}`,
          createdAt: newOrder.createdAtIso || new Date().toISOString(),
        },
        ...(Array.isArray(storedWallet.transactions) ? storedWallet.transactions : []),
      ],
    });
    if (inMemoryCustomer) {
      inMemoryCustomer = { ...inMemoryCustomer, walletBalance: nextOfflineWalletBalance };
    }
  }

  const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  writeStorage(STORAGE_KEYS.orders, [newOrder, ...existing]);

  return {
    ok: true,
    order: newOrder,
    ...(typeof nextOfflineWalletBalance === 'number'
      ? { walletBalance: nextOfflineWalletBalance }
      : {}),
    message: newOrder.wpSynced
      ? `سفارش شما با کد #${toPersianDigits(newOrder.orderNumber)} ثبت شد.`
      : 'سفارش موقتاً ذخیره شد و به‌محض برقراری اتصال به زبیلو ارسال می‌شود.',
  };
}

export async function addItemsToActiveOrder(
  orderId: string,
  items: CartItem[]
): Promise<{ ok: boolean; order?: AppOrder; message?: string }> {
  const validItems = items.filter(
    (it) => it && it.product && it.product.inStock && it.product.price > 0 && it.quantity > 0
  );
  if (validItems.length === 0) {
    return { ok: false, message: 'کالای معتبری برای افزودن وجود ندارد.' };
  }

  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/orders/${encodeURIComponent(orderId)}/add-items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ items: validItems }),
      });
      return (await res.json()) as { ok: boolean; order?: AppOrder; message?: string };
    } catch {
      return { ok: false, message: 'خطا در افزودن اقلام به سفارش فعال.' };
    }
  }

  const orders = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
  const idx = orders.findIndex((o) => o.id === orderId || String(o.wpOrderId || '') === orderId);
  if (idx === -1) {
    return { ok: false, message: 'سفارش فعال مورد نظر پیدا نشد.' };
  }
  const target = orders[idx];
  if (!canAddItemsToOrder(target)) {
    return { ok: false, message: 'این سفارش وارد مرحله ارسال شده و قابل ویرایش نیست.' };
  }

  const token = await ensureNativeTokenLoaded();
  if (token && target.wpOrderId) {
    try {
      const res = await fetch(
        `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders/${target.wpOrderId}/add-items`,
        {
          method: 'POST',
          headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            items: validItems.map((it) => ({
              productId: it.product.wpProductId || it.product.id,
              quantity: it.quantity,
            })),
          }),
        }
      );
      if (res.status !== 404) {
        const data = (await res.json()) as { ok?: boolean; order?: WooOrderRaw; message?: string };
        if (res.ok && data.ok && data.order) {
          const mapped = mapWooOrderToAppOrder(data.order);
          orders[idx] = mapped;
          writeStorage(STORAGE_KEYS.orders, orders);
          return { ok: true, order: mapped, message: data.message };
        }
        return { ok: false, message: data.message || 'خطا در افزودن کالا به سفارش.' };
      }
    } catch {
      // Fallback to local update below
    }
  }

  const mergedItems = [...target.items];
  for (const entry of validItems) {
    const qty = Math.max(1, Math.min(50, Math.round(entry.quantity)));
    const itemIdx = mergedItems.findIndex((m) => m.productId === entry.product.id);
    if (itemIdx >= 0) {
      mergedItems[itemIdx] = { ...mergedItems[itemIdx], quantity: mergedItems[itemIdx].quantity + qty };
    } else {
      mergedItems.push({
        productId: entry.product.id,
        wpProductId: entry.product.wpProductId,
        name: entry.product.name,
        quantity: qty,
        unitPrice: entry.product.price,
        image: entry.product.image,
        visualKey: entry.product.visualKey,
      });
    }
  }
  const nextSubtotal = mergedItems.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const updated: AppOrder = {
    ...target,
    items: mergedItems,
    subtotal: nextSubtotal,
    totalAmount: Math.max(0, nextSubtotal + target.shippingFee - target.discountAmount - (target.walletUsed || 0)),
  };
  orders[idx] = updated;
  writeStorage(STORAGE_KEYS.orders, orders);
  return {
    ok: true,
    order: updated,
    message: `اقلام انتخاب‌شده به سفارش #${toPersianDigits(updated.orderNumber)} اضافه شدند.`,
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

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return {
      ok: false,
      message: 'برای ثبت مستقیم سفارش در فروشگاه، لطفاً با کد پیامکی وارد شوید.',
    };
  }

  const order = orders[idx];
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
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
          id: order.deliverySlotId || 'sync',
          dayLabel: order.deliveryWindowLabel,
          timeLabel: '',
          ...(order.deliveryDate ? { deliveryDate: order.deliveryDate } : {}),
          ...(order.deliveryDateJalali ? { deliveryDateJalali: order.deliveryDateJalali } : {}),
          ...(order.deliveryDateLabel ? { deliveryDateLabel: order.deliveryDateLabel } : {}),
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

export async function reportOutOfStockDemand(payload: {
  productId: number;
  wpProductId?: number;
  productName: string;
  source: 'watch' | 'view';
}): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!payload || !payload.productName?.trim()) return;
  try {
    const token = await ensureNativeTokenLoaded();
    const headers = token
      ? buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' })
      : { 'Content-Type': 'application/json', Accept: 'application/json' };
    await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/demand/restock`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        productId: Math.max(0, Math.floor(Number(payload.productId) || 0)),
        wpProductId: Math.max(0, Math.floor(Number(payload.wpProductId) || 0)),
        productName: payload.productName.trim().slice(0, 120),
        source: payload.source === 'watch' ? 'watch' : 'view',
      }),
    });
  } catch {
    // Silent fire-and-forget telemetry
  }
}

export async function sendCartHeartbeat(payload: {
  itemsCount: number;
  totalPrice: number;
  sampleItemName?: string;
}): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const token = await ensureNativeTokenLoaded();
  if (!token) return;
  try {
    const headers = buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' });
    await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/cart/heartbeat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        itemsCount: Math.max(0, Math.floor(Number(payload.itemsCount) || 0)),
        totalPrice: Math.max(0, Math.round(Number(payload.totalPrice) || 0)),
        sampleItemName: (payload.sampleItemName || '').trim().slice(0, 120),
      }),
    });
  } catch {
    // Silent fire-and-forget heartbeat
  }
}

export async function submitProductRequest(
  rawQuery: string,
  phone?: string
): Promise<{ ok: boolean; message: string }> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return { ok: false, message: 'نام محصول درخواستی باید حداقل ۲ حرف باشد.' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      message: 'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت را وصل کنید و دوباره تلاش کنید.',
    };
  }

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/product-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query, phone }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      return {
        ok: Boolean(res.ok && data.ok),
        message:
          data.message ||
          (res.ok
            ? `درخواست «${query}» ثبت شد و به تیم تامین ارسال گردید.`
            : 'ثبت درخواست محصول ناموفق بود. لطفاً دوباره تلاش کنید.'),
      };
    } catch {
      return {
        ok: false,
        message: 'ارتباط برای ثبت درخواست برقرار نشد. لطفاً دوباره تلاش کنید.',
      };
    }
  }

  const token = await ensureNativeTokenLoaded();
  const resolvedPhone = normalizeIranPhone(phone || inMemoryCustomer?.phone || '');
  try {
    const headers = token
      ? buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' })
      : { 'Content-Type': 'application/json', Accept: 'application/json' };

    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/product-request`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query,
        phone: resolvedPhone,
        customerName: inMemoryCustomer?.name || '',
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        message:
          data.message || 'ثبت درخواست محصول با خطا مواجه شد. لطفاً دوباره تلاش کنید.',
      };
    }

    const entries = readStorage<ProductRequestEntry[]>(STORAGE_KEYS.requests, []);
    entries.unshift({
      id: `req-${Date.now()}`,
      query,
      phone: resolvedPhone,
      createdAt: new Date().toISOString(),
    });
    writeStorage(STORAGE_KEYS.requests, entries.slice(0, 50));

    return {
      ok: true,
      message:
        data.message || `درخواست «${query}» با موفقیت ثبت شد و به زودی بررسی می‌شود.`,
    };
  } catch {
    return {
      ok: false,
      message: 'ارتباط با فروشگاه برای ارسال درخواست برقرار نشد. لطفاً اینترنت خود را بررسی کنید.',
    };
  }
}

export async function getStoreFaqs(): Promise<FaqItem[]> {
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/faqs', { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; faqs?: FaqItem[] };
        if (data.ok && Array.isArray(data.faqs)) {
          writeStorage(STORAGE_KEYS.faqs, data.faqs);
          return data.faqs;
        }
      }
    } catch {
      // Fallback below
    }
  } else {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/faqs`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; faqs?: FaqItem[] };
        if (data.ok && Array.isArray(data.faqs)) {
          writeStorage(STORAGE_KEYS.faqs, data.faqs);
          return data.faqs;
        }
      }
    } catch {
      // Fallback below
    }
  }
  return readStorage<FaqItem[]>(STORAGE_KEYS.faqs, SEED_FAQS);
}

export async function getProductReviews(productId: number): Promise<{
  ok: boolean;
  reviews: ProductReview[];
  summary: ProductReviewSummary;
  message?: string;
}> {
  const safeId = Math.max(0, Math.round(Number(productId || 0)));
  const cacheKey = `${STORAGE_KEYS.reviewsPrefix}${safeId}`;
  const cached = readStorage<ProductReview[]>(cacheKey, []);

  if (safeId <= 0) {
    return {
      ok: true,
      reviews: cached,
      summary: computeProductReviewSummary(cached),
    };
  }

  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/products/${safeId}/reviews`, {
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as {
          ok?: boolean;
          reviews?: ProductReview[];
          summary?: ProductReviewSummary;
        };
        if (data.ok && Array.isArray(data.reviews)) {
          const merged = mergeProductReviews(data.reviews, cached);
          writeStorage(cacheKey, merged);
          return {
            ok: true,
            reviews: merged,
            summary:
              data.summary && cached.length === 0
                ? data.summary
                : computeProductReviewSummary(merged),
          };
        }
      }
    } catch {
      // Fall through to direct WordPress fetch below
    }
  }

  try {
    const bridgeRes = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/products/${safeId}/reviews`,
      { headers: { Accept: 'application/json' } }
    );
    if (bridgeRes.ok) {
      const data = (await bridgeRes.json()) as {
        ok?: boolean;
        reviews?: ProductReview[];
        summary?: ProductReviewSummary;
      };
      if (data.ok && Array.isArray(data.reviews)) {
        const merged = mergeProductReviews(data.reviews, cached);
        writeStorage(cacheKey, merged);
        return {
          ok: true,
          reviews: merged,
          summary:
            data.summary && cached.length === 0
              ? data.summary
              : computeProductReviewSummary(merged),
        };
      }
    }

    if (bridgeRes.status === 404) {
      const storeRes = await fetch(
        `${DEFAULT_WP_SITE_URL}/wp-json/wc/store/v1/products/reviews?product_id=${safeId}&per_page=50`,
        { headers: { Accept: 'application/json' } }
      );
      if (storeRes.ok) {
        const rawList = (await storeRes.json()) as WooStoreReviewRaw[];
        if (Array.isArray(rawList)) {
          const mapped = rawList.map((raw) => mapWooStoreReviewToProductReview(raw, safeId));
          const merged = mergeProductReviews(mapped, cached);
          writeStorage(cacheKey, merged);
          return {
            ok: true,
            reviews: merged,
            summary: computeProductReviewSummary(merged),
          };
        }
      }
    }
  } catch {
    // Return cached list below
  }

  return {
    ok: cached.length > 0,
    reviews: cached,
    summary: computeProductReviewSummary(cached),
    ...(cached.length === 0
      ? { message: 'در حال حاضر امکان دریافت نظرات وجود ندارد.' }
      : {}),
  };
}

export async function submitProductReview(params: {
  productId: number;
  rating: number;
  comment: string;
}): Promise<{
  ok: boolean;
  review?: ProductReview;
  summary?: ProductReviewSummary;
  message?: string;
}> {
  const safeId = Math.max(0, Math.round(Number(params.productId || 0)));
  if (safeId <= 0) {
    return { ok: false, message: 'شناسه محصول معتبر نیست.' };
  }

  const check = validateProductReviewInput({
    rating: params.rating,
    comment: params.comment,
  });
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const cacheKey = `${STORAGE_KEYS.reviewsPrefix}${safeId}`;

  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/products/${safeId}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ rating: check.rating, comment: check.comment }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          review?: ProductReview;
          summary?: ProductReviewSummary;
          message?: string;
        };
        if (res.ok && data.ok && data.review) {
          const prev = readStorage<ProductReview[]>(cacheKey, []);
          const merged = mergeProductReviews(prev, [data.review]);
          writeStorage(cacheKey, merged);
          return {
            ok: true,
            review: data.review,
            summary: data.summary || computeProductReviewSummary(merged),
            message: data.message || 'نظر و امتیاز شما با موفقیت ثبت شد.',
          };
        }
        return {
          ok: false,
          message:
            data.message ||
            (res.status === 401
              ? 'برای ثبت نظر و امتیاز، لطفاً ابتدا وارد حساب کاربری خود شوید.'
              : 'ثبت دیدگاه ناموفق بود.'),
        };
      }
    } catch {
      return { ok: false, message: 'ارتباط برای ارسال دیدگاه برقرار نشد.' };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return {
      ok: false,
      message: 'برای ثبت نظر و امتیاز، لطفاً ابتدا وارد حساب کاربری خود شوید.',
    };
  }

  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/products/${safeId}/reviews`,
      {
        method: 'POST',
        headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ rating: check.rating, comment: check.comment }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      review?: ProductReview;
      summary?: ProductReviewSummary;
      message?: string;
    };
    if (res.ok && data.ok && data.review) {
      const prev = readStorage<ProductReview[]>(cacheKey, []);
      const merged = mergeProductReviews(prev, [data.review]);
      writeStorage(cacheKey, merged);
      return {
        ok: true,
        review: data.review,
        summary: data.summary || computeProductReviewSummary(merged),
        message: data.message || 'نظر و امتیاز شما با موفقیت ثبت شد.',
      };
    }
    return {
      ok: false,
      message:
        res.status === 404
          ? 'نسخه افزونه وردپرس برای ثبت دیدگاه از اپلیکیشن هنوز بروزرسانی نشده است.'
          : data.message || 'ثبت دیدگاه ناموفق بود.',
    };
  } catch {
    return {
      ok: false,
      message: 'ارتباط با فروشگاه برای ثبت دیدگاه برقرار نشد.',
    };
  }
}

export async function getSupportTickets(): Promise<SupportTicket[]> {
  if (await hasBackendServer()) {
    if (await isBackendSessionAuthenticated()) {
      try {
        const res = await fetch('/api/store/tickets', {
          headers: { Accept: 'application/json' },
          credentials: 'include',
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; tickets?: SupportTicket[] };
          if (data.ok && Array.isArray(data.tickets)) {
            writeStorage(STORAGE_KEYS.tickets, data.tickets);
            return data.tickets;
          }
        }
      } catch {
        // Fallback below
      }
    }
    return readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
  }

  const token = await ensureNativeTokenLoaded();
  if (token) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/tickets`, {
        headers: buildWpCustomerHeaders(token),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; tickets?: SupportTicket[] };
        if (data.ok && Array.isArray(data.tickets)) {
          writeStorage(STORAGE_KEYS.tickets, data.tickets);
          return data.tickets;
        }
      }
    } catch {
      // Fallback below
    }
  }
  return readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
}

export async function createSupportTicket(payload: {
  subject: string;
  message: string;
}): Promise<{ ok: boolean; ticket?: SupportTicket; message?: string }> {
  const subject = payload.subject.trim();
  const message = payload.message.trim();
  if (subject.length < 2) {
    return { ok: false, message: 'موضوع تیکت باید حداقل ۲ حرف باشد.' };
  }
  if (message.length < 5) {
    return { ok: false, message: 'متن پیام تیکت باید حداقل ۵ حرف باشد.' };
  }

  if (await hasBackendServer()) {
    if (await isBackendSessionAuthenticated()) {
      try {
        const res = await fetch('/api/store/tickets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          credentials: 'include',
          body: JSON.stringify({ subject, message }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          ticket?: SupportTicket;
          message?: string;
        };
        if (res.ok && data.ok && data.ticket) {
          const prev = readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
          writeStorage(STORAGE_KEYS.tickets, [data.ticket, ...prev.filter((t) => t.id !== data.ticket!.id)]);
          return { ok: true, ticket: data.ticket, message: data.message };
        }
        if (res.status !== 401) {
          return { ok: false, message: data.message || 'ثبت تیکت پشتیبانی ناموفق بود.' };
        }
      } catch {
        return { ok: false, message: 'ارتباط برای ارسال تیکت برقرار نشد.' };
      }
    }
    const localTicket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      phone: inMemoryCustomer?.phone || '',
      customerName: inMemoryCustomer?.name || 'کاربر زبیلو',
      subject,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    const prev = readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
    writeStorage(STORAGE_KEYS.tickets, [localTicket, ...prev]);
    return {
      ok: true,
      ticket: localTicket,
      message: 'تیکت شما ثبت شد و توسط تیم پشتیبانی پیگیری می‌شود.',
    };
  }

  const token = await ensureNativeTokenLoaded();
  if (token) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/tickets`, {
        method: 'POST',
        headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ subject, message }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        ticket?: SupportTicket;
        message?: string;
      };
      if (res.ok && data.ok && data.ticket) {
        const prev = readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
        writeStorage(STORAGE_KEYS.tickets, [data.ticket, ...prev.filter((t) => t.id !== data.ticket!.id)]);
        return { ok: true, ticket: data.ticket, message: data.message };
      }
      return { ok: false, message: data.message || 'ثبت تیکت پشتیبانی ناموفق بود.' };
    } catch {
      return { ok: false, message: 'ارتباط برای ارسال تیکت برقرار نشد. اینترنت خود را بررسی کنید.' };
    }
  }

  const localTicket: SupportTicket = {
    id: `tkt-${Date.now()}`,
    phone: inMemoryCustomer?.phone || '',
    customerName: inMemoryCustomer?.name || 'کاربر زبیلو',
    subject,
    message,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  const prev = readStorage<SupportTicket[]>(STORAGE_KEYS.tickets, []);
  writeStorage(STORAGE_KEYS.tickets, [localTicket, ...prev]);
  return {
    ok: true,
    ticket: localTicket,
    message: 'تیکت شما ثبت شد.',
  };
}

export async function getWalletSummary(): Promise<WalletSummary> {
  const fallbackSummary: WalletSummary = readStorage<WalletSummary>(STORAGE_KEYS.wallet, {
    balance: inMemoryCustomer?.walletBalance ?? 0,
    transactions: [],
    referralConfig: SEED_REFERRAL_CONFIG,
    referrals: readStorage<ReferralEntry[]>(STORAGE_KEYS.referrals, []),
  });

  if (await hasBackendServer()) {
    if (await isBackendSessionAuthenticated()) {
      try {
        const res = await fetch('/api/store/wallet', {
          headers: { Accept: 'application/json' },
          credentials: 'include',
        });
        if (res.ok) {
          const data = (await res.json()) as Partial<WalletSummary> & { ok?: boolean };
          if (data.ok) {
            const summary: WalletSummary = {
              balance: Number(data.balance || 0),
              transactions: Array.isArray(data.transactions) ? data.transactions : [],
              referralConfig: data.referralConfig || SEED_REFERRAL_CONFIG,
              referrals: Array.isArray(data.referrals) ? data.referrals : [],
            };
            writeStorage(STORAGE_KEYS.wallet, summary);
            writeStorage(STORAGE_KEYS.referrals, summary.referrals);
            return summary;
          }
        }
      } catch {
        // Fallback below
      }
    }
    return fallbackSummary;
  }

  const token = await ensureNativeTokenLoaded();
  if (token) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/wallet`, {
        headers: buildWpCustomerHeaders(token),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<WalletSummary> & { ok?: boolean };
        if (data.ok) {
          const summary: WalletSummary = {
            balance: Number(data.balance || 0),
            transactions: Array.isArray(data.transactions) ? data.transactions : [],
            referralConfig: data.referralConfig || SEED_REFERRAL_CONFIG,
            referrals: Array.isArray(data.referrals) ? data.referrals : [],
          };
          if (inMemoryCustomer) {
            inMemoryCustomer = { ...inMemoryCustomer, walletBalance: summary.balance };
            await saveNativeSession(token, inMemoryCustomer);
          }
          writeStorage(STORAGE_KEYS.wallet, summary);
          writeStorage(STORAGE_KEYS.referrals, summary.referrals);
          return summary;
        }
      }
    } catch {
      // Fallback below
    }
  }
  return fallbackSummary;
}

export async function createReferralInvite(
  friendPhone: string
): Promise<{
  ok: boolean;
  referral?: ReferralEntry;
  inviteMessage?: string;
  referralConfig?: ReferralConfig;
  message?: string;
}> {
  const check = validateReferralPhone(friendPhone, inMemoryCustomer?.phone);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  if (await hasBackendServer()) {
    if (await isBackendSessionAuthenticated()) {
      try {
        const res = await fetch('/api/store/referrals', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          credentials: 'include',
          body: JSON.stringify({ friendPhone: check.phone }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          referral?: ReferralEntry;
          inviteMessage?: string;
          referralConfig?: ReferralConfig;
          message?: string;
        };
        if (res.ok && data.ok) {
          if (data.referral) {
            const prev = readStorage<ReferralEntry[]>(STORAGE_KEYS.referrals, []);
            writeStorage(STORAGE_KEYS.referrals, [data.referral, ...prev.filter((r) => r.friendPhone !== data.referral!.friendPhone)]);
          }
          return {
            ok: true,
            referral: data.referral,
            inviteMessage: data.inviteMessage,
            referralConfig: data.referralConfig,
          };
        }
        if (res.status !== 401) {
          return { ok: false, message: data.message || 'ثبت شماره دوست ناموفق بود.' };
        }
      } catch {
        return { ok: false, message: 'ارتباط برای ثبت دعوت برقرار نشد.' };
      }
    }

    const prevRefs = readStorage<ReferralEntry[]>(STORAGE_KEYS.referrals, []);
    if (prevRefs.some((r) => r.friendPhone === check.phone)) {
      return { ok: false, message: 'این شماره موبایل قبلاً در لیست دعوت‌ها ثبت شده است.' };
    }
    const entry: ReferralEntry = {
      id: `ref-${Date.now()}`,
      friendPhone: check.phone,
      status: 'invited',
      rewardAmount: 0,
      createdAt: new Date().toISOString(),
    };
    const nextRefs = [entry, ...prevRefs];
    writeStorage(STORAGE_KEYS.referrals, nextRefs);
    const prevWallet = readStorage<WalletSummary>(STORAGE_KEYS.wallet, {
      balance: 0,
      transactions: [],
      referralConfig: SEED_REFERRAL_CONFIG,
      referrals: [],
    });
    writeStorage(STORAGE_KEYS.wallet, { ...prevWallet, referrals: nextRefs });
    return {
      ok: true,
      referral: entry,
      referralConfig: prevWallet.referralConfig,
      inviteMessage: buildInviteMessage(
        prevWallet.referralConfig.inviteTemplate,
        prevWallet.referralConfig.downloadUrl
      ),
    };
  }

  const token = await ensureNativeTokenLoaded();
  if (token) {
    try {
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/referrals`, {
        method: 'POST',
        headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ friendPhone: check.phone }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        referral?: ReferralEntry;
        inviteMessage?: string;
        referralConfig?: ReferralConfig;
        message?: string;
      };
      if (res.ok && data.ok) {
        if (data.referral) {
          const prev = readStorage<ReferralEntry[]>(STORAGE_KEYS.referrals, []);
          writeStorage(STORAGE_KEYS.referrals, [data.referral, ...prev.filter((r) => r.friendPhone !== data.referral!.friendPhone)]);
        }
        return {
          ok: true,
          referral: data.referral,
          inviteMessage: data.inviteMessage,
          referralConfig: data.referralConfig,
        };
      }
      return { ok: false, message: data.message || 'ثبت شماره دوست برای دعوت ناموفق بود.' };
    } catch {
      return { ok: false, message: 'ارتباط برای ثبت دعوت برقرار نشد. اینترنت خود را بررسی کنید.' };
    }
  }

  return { ok: false, message: 'برای ثبت دعوت ابتدا وارد حساب کاربری شوید.' };
}

function buildDirectPushHeaders(
  token: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const pushSecret =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_ZABILO_PUSH_SECRET === 'string'
      ? import.meta.env.VITE_ZABILO_PUSH_SECRET.trim()
      : '';
  return {
    Accept: 'application/json',
    ...(token
      ? {
          Authorization: `Bearer ${token}`,
          'X-Zabilo-Token': token,
        }
      : {}),
    ...(pushSecret ? { 'X-App-Secret': pushSecret } : {}),
    ...extra,
  };
}

export function getOrCreatePushDeviceId(): string {
  if (typeof window === 'undefined') return 'zabilo-device-ssr';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.pushDeviceId);
    if (saved && saved.trim()) return saved.trim();
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `zbl-${crypto.randomUUID()}`
        : `zbl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(STORAGE_KEYS.pushDeviceId, generated);
    return generated;
  } catch {
    return `zbl-${Date.now()}`;
  }
}

export function getPushConsent(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.pushConsent);
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function setPushConsent(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.pushConsent, enabled ? '1' : '0');
  } catch {
    // Ignore storage error
  }
}

export function getCachedPushToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(STORAGE_KEYS.pushToken) || '';
  } catch {
    return '';
  }
}

export function setCachedPushToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(STORAGE_KEYS.pushToken, token);
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.pushToken);
    }
  } catch {
    // Ignore storage error
  }
}

export function getDismissedPushIds(): number[] {
  return readStorage<number[]>(STORAGE_KEYS.pushDismissedIds, []).filter(
    (id) => Number.isFinite(id) && id > 0
  );
}

export function getDismissedCrmNotificationIds(): number[] {
  return readStorage<number[]>(STORAGE_KEYS.crmDismissedIds, []).filter(
    (id) => Number.isFinite(id) && id > 0
  );
}

export function getCachedPushNotifications(): PushNotificationItem[] {
  const cached = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  const readIds = readStorage<number[]>(STORAGE_KEYS.pushReadIds, []);
  const dismissed = new Set(getDismissedPushIds());
  return mergePushNotifications([], cached, readIds).filter((n) => !dismissed.has(n.id));
}

export function markPushNotificationReadLocal(notificationId: number): number[] {
  const prev = readStorage<number[]>(STORAGE_KEYS.pushReadIds, []);
  if (!Number.isFinite(notificationId) || notificationId <= 0) return prev;
  const next = Array.from(new Set([notificationId, ...prev])).slice(0, 100);
  writeStorage(STORAGE_KEYS.pushReadIds, next);
  const existing = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  writeStorage(
    STORAGE_KEYS.pushNotifications,
    existing.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
  );
  return next;
}

export function deletePushNotificationLocal(notificationId: number): PushNotificationItem[] {
  if (!Number.isFinite(notificationId) || notificationId <= 0) {
    return getCachedPushNotifications();
  }
  const prevDismissed = getDismissedPushIds();
  const nextDismissed = Array.from(new Set([notificationId, ...prevDismissed])).slice(0, 300);
  writeStorage(STORAGE_KEYS.pushDismissedIds, nextDismissed);

  const existing = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  const remaining = existing.filter((n) => n.id !== notificationId);
  writeStorage(STORAGE_KEYS.pushNotifications, remaining);

  const readIds = readStorage<number[]>(STORAGE_KEYS.pushReadIds, []);
  return mergePushNotifications([], remaining, readIds).filter((n) => !nextDismissed.includes(n.id));
}

export function clearAllPushNotificationsLocal(extraIds: number[] = []): PushNotificationItem[] {
  const existing = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  const prevDismissed = getDismissedPushIds();
  const collected = [
    ...extraIds.filter((id) => Number.isFinite(id) && id > 0),
    ...existing.map((n) => n.id).filter((id) => Number.isFinite(id) && id > 0),
    ...prevDismissed,
  ];
  writeStorage(STORAGE_KEYS.pushDismissedIds, Array.from(new Set(collected)).slice(0, 300));
  writeStorage(STORAGE_KEYS.pushNotifications, []);
  return [];
}

export function deleteCrmNotificationLocal(crmId: number): number[] {
  const id = Math.floor(Number(crmId) || 0);
  const prev = getDismissedCrmNotificationIds();
  if (id <= 0) return prev;
  const next = Array.from(new Set([id, ...prev])).slice(0, 300);
  writeStorage(STORAGE_KEYS.crmDismissedIds, next);
  return next;
}

export function clearAllCrmNotificationsLocal(crmIds: number[]): number[] {
  const prev = getDismissedCrmNotificationIds();
  const valid = crmIds.map((x) => Math.floor(Number(x) || 0)).filter((x) => x > 0);
  const next = Array.from(new Set([...valid, ...prev])).slice(0, 300);
  writeStorage(STORAGE_KEYS.crmDismissedIds, next);
  return next;
}

export function prependLocalPushNotification(
  item: PushNotificationItem
): PushNotificationItem[] {
  const existing = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  const readIds = readStorage<number[]>(STORAGE_KEYS.pushReadIds, []);
  const dismissed = new Set(getDismissedPushIds());
  const next = mergePushNotifications([item], existing, readIds).filter((n) => !dismissed.has(n.id));
  writeStorage(STORAGE_KEYS.pushNotifications, next);
  return next;
}

export async function registerPushDevice(payload: {
  fcmToken: string;
  deviceId?: string;
  phone?: string;
  platform?: 'android' | 'web' | 'ios';
  appVersion?: string;
  topic?: string;
}): Promise<{ ok: boolean; message?: string }> {
  const fcmToken = String(payload.fcmToken || '').trim();
  if (!fcmToken) return { ok: false, message: 'توکن دستگاه نامعتبر است.' };
  setCachedPushToken(fcmToken);

  const body = {
    fcm_token: fcmToken,
    device_id: payload.deviceId || getOrCreatePushDeviceId(),
    phone: normalizeIranPhone(payload.phone || inMemoryCustomer?.phone || ''),
    platform: payload.platform || 'android',
    app_version: payload.appVersion || '1.0.0',
    topic: payload.topic || 'zabilo_all_users',
  };

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/push/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      return { ok: res.ok && Boolean(data.success ?? true), message: data.message };
    } catch {
      return { ok: false };
    }
  }

  const token = await ensureNativeTokenLoaded();
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/push/register`, {
      method: 'POST',
      headers: buildDirectPushHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
    };
    return { ok: res.ok && Boolean(data.success ?? true), message: data.message };
  } catch {
    return { ok: false };
  }
}

export async function unregisterPushDevice(
  fcmToken?: string
): Promise<{ ok: boolean; message?: string }> {
  const targetToken = String(fcmToken || getCachedPushToken() || '').trim();
  if (!targetToken) return { ok: true };

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/push/unregister', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ fcm_token: targetToken }),
      });
      return { ok: res.ok };
    } catch {
      return { ok: false };
    }
  }

  const token = await ensureNativeTokenLoaded();
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/push/unregister`, {
      method: 'POST',
      headers: buildDirectPushHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fcm_token: targetToken }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function fetchPushNotifications(
  perPage = 25
): Promise<PushNotificationItem[]> {
  const cached = readStorage<PushNotificationItem[]>(STORAGE_KEYS.pushNotifications, []);
  const readIds = readStorage<number[]>(STORAGE_KEYS.pushReadIds, []);

  try {
    let res: Response;
    if (await hasBackendServer()) {
      res = await fetch(`/api/store/push/notifications?per_page=${perPage}`, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
    } else {
      const token = await ensureNativeTokenLoaded();
      res = await fetch(
        `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/push/notifications?per_page=${perPage}`,
        { headers: buildDirectPushHeaders(token) }
      );
    }

    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: PushNotificationItem[];
      };
      if (Array.isArray(data.items)) {
        const dismissed = new Set(getDismissedPushIds());
        const merged = mergePushNotifications(data.items, cached, readIds).filter(
          (n) => !dismissed.has(n.id)
        );
        writeStorage(STORAGE_KEYS.pushNotifications, merged);
        return merged;
      }
    }
  } catch {
    // Keep cached inbox on network failure
  }

  const dismissed = new Set(getDismissedPushIds());
  return mergePushNotifications([], cached, readIds).filter((n) => !dismissed.has(n.id));
}

export async function trackPushNotificationOpen(
  notificationId: number | string
): Promise<void> {
  const numId = Number(notificationId);
  if (!Number.isFinite(numId) || numId <= 0) return;

  markPushNotificationReadLocal(numId);

  try {
    if (await hasBackendServer()) {
      await fetch('/api/store/push/track-open', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ notification_id: numId }),
      });
      return;
    }

    const token = await ensureNativeTokenLoaded();
    await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/push/track-open`, {
      method: 'POST',
      headers: buildDirectPushHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ notification_id: numId }),
    });
  } catch {
    // Ignore transient analytics tracking failure
  }
}

export async function getAqayepardakhtPaymentStatus(wpOrderId: number): Promise<{
  ok: boolean;
  paid?: boolean;
  cancelled?: boolean;
  order?: AppOrder;
  walletBalance?: number;
  message?: string;
}> {
  if (!wpOrderId || wpOrderId <= 0) {
    return { ok: false, message: 'شناسه سفارش نامعتبر است.' };
  }

  if (await hasBackendServer()) {
    try {
      const res = await fetch(
        `/api/store/payment/aqayepardakht/status?orderId=${encodeURIComponent(String(wpOrderId))}`,
        { credentials: 'include' }
      );
      return (await res.json()) as {
        ok: boolean;
        paid?: boolean;
        cancelled?: boolean;
        order?: AppOrder;
        walletBalance?: number;
        message?: string;
      };
    } catch {
      return { ok: false, message: 'خطا در استعلام وضعیت پرداخت.' };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return { ok: false, message: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' };
  }
  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/payment/aqayepardakht/status?orderId=${encodeURIComponent(String(wpOrderId))}`,
      { headers: buildWpCustomerHeaders(token) }
    );
    const data = (await res.json()) as {
      ok?: boolean;
      paid?: boolean;
      cancelled?: boolean;
      order?: WooOrderRaw;
      walletBalance?: number;
      message?: string;
    };
    if (res.ok && data.ok && data.order) {
      const mapped = mapWooOrderToAppOrder(data.order);
      const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
      writeStorage(
        STORAGE_KEYS.orders,
        existing.map((o) => (o.wpOrderId === mapped.wpOrderId ? mapped : o))
      );
      if (typeof data.walletBalance === 'number' && inMemoryCustomer) {
        inMemoryCustomer = { ...inMemoryCustomer, walletBalance: data.walletBalance };
        await saveNativeSession(token, inMemoryCustomer);
      }
      return {
        ok: true,
        paid: Boolean(data.paid),
        cancelled: Boolean(data.cancelled),
        order: mapped,
        walletBalance: data.walletBalance,
      };
    }
    return { ok: false, message: data.message || 'امکان استعلام وضعیت پرداخت وجود نداشت.' };
  } catch {
    return { ok: false, message: 'عدم دسترسی به فروشگاه برای بررسی وضعیت پرداخت.' };
  }
}

export async function retryAqayepardakhtPayment(
  wpOrderId: number,
  paymentGateway?: OnlineGatewayProvider
): Promise<{
  ok: boolean;
  order?: AppOrder;
  payment?: PaymentSessionInfo;
  message?: string;
}> {
  if (!wpOrderId || wpOrderId <= 0) {
    return { ok: false, message: 'شناسه سفارش نامعتبر است.' };
  }
  const paymentReturnUrl = getPaymentReturnUrl();
  const safeGateway =
    paymentGateway === 'zarinpal' ||
    paymentGateway === 'aqayepardakht' ||
    paymentGateway === 'behpardakht'
      ? paymentGateway
      : undefined;

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/payment/aqayepardakht/retry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          orderId: wpOrderId,
          paymentReturnUrl,
          ...(safeGateway ? { paymentGateway: safeGateway } : {}),
        }),
      });
      return (await res.json()) as {
        ok: boolean;
        order?: AppOrder;
        payment?: PaymentSessionInfo;
        message?: string;
      };
    } catch {
      return { ok: false, message: 'خطا در ایجاد مجدد لینک پرداخت.' };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return { ok: false, message: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' };
  }
  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/payment/aqayepardakht/retry`,
      {
        method: 'POST',
        headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          orderId: wpOrderId,
          paymentReturnUrl,
          ...(safeGateway ? { paymentGateway: safeGateway } : {}),
        }),
      }
    );
    const data = (await res.json()) as {
      ok?: boolean;
      order?: WooOrderRaw;
      payment?: PaymentSessionInfo;
      message?: string;
    };
    if (res.ok && data.ok && data.order && data.payment) {
      const mapped = mapWooOrderToAppOrder(data.order);
      const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
      writeStorage(
        STORAGE_KEYS.orders,
        existing.map((o) => (o.wpOrderId === mapped.wpOrderId ? mapped : o))
      );
      return { ok: true, order: mapped, payment: data.payment };
    }
    return { ok: false, message: data.message || 'خطا در ایجاد تراکنش جدید درگاه پرداخت.' };
  } catch {
    return { ok: false, message: 'عدم دسترسی به سرور پرداخت آنلاین.' };
  }
}

export async function cancelPendingOrder(orderIdOrWpId: {
  orderId?: string;
  wpOrderId?: number;
}): Promise<{
  ok: boolean;
  order?: AppOrder;
  walletBalance?: number;
  message?: string;
}> {
  if (await hasBackendServer()) {
    try {
      const targetId = orderIdOrWpId.orderId || String(orderIdOrWpId.wpOrderId || '');
      const res = await fetch(`/api/store/orders/${encodeURIComponent(targetId)}/cancel-pending`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ wpOrderId: orderIdOrWpId.wpOrderId }),
      });
      return (await res.json()) as {
        ok: boolean;
        order?: AppOrder;
        walletBalance?: number;
        message?: string;
      };
    } catch {
      return { ok: false, message: 'خطا در لغو سفارش.' };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (token && orderIdOrWpId.wpOrderId) {
    try {
      const res = await fetch(
        `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders/${encodeURIComponent(String(orderIdOrWpId.wpOrderId))}/cancel-pending`,
        {
          method: 'POST',
          headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        order?: WooOrderRaw;
        walletBalance?: number;
        message?: string;
      };
      if (res.ok && data.ok && data.order) {
        const mapped = mapWooOrderToAppOrder(data.order);
        const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
        writeStorage(
          STORAGE_KEYS.orders,
          existing.map((o) =>
            o.wpOrderId === mapped.wpOrderId || o.id === orderIdOrWpId.orderId ? mapped : o
          )
        );
        if (typeof data.walletBalance === 'number' && inMemoryCustomer) {
          inMemoryCustomer = { ...inMemoryCustomer, walletBalance: data.walletBalance };
          await saveNativeSession(token, inMemoryCustomer);
        }
        return { ok: true, order: mapped, walletBalance: data.walletBalance };
      }
      return { ok: false, message: data.message || 'امکان لغو این سفارش وجود نداشت.' };
    } catch {
      return { ok: false, message: 'عدم دسترسی به فروشگاه برای لغو سفارش.' };
    }
  }

  if (orderIdOrWpId.orderId) {
    const existing = readStorage<AppOrder[]>(STORAGE_KEYS.orders, []);
    let cancelledOrder: AppOrder | undefined;
    const next = existing.map((o) => {
      if (o.id === orderIdOrWpId.orderId && o.status === 'pending') {
        cancelledOrder = { ...o, status: 'cancelled' };
        return cancelledOrder;
      }
      return o;
    });
    if (cancelledOrder) {
      writeStorage(STORAGE_KEYS.orders, next);
      return { ok: true, order: cancelledOrder };
    }
  }

  return { ok: false, message: 'سفارش در انتظار پرداخت یافت نشد.' };
}

export async function getAiAssistantStatus(): Promise<{
  configured: boolean;
  dailyLimit?: number;
  usedToday?: number;
  remainingDailyQuota?: number;
}> {
  if (typeof window === 'undefined') {
    return { configured: false };
  }
  if (isNativeCapacitorRuntime()) {
    try {
      const token = await ensureNativeTokenLoaded();
      const headers = token
        ? buildWpCustomerHeaders(token, { Accept: 'application/json' })
        : { Accept: 'application/json' };
      const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/ai/quota`, {
        method: 'GET',
        headers,
      });
      if (!res.ok) return { configured: false };
      const data = (await res.json().catch(() => ({}))) as {
        enabled?: boolean;
        dailyLimit?: number;
        usedToday?: number;
        remainingDailyQuota?: number;
      };
      return {
        configured: Boolean(data?.enabled),
        dailyLimit: typeof data?.dailyLimit === 'number' ? data.dailyLimit : undefined,
        usedToday: typeof data?.usedToday === 'number' ? data.usedToday : undefined,
        remainingDailyQuota:
          typeof data?.remainingDailyQuota === 'number' ? data.remainingDailyQuota : undefined,
      };
    } catch {
      return { configured: false };
    }
  }
  try {
    const res = await fetch('/api/ai/status', { method: 'GET' });
    if (!res.ok) return { configured: false };
    const data = (await res.json().catch(() => ({}))) as {
      configured?: boolean;
      dailyLimit?: number;
      usedToday?: number;
      remainingDailyQuota?: number;
    };
    return {
      configured: Boolean(data?.configured),
      dailyLimit: typeof data?.dailyLimit === 'number' ? data.dailyLimit : undefined,
      usedToday: typeof data?.usedToday === 'number' ? data.usedToday : undefined,
      remainingDailyQuota:
        typeof data?.remainingDailyQuota === 'number' ? data.remainingDailyQuota : undefined,
    };
  } catch {
    return { configured: false };
  }
}

export async function askZebiloAiAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  catalog: AppProduct[];
  budgetToman?: number;
}): Promise<AiAssistantPlanResponse> {
  const cleanMsg = params.message.trim();
  if (cleanMsg.length < 2) {
    return { ok: false, message: 'لطفاً درخواست خرید خود را بنویسید.' };
  }

  // 1. In web/preview runtime, try Express server proxy first (uses AI Studio Secrets securely)
  if (!isNativeCapacitorRuntime()) {
    try {
      const fullById = new Map<number, AppProduct>();
      for (const p of params.catalog) {
        if (p && p.id > 0) fullById.set(p.id, p);
      }

      // Send lean payload for ALL in-stock products (up to 3000) so no aisle is dropped by a 500-item slice
      const compactPayload = params.catalog
        .filter((p) => p && p.inStock && p.price > 0)
        .slice(0, 3000)
        .map((p) => ({
          id: p.id,
          name: p.name,
          subtitle: p.subtitle ? p.subtitle.slice(0, 60) : '',
          categoryId: p.categoryId,
          categoryName: p.categoryName,
          categoryNames:
            Array.isArray(p.categoryNames) && p.categoryNames.length > 0
              ? p.categoryNames.slice(0, 8)
              : undefined,
          price: Math.round(p.price),
          inStock: true,
          stockQuantity: p.stockQuantity,
          salesCount: p.salesCount,
        }));

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanMsg,
          history: params.history.slice(-6),
          budgetToman: params.budgetToman || 0,
          catalog: compactPayload,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as AiAssistantPlanResponse;
      if (res.ok && data.ok) {
        if (Array.isArray(data.items)) {
          data.items = data.items.map((item) => {
            const hydratedProd = fullById.get(item.product.id) || item.product;
            const hydratedAlt = item.cheaperAlternative
              ? fullById.get(item.cheaperAlternative.id) || item.cheaperAlternative
              : null;
            return {
              ...item,
              product: { ...hydratedProd, price: item.unitPrice },
              cheaperAlternative: hydratedAlt,
            };
          });
        }
        return data;
      }
      if (data.code !== 'not_configured') {
        return {
          ok: false,
          code: data.code,
          dailyLimit: typeof data.dailyLimit === 'number' ? data.dailyLimit : undefined,
          usedToday: typeof data.usedToday === 'number' ? data.usedToday : undefined,
          remainingDailyQuota:
            typeof data.remainingDailyQuota === 'number' ? data.remainingDailyQuota : undefined,
          message: data.message || 'پاسخ معتبری از دستیار هوشمند دریافت نشد.',
        };
      }
    } catch {
      // Fall through to WordPress bridge endpoint
    }
  }

  // 2. Native Android app / WordPress bridge endpoint (reads GapGPT key from WP Admin securely)
  try {
    const token = await ensureNativeTokenLoaded();
    const headers = token
      ? buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' })
      : { 'Content-Type': 'application/json', Accept: 'application/json' };
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/ai/assistant`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: cleanMsg,
        history: params.history.slice(-6),
        budgetToman: params.budgetToman || 0,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as AiAssistantPlanResponse;
    if (res.ok && data.ok) {
      return data;
    }
    return {
      ok: false,
      code: data.code,
      dailyLimit: typeof data.dailyLimit === 'number' ? data.dailyLimit : undefined,
      usedToday: typeof data.usedToday === 'number' ? data.usedToday : undefined,
      remainingDailyQuota:
        typeof data.remainingDailyQuota === 'number' ? data.remainingDailyQuota : undefined,
      message: data.message || 'دستیار هوشمند در حال حاضر در دسترس نیست.',
    };
  } catch {
    return {
      ok: false,
      message: 'عدم دسترسی به سرویس دستیار هوشمند. لطفاً اینترنت خود را بررسی کنید.',
    };
  }
}

export async function fetchOrderLiveTracking(params: {
  wpOrderId?: number;
  orderId?: string;
}): Promise<OrderTrackingSnapshot> {
  const numericId =
    params.wpOrderId && params.wpOrderId > 0
      ? String(params.wpOrderId)
      : params.orderId && /^\d+$/.test(params.orderId)
        ? params.orderId
        : '';

  if (!numericId) {
    return {
      ok: false,
      active: false,
      message: 'این سفارش هنوز با فروشگاه همگام‌سازی نشده است.',
    };
  }

  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/orders/${encodeURIComponent(numericId)}/tracking`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as OrderTrackingSnapshot;
      if (!res.ok) {
        return {
          ok: false,
          active: false,
          message: data.message || 'امکان دریافت موقعیت لحظه‌ای پیک وجود نداشت.',
        };
      }
      return data;
    } catch {
      return {
        ok: false,
        active: false,
        message: 'خطا در برقراری ارتباط برای دریافت موقعیت پیک.',
      };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return {
      ok: false,
      active: false,
      message: 'برای مشاهده موقعیت زنده پیک ابتدا وارد حساب کاربری شوید.',
    };
  }

  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/orders/${encodeURIComponent(numericId)}/tracking`,
      {
        method: 'GET',
        headers: buildWpCustomerHeaders(token),
        cache: 'no-store',
      }
    );
    const data = (await res.json().catch(() => ({}))) as OrderTrackingSnapshot;
    if (!res.ok) {
      return {
        ok: false,
        active: false,
        message: data.message || 'امکان دریافت موقعیت لحظه‌ای پیک وجود نداشت.',
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      active: false,
      message: 'عدم دسترسی موقت به موقعیت پیک.',
    };
  }
}

export async function getLoyaltySummary(
  typeFilter: '' | 'earned' | 'spent' | 'revoked' = ''
): Promise<LoyaltySummaryResponse> {
  const emptySummary: LoyaltySummaryResponse = {
    ok: false,
    account: {
      userId: 0,
      pointsBalance: 0,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      qualifyingSpent: 0,
      qualifyingOrders: 0,
      tierSlug: 'member',
      updatedAt: new Date().toISOString(),
    },
    estimatedDiscountToman: 0,
    walletBalanceSeparate: inMemoryCustomer?.walletBalance ?? 0,
    transactions: [],
    config: DEFAULT_LOYALTY_CONFIG,
  };

  const qs = typeFilter ? `?type=${encodeURIComponent(typeFilter)}&limit=100` : '?limit=100';

  if (await hasBackendServer()) {
    if (!(await isBackendSessionAuthenticated())) {
      return emptySummary;
    }
    try {
      const res = await fetch(`/api/store/loyalty${qs}`, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as Partial<LoyaltySummaryResponse>;
      if (res.ok && data.ok && data.account) {
        return {
          ok: true,
          account: data.account,
          estimatedDiscountToman: Number(data.estimatedDiscountToman || 0),
          walletBalanceSeparate: Number(data.walletBalanceSeparate || 0),
          transactions: Array.isArray(data.transactions) ? data.transactions : [],
          config: data.config ? { ...DEFAULT_LOYALTY_CONFIG, ...data.config } : DEFAULT_LOYALTY_CONFIG,
          tier: data.tier ?? null,
          activeCampaigns: Array.isArray(data.activeCampaigns) ? data.activeCampaigns : [],
          missionsSummary: data.missionsSummary,
          rewardsPreview: Array.isArray(data.rewardsPreview) ? data.rewardsPreview : [],
        };
      }
      return { ...emptySummary, message: data.message };
    } catch {
      return { ...emptySummary, message: 'عدم دسترسی موقت به سرور باشگاه مشتریان.' };
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) {
    return emptySummary;
  }
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty${qs}`, {
      headers: buildWpCustomerHeaders(token),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as Partial<LoyaltySummaryResponse>;
    if (res.ok && data.ok && data.account) {
      return {
        ok: true,
        account: data.account,
        estimatedDiscountToman: Number(data.estimatedDiscountToman || 0),
        walletBalanceSeparate: Number(data.walletBalanceSeparate || 0),
        transactions: Array.isArray(data.transactions) ? data.transactions : [],
        config: data.config ? { ...DEFAULT_LOYALTY_CONFIG, ...data.config } : DEFAULT_LOYALTY_CONFIG,
        tier: data.tier ?? null,
        activeCampaigns: Array.isArray(data.activeCampaigns) ? data.activeCampaigns : [],
        missionsSummary: data.missionsSummary,
        rewardsPreview: Array.isArray(data.rewardsPreview) ? data.rewardsPreview : [],
      };
    }
    return { ...emptySummary, message: data.message };
  } catch {
    return { ...emptySummary, message: 'عدم دسترسی موقت به سرور باشگاه مشتریان.' };
  }
}

export async function previewLoyaltyRedemption(
  points: number,
  subtotal: number
): Promise<LoyaltyRedemptionEvaluation> {
  const cleanPoints = Math.max(0, Math.floor(Number(points) || 0));
  const cleanSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const fallbackErr: LoyaltyRedemptionEvaluation = {
    ok: false,
    points: 0,
    discountToman: 0,
    minPoints: 0,
    maxPointsAllowed: 0,
    maxDiscountToman: 0,
    message: 'امکان استعلام اعتبار امتیاز در حال حاضر وجود ندارد.',
  };

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/loyalty/preview-redemption', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ points: cleanPoints, subtotal: cleanSubtotal }),
      });
      const data = (await res.json().catch(() => ({}))) as LoyaltyRedemptionEvaluation;
      return { ...fallbackErr, ...data };
    } catch {
      return fallbackErr;
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) return fallbackErr;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/preview-redemption`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ points: cleanPoints, subtotal: cleanSubtotal }),
    });
    const data = (await res.json().catch(() => ({}))) as LoyaltyRedemptionEvaluation;
    return { ...fallbackErr, ...data };
  } catch {
    return fallbackErr;
  }
}

async function fetchLoyaltyGet<T>(expressPath: string, wpPath: string, fallback: T): Promise<T> {
  if (await hasBackendServer()) {
    if (!(await isBackendSessionAuthenticated())) return fallback;
    try {
      const res = await fetch(expressPath, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean };
      if (res.ok && data && typeof data === 'object') return { ...fallback, ...data };
      return fallback;
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return fallback;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}${wpPath}`, {
      headers: buildWpCustomerHeaders(token),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as T;
    if (res.ok && data && typeof data === 'object') return { ...fallback, ...data };
    return fallback;
  } catch {
    return fallback;
  }
}

export async function getLoyaltyTiers(): Promise<LoyaltyTierInfo> {
  return fetchLoyaltyGet<LoyaltyTierInfo>('/api/store/loyalty/tiers', '/wp-json/zabilo/v1/loyalty/tiers', {
    ok: false,
    enabled: false,
    evaluationMetric: 'qualifying_spent',
    currentValue: 0,
    currentTier: null,
    nextTier: null,
    nextThreshold: 0,
    remainingToNext: 0,
    progressPercent: 0,
    assignedAt: null,
    expiresAt: null,
    tiers: [],
  });
}

export async function getLoyaltyMissions(): Promise<{
  ok: boolean;
  enabled: boolean;
  missions: LoyaltyMission[];
}> {
  return fetchLoyaltyGet('/api/store/loyalty/missions', '/wp-json/zabilo/v1/loyalty/missions', {
    ok: false,
    enabled: false,
    missions: [],
  });
}

export async function getLoyaltyRewards(): Promise<{
  ok: boolean;
  enabled: boolean;
  pointsBalance: number;
  userTierRank: number;
  rewards: LoyaltyReward[];
}> {
  return fetchLoyaltyGet('/api/store/loyalty/rewards', '/wp-json/zabilo/v1/loyalty/rewards', {
    ok: false,
    enabled: false,
    pointsBalance: 0,
    userTierRank: 1,
    rewards: [],
  });
}

export async function getLoyaltyRewardDetail(
  rewardId: number
): Promise<{ ok: boolean; pointsBalance?: number; reward?: LoyaltyReward; message?: string }> {
  const id = Math.max(0, Math.floor(Number(rewardId) || 0));
  return fetchLoyaltyGet(`/api/store/loyalty/rewards/${id}`, `/wp-json/zabilo/v1/loyalty/rewards/${id}`, {
    ok: false,
    message: 'جایزه موردنظر یافت نشد.',
  });
}

export async function redeemLoyaltyReward(
  rewardId: number,
  idempotencyKey?: string
): Promise<{
  ok: boolean;
  duplicate?: boolean;
  redemption?: LoyaltyRewardRedemption | null;
  pointsBalance?: number;
  message?: string;
}> {
  const id = Math.max(0, Math.floor(Number(rewardId) || 0));
  const payload = idempotencyKey ? { idempotencyKey } : {};
  const fallback = { ok: false, message: 'امکان دریافت جایزه در حال حاضر وجود ندارد.' };

  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/loyalty/rewards/${id}/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        duplicate?: boolean;
        redemption?: LoyaltyRewardRedemption | null;
        pointsBalance?: number;
        message?: string;
      };
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) return { ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' };
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/rewards/${id}/redeem`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      duplicate?: boolean;
      redemption?: LoyaltyRewardRedemption | null;
      pointsBalance?: number;
      message?: string;
    };
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}

export async function getMyLoyaltyRewards(): Promise<{
  ok: boolean;
  redemptions: LoyaltyRewardRedemption[];
}> {
  return fetchLoyaltyGet('/api/store/loyalty/my-rewards', '/wp-json/zabilo/v1/loyalty/my-rewards', {
    ok: false,
    redemptions: [],
  });
}

export async function getLoyaltyCampaigns(): Promise<{
  ok: boolean;
  enabled: boolean;
  stackingMode: string;
  campaigns: LoyaltyCampaign[];
}> {
  return fetchLoyaltyGet('/api/store/loyalty/campaigns', '/wp-json/zabilo/v1/loyalty/campaigns', {
    ok: false,
    enabled: false,
    stackingMode: 'best_only',
    campaigns: [],
  });
}

export async function getLoyaltyBenefits(): Promise<LoyaltyBenefitsSummary> {
  return fetchLoyaltyGet<LoyaltyBenefitsSummary>(
    '/api/store/loyalty/benefits',
    '/wp-json/zabilo/v1/loyalty/benefits',
    {
      ok: false,
      tiersEnabled: false,
      tierSlug: 'bronze',
      tierName: 'برنزی',
      earnBonusPercent: 0,
      exclusiveDiscountPercent: 0,
      minOrderForBenefits: 0,
      hasExclusiveCampaigns: false,
      specialOffersNote: '',
      expiresAt: null,
      activeCampaignsCount: 0,
    }
  );
}

// =========================================================================
// Phase 3 — Smart CRM & Marketing Automation Client API Helpers
// =========================================================================

export async function getCrmRecommendations(
  placement: 'home' | 'product' | 'cart' | 'loyalty' | 'notifications' = 'home',
  productId?: number,
  limit = 8
): Promise<{
  ok: boolean;
  enabled: boolean;
  placement: string;
  items: Array<{
    id: number;
    name: string;
    price: number;
    regularPrice: number;
    image: string;
    inStock: boolean;
    categoryIds: number[];
    reason: string;
  }>;
}> {
  const qs = new URLSearchParams({
    placement,
    limit: String(Math.max(1, Math.min(16, limit))),
    ...(productId && productId > 0 ? { product_id: String(Math.floor(productId)) } : {}),
  });
  const fallback = { ok: false, enabled: false, placement, items: [] };
  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/crm/recommendations?${qs.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) return fallback;
      const data = await res.json().catch(() => null);
      return data && typeof data === 'object' ? { ...fallback, ...data } : fallback;
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/crm/recommendations?${qs.toString()}`,
      {
        headers: token ? buildWpCustomerHeaders(token) : undefined,
      }
    );
    if (!res.ok) return fallback;
    const data = await res.json().catch(() => null);
    return data && typeof data === 'object' ? { ...fallback, ...data } : fallback;
  } catch {
    return fallback;
  }
}

export async function getCrmNotifications(limit = 40): Promise<{
  ok: boolean;
  enabled: boolean;
  marketingOptIn: boolean;
  items: Array<{
    id: number;
    type: string;
    title: string;
    body: string;
    imageUrl?: string;
    targetUrl?: string;
    priority: number;
    isEssential: boolean;
    isRead: boolean;
    expiresAt?: string | null;
    createdAt: string;
  }>;
}> {
  return fetchLoyaltyGet(
    `/api/store/crm/notifications?limit=${Math.max(1, Math.min(80, limit))}`,
    `/wp-json/zabilo/v1/crm/notifications?limit=${Math.max(1, Math.min(80, limit))}`,
    { ok: false, enabled: false, marketingOptIn: true, items: [] }
  );
}

export async function markCrmNotificationRead(notificationId: number): Promise<boolean> {
  const id = Math.max(0, Math.floor(Number(notificationId) || 0));
  if (id <= 0) return false;
  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/crm/notifications/${id}/read`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
      return res.ok;
    } catch {
      return false;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return false;
  try {
    const res = await fetch(
      `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/crm/notifications/${id}/read`,
      {
        method: 'POST',
        headers: buildWpCustomerHeaders(token),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function getCrmNotificationPreferences(): Promise<{
  ok: boolean;
  marketingOptIn: boolean;
  essentialLockedOn: boolean;
  essentialTypes: string[];
}> {
  return fetchLoyaltyGet(
    '/api/store/crm/notification-preferences',
    '/wp-json/zabilo/v1/crm/notification-preferences',
    { ok: false, marketingOptIn: true, essentialLockedOn: true, essentialTypes: ['order', 'security'] }
  );
}

export async function updateCrmNotificationPreferences(
  marketingOptIn: boolean
): Promise<{ ok: boolean; marketingOptIn: boolean; essentialLockedOn: boolean }> {
  const fallback = { ok: false, marketingOptIn, essentialLockedOn: true };
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/crm/notification-preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ marketingOptIn }),
      });
      if (!res.ok) return fallback;
      const data = await res.json().catch(() => null);
      return data && typeof data === 'object' ? { ...fallback, ...data, ok: Boolean(data.ok) } : fallback;
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return fallback;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/crm/notification-preferences`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ marketingOptIn }),
    });
    if (!res.ok) return fallback;
    const data = await res.json().catch(() => null);
    return data && typeof data === 'object' ? { ...fallback, ...data, ok: Boolean(data.ok) } : fallback;
  } catch {
    return fallback;
  }
}

export async function getCrmMyOffers(): Promise<{
  ok: boolean;
  enabled: boolean;
  offers: Array<{
    campaignId: number;
    campaignName: string;
    rewardType: string;
    rewardValue: number;
    couponCode: string | null;
    pointsAwarded: number;
    expiresAt: string | null;
  }>;
}> {
  return fetchLoyaltyGet('/api/store/crm/my-offers', '/wp-json/zabilo/v1/crm/my-offers', {
    ok: false,
    enabled: false,
    offers: [],
  });
}

// =========================================================================
// Loyalty Club Phase 3 — Lucky Wheel, Birthday, Occasions, Challenges & VIP
// =========================================================================

export async function getLoyaltyPhase3Hub(): Promise<{
  ok: boolean;
  config: {
    wheelEnabled: boolean;
    birthdayEnabled: boolean;
    occasionsEnabled: boolean;
    chainMissionsEnabled: boolean;
    challengesEnabled: boolean;
    advReferralEnabled: boolean;
    personalizedEnabled: boolean;
    vipEnabled: boolean;
    achievementsEnabled: boolean;
    badgesEnabled: boolean;
    calendarEnabled: boolean;
  };
  pointsBalance: number;
  wheels: Array<import('./loyaltyPhase3Logic').WheelViewModel>;
  spinHistory: Array<{
    spin_uid: string;
    prize_label: string;
    prize_type: string;
    prize_value: number;
    coupon_code: string | null;
    created_at: string;
  }>;
  birthday: { birth_year: number; birth_month: number; birth_day: number; calendar_type: string; changes_count: number } | null;
  occasions: Array<import('./loyaltyPhase3Logic').OccasionItem>;
  chainMissions: Array<import('./loyaltyPhase3Logic').ChainMissionItem>;
  challenges: Array<import('./loyaltyPhase3Logic').CommunityChallengeItem>;
  referral: {
    code: string;
    shareUrl: string;
    invitedCount: number;
    successCount: number;
    earnedPoints: number;
  } | null;
  vipBenefits: import('./loyaltyPhase3Logic').VipBenefitRow | null;
  allVipTiers: Array<import('./loyaltyPhase3Logic').VipBenefitRow>;
}> {
  return fetchLoyaltyGet(
    '/api/store/loyalty/phase3/hub',
    '/wp-json/zabilo/v1/loyalty/phase3/hub',
    {
      ok: false,
      config: {
        wheelEnabled: false,
        birthdayEnabled: false,
        occasionsEnabled: false,
        chainMissionsEnabled: false,
        challengesEnabled: false,
        advReferralEnabled: false,
        personalizedEnabled: false,
        vipEnabled: false,
        achievementsEnabled: false,
        badgesEnabled: false,
        calendarEnabled: false,
      },
      pointsBalance: 0,
      wheels: [],
      spinHistory: [],
      birthday: null,
      occasions: [],
      chainMissions: [],
      challenges: [],
      referral: null,
      vipBenefits: null,
      allVipTiers: [],
    }
  );
}

export async function spinLoyaltyWheel(
  wheelId: number,
  options: { idempotencyKey: string; usePoints?: boolean }
): Promise<{
  ok: boolean;
  duplicate?: boolean;
  spinUid?: string;
  prizeIndex?: number;
  prizeLabel?: string;
  prizeType?: string;
  prizeValue?: number;
  couponCode?: string | null;
  pointsBalance?: number;
  ticketsRemaining?: number;
  message?: string;
}> {
  const wid = Math.max(0, Math.floor(Number(wheelId) || 0));
  const payload = { idempotencyKey: options.idempotencyKey, usePoints: Boolean(options.usePoints) };
  const fallback = { ok: false, message: 'امکان چرخش گردونه در حال حاضر وجود ندارد.' };
  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/loyalty/phase3/wheel/${wid}/spin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return { ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' };
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/phase3/wheel/${wid}/spin`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}

export async function saveLoyaltyBirthday(payload: {
  year: number;
  month: number;
  day: number;
  calendarType: 'jalali' | 'gregorian';
}): Promise<{ ok: boolean; message?: string }> {
  const fallback = { ok: false, message: 'خطا در ذخیره تاریخ تولد.' };
  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/loyalty/phase3/birthday', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return fallback;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/phase3/birthday`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}

export async function claimLoyaltyOccasion(occasionId: number): Promise<{ ok: boolean; couponCode?: string | null; pointsAwarded?: number; message?: string }> {
  const oid = Math.max(0, Math.floor(Number(occasionId) || 0));
  const fallback = { ok: false, message: 'خطا در دریافت جایزه مناسبتی.' };
  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/loyalty/phase3/occasions/${oid}/claim`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return fallback;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/phase3/occasions/${oid}/claim`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token),
    });
    const data = await res.json().catch(() => ({}));
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}

export async function claimLoyaltyChallenge(challengeId: number): Promise<{ ok: boolean; pointsAwarded?: number; message?: string }> {
  const cid = Math.max(0, Math.floor(Number(challengeId) || 0));
  const fallback = { ok: false, message: 'خطا در دریافت پاداش چالش گروهی.' };
  if (await hasBackendServer()) {
    try {
      const res = await fetch(`/api/store/loyalty/phase3/challenges/${cid}/claim`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }
  const token = await ensureNativeTokenLoaded();
  if (!token) return fallback;
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/phase3/challenges/${cid}/claim`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token),
    });
    const data = await res.json().catch(() => ({}));
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}

export async function getLoyaltyAchievements(): Promise<{
  ok: boolean;
  enabled: boolean;
  items: Array<import('./loyaltyPhase3Logic').AchievementItem>;
}> {
  return fetchLoyaltyGet(
    '/api/store/loyalty/phase3/achievements',
    '/wp-json/zabilo/v1/loyalty/phase3/achievements',
    { ok: false, enabled: false, items: [] }
  );
}

export async function getLoyaltyBadges(): Promise<{
  ok: boolean;
  enabled: boolean;
  items: Array<import('./loyaltyPhase3Logic').HonoraryBadgeItem>;
}> {
  return fetchLoyaltyGet(
    '/api/store/loyalty/phase3/badges',
    '/wp-json/zabilo/v1/loyalty/phase3/badges',
    { ok: false, enabled: false, items: [] }
  );
}

export async function getLoyaltyCalendar(): Promise<{
  ok: boolean;
  enabled: boolean;
  events: Array<import('./loyaltyPhase3Logic').CalendarEventItem>;
}> {
  return fetchLoyaltyGet(
    '/api/store/loyalty/phase3/calendar',
    '/wp-json/zabilo/v1/loyalty/phase3/calendar',
    { ok: false, enabled: false, events: [] }
  );
}

export async function getLoyaltyUnifiedHistory(
  category = 'all',
  limit = 50
): Promise<{
  ok: boolean;
  category: string;
  items: Array<import('./loyaltyPhase3Logic').UnifiedHistoryItem>;
}> {
  const safeCat = encodeURIComponent(category || 'all');
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  return fetchLoyaltyGet(
    `/api/store/loyalty/phase3/history?category=${safeCat}&limit=${safeLimit}`,
    `/wp-json/zabilo/v1/loyalty/phase3/history?category=${safeCat}&limit=${safeLimit}`,
    { ok: false, category: category || 'all', items: [] }
  );
}

export async function getLoyaltyRulesCenter(): Promise<{
  ok: boolean;
  rules: Array<import('./loyaltyPhase3Logic').LoyaltyRuleItem>;
}> {
  const fallback = { ok: false, rules: [] as Array<import('./loyaltyPhase3Logic').LoyaltyRuleItem> };
  try {
    const url = (await hasBackendServer())
      ? '/api/store/loyalty/phase3/rules'
      : `${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/loyalty/phase3/rules`;
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return fallback;
    const data = await res.json().catch(() => null);
    return data && Array.isArray(data.rules) ? { ok: true, rules: data.rules } : fallback;
  } catch {
    return fallback;
  }
}

export async function getExtendedCustomerProfile(): Promise<
  import('./storeLogic').ExtendedProfileData
> {
  const fallback: import('./storeLogic').ExtendedProfileData = {
    ok: false,
    gender: '',
    householdSize: '',
    interests: [],
    birthday: null,
    birthdayLocked: false,
    hasMappedAddress: false,
    completionPercent: 0,
    missingFields: ['name', 'birthday', 'address', 'email', 'gender', 'household', 'interests'],
    rewardEnabled: false,
    rewardPoints: 0,
    rewardClaimed: false,
  };
  return fetchLoyaltyGet(
    '/api/store/profile/extended',
    '/wp-json/zabilo/v1/customer/profile-extended',
    fallback
  );
}

export async function saveExtendedCustomerProfile(payload: {
  name?: string;
  email?: string;
  gender?: import('./storeLogic').ProfileGender;
  householdSize?: import('./storeLogic').ProfileHouseholdSize;
  interests?: import('./storeLogic').ProfileInterestSlug[];
  birthday?: import('./storeLogic').ProfileBirthdayValue | null;
}): Promise<import('./storeLogic').ExtendedProfileData> {
  const fallback: import('./storeLogic').ExtendedProfileData = {
    ok: false,
    gender: payload.gender || '',
    householdSize: payload.householdSize || '',
    interests: payload.interests || [],
    birthday: payload.birthday || null,
    completionPercent: 0,
    missingFields: [],
    rewardEnabled: false,
    rewardPoints: 0,
    rewardClaimed: false,
    message: 'خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.',
  };

  if (await hasBackendServer()) {
    try {
      const res = await fetch('/api/store/profile/extended', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') return fallback;
      return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
    } catch {
      return fallback;
    }
  }

  const token = await ensureNativeTokenLoaded();
  if (!token) return { ...fallback, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' };
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/customer/profile-extended`, {
      method: 'POST',
      headers: buildWpCustomerHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') return fallback;
    return { ...fallback, ...data, ok: res.ok && Boolean(data.ok) };
  } catch {
    return fallback;
  }
}
