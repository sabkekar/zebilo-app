import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { getBackendMode, isPostgresConfigured } from './server/core/config.ts';
import { createStrictCorsMiddleware } from './server/core/cors.ts';
import { createPhase1PostgresRouter } from './server/routes/phase1.ts';
import { createPhase2PostgresRouter } from './server/routes/phase2.ts';
import { createPhase3PostgresRouter } from './server/routes/phase3.ts';
import { createPhase4PostgresRouter } from './server/routes/phase4.ts';
import { SEED_FAQS, SEED_REFERRAL_CONFIG, SEED_REMOTE_CONFIG } from './src/data/seedCatalog.ts';
import {
  APP_VERSION,
  buildCourierMapUrl,
  buildInviteMessage,
  buildMyketStoreLinks,
  buildWooOrderPayload,
  calculateCartSummary,
  calculateOrderCashback,
  canAddItemsToOrder,
  computeProductReviewSummary,
  computeWalletSplit,
  formatPersianDateLabel,
  getPaymentMethodTitle,
  getTehranClockParts,
  isValidCoordinatePair,
  isValidWooCategory,
  mapWooCategoryToAppCategory,
  mapWooOrderToAppOrder,
  mergeCategoryParentIds,
  mapWooProductToAppProduct,
  mapWooStoreProductToAppProduct,
  mapWooStoreReviewToProductReview,
  mergeProductReviews,
  normalizeIranPhone,
  normalizePromoBundles,
  safeDecodeSlug,
  sanitizeSafeUpdateUrl,
  buildFallbackAiSearchPlan,
  extractBudgetTomanFromText,
  extractJsonObjectFromAiText,
  formatCompactCatalogLinesForAi,
  normalizeAiCatalogSearchPlan,
  normalizeOpenAiCompatibleBaseUrl,
  normalizeSearchText,
  selectCatalogByAiSearchPlan,
  shouldRunAiSearchPlanner,
  summarizeCatalogCategoriesForAi,
  toPersianDigits,
  validateProductReviewInput,
  validateReferralPhone,
  verifyAndBuildAiSuggestedCart,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type AppUpdateConfig,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type DeliverySlot,
  type FaqItem,
  type PaymentMethodId,
  type ProductReview,
  type ProductReviewSummary,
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
  customerName?: string;
  createdAt: string;
}

interface LocalWalletAccount {
  balance: number;
  transactions: WalletTransaction[];
}

interface LocalReferralRecord extends ReferralEntry {
  referrerPhone: string;
}

interface SessionRecord {
  phone: string;
  name: string;
  email?: string;
  avatar?: string;
  walletBalance?: number;
  wpToken?: string;
  exp: number;
}

const profileAvatarCache = new Map<string, string>();

const DATA_DIR = path.resolve(process.cwd(), '.zabilo-data');
const CONFIG_FILE = path.join(DATA_DIR, 'wp-config.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const ADDRESSES_FILE = path.join(DATA_DIR, 'addresses.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'product-requests.json');
const FAQS_FILE = path.join(DATA_DIR, 'faqs.json');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const WALLETS_FILE = path.join(DATA_DIR, 'wallets.json');
const REFERRALS_FILE = path.join(DATA_DIR, 'referrals.json');
const REVIEWS_FILE = path.join(DATA_DIR, 'product-reviews.json');
const SECRET_FILE = path.join(DATA_DIR, 'session-secret.key');
const SESSION_COOKIE_NAME = 'zabilo_session';

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // Fallback to in-memory only if filesystem is read-only
  }
}

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (saved.length >= 32) {
        return saved;
      }
    }
    ensureDataDir();
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SIGNING_SECRET = resolveSessionSecret();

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

const envSiteUrl =
  process.env.WP_SITE_URL && process.env.WP_SITE_URL !== 'https://example.com'
    ? sanitizeSiteUrl(process.env.WP_SITE_URL)
    : '';
const envCk =
  process.env.WC_CONSUMER_KEY &&
  process.env.WC_CONSUMER_KEY !== 'ck_your_woocommerce_consumer_key'
    ? process.env.WC_CONSUMER_KEY.trim()
    : '';
const envCs =
  process.env.WC_CONSUMER_SECRET &&
  process.env.WC_CONSUMER_SECRET !== 'cs_your_woocommerce_consumer_secret'
    ? process.env.WC_CONSUMER_SECRET.trim()
    : '';

// Lock outbound siteUrl to trusted server-configured domain (never writable via client API)
const diskCfg = readJsonSafe<Partial<InternalWpConfig>>(CONFIG_FILE, {});
const wpConfig: InternalWpConfig = {
  siteUrl: envSiteUrl || 'https://zebilo.ir',
  consumerKey: envCk || String(diskCfg.consumerKey || ''),
  consumerSecret: envCs || String(diskCfg.consumerSecret || ''),
  mode: 'live',
  lastSyncAt: diskCfg.lastSyncAt,
  lastError: diskCfg.lastError,
};

let localOrders: AppOrder[] = readJsonSafe<AppOrder[]>(ORDERS_FILE, []);
let addressesByPhone: Record<string, DeliveryAddress[]> = readJsonSafe<
  Record<string, DeliveryAddress[]>
>(ADDRESSES_FILE, {});
let productRequests: ProductRequestEntry[] = readJsonSafe<ProductRequestEntry[]>(
  REQUESTS_FILE,
  []
);
let localTickets: SupportTicket[] = readJsonSafe<SupportTicket[]>(TICKETS_FILE, []);
let walletsByPhone: Record<string, LocalWalletAccount> = readJsonSafe<
  Record<string, LocalWalletAccount>
>(WALLETS_FILE, {});
let localReferrals: LocalReferralRecord[] = readJsonSafe<LocalReferralRecord[]>(
  REFERRALS_FILE,
  []
);
let localReviewsByProduct: Record<string, ProductReview[]> = readJsonSafe<
  Record<string, ProductReview[]>
>(REVIEWS_FILE, {});

function buildWpAuthHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    'X-Zabilo-Token': token,
    ...extra,
  };
}

function getLocalAddressesForPhone(phone: string): DeliveryAddress[] {
  const normalized = normalizeIranPhone(phone);
  return Array.isArray(addressesByPhone[normalized]) ? addressesByPhone[normalized] : [];
}

function setLocalAddressesForPhone(phone: string, list: DeliveryAddress[]) {
  const normalized = normalizeIranPhone(phone);
  if (!normalized) return;
  addressesByPhone = {
    ...addressesByPhone,
    [normalized]: list.slice(0, 20),
  };
  writeJsonSafe(ADDRESSES_FILE, addressesByPhone);
}

function getLocalWalletForPhone(phone: string): LocalWalletAccount {
  const normalized = normalizeIranPhone(phone);
  const existing = walletsByPhone[normalized];
  if (!existing) {
    return { balance: 0, transactions: [] };
  }
  return {
    balance: Math.max(0, Number(existing.balance || 0)),
    transactions: Array.isArray(existing.transactions) ? existing.transactions : [],
  };
}

function setLocalWalletForPhone(phone: string, wallet: LocalWalletAccount) {
  const normalized = normalizeIranPhone(phone);
  if (!normalized) return;
  walletsByPhone = {
    ...walletsByPhone,
    [normalized]: {
      balance: Math.max(0, Math.round(wallet.balance)),
      transactions: wallet.transactions,
    },
  };
  writeJsonSafe(WALLETS_FILE, walletsByPhone);
}

const phoneOrderLocks = new Map<string, Promise<void>>();
const recentOrderTimestampByKey = new Map<string, number>();

async function withPhoneOrderLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
  const prev = phoneOrderLocks.get(lockKey) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next, () => next);
  phoneOrderLocks.set(lockKey, chained);
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (phoneOrderLocks.get(lockKey) === chained) {
      phoneOrderLocks.delete(lockKey);
    }
  }
}

function adjustLocalWallet(
  phone: string,
  type: 'credit' | 'debit',
  amount: number,
  reason: string,
  source: WalletTransaction['source'],
  orderId?: number
): { ok: boolean; balance: number } {
  const cleanAmount = Math.max(0, Math.round(amount));
  const current = getLocalWalletForPhone(phone);
  if (type === 'debit' && current.balance < cleanAmount) {
    return { ok: false, balance: current.balance };
  }
  const nextBalance =
    type === 'credit' ? current.balance + cleanAmount : current.balance - cleanAmount;
  const tx: WalletTransaction = {
    id: `wtx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    amount: cleanAmount,
    reason,
    source,
    ...(orderId ? { orderId } : {}),
    createdAt: new Date().toISOString(),
  };
  setLocalWalletForPhone(phone, {
    balance: nextBalance,
    transactions: [tx, ...current.transactions],
  });
  return { ok: true, balance: nextBalance };
}

function getLocalReferralsForPhone(phone: string): ReferralEntry[] {
  const normalized = normalizeIranPhone(phone);
  return localReferrals
    .filter((r) => r.referrerPhone === normalized)
    .map(({ referrerPhone: _omit, ...entry }) => entry);
}

function markLocalReferralRegistered(phone: string) {
  const normalized = normalizeIranPhone(phone);
  if (!normalized) return;
  let changed = false;
  localReferrals = localReferrals.map((r) => {
    if (r.friendPhone === normalized && r.status === 'invited') {
      changed = true;
      return { ...r, status: 'registered', updatedAt: new Date().toISOString() };
    }
    return r;
  });
  if (changed) {
    writeJsonSafe(REFERRALS_FILE, localReferrals);
  }
}

function maybeRewardLocalReferralOnFirstOrder(phone: string, orderNumber: string) {
  const normalized = normalizeIranPhone(phone);
  if (!normalized) return;
  const priorNonCancelled = localOrders.filter(
    (o) => normalizeIranPhone(o.customerPhone) === normalized && o.status !== 'cancelled'
  );
  if (priorNonCancelled.length > 0) return;

  const idx = localReferrals.findIndex(
    (r) => r.friendPhone === normalized && r.status !== 'rewarded'
  );
  if (idx === -1) return;

  const rewardAmount = SEED_REFERRAL_CONFIG.rewardAmount;
  const refEntry = localReferrals[idx];
  localReferrals[idx] = {
    ...refEntry,
    status: 'rewarded',
    rewardAmount,
    updatedAt: new Date().toISOString(),
  };
  writeJsonSafe(REFERRALS_FILE, localReferrals);
  adjustLocalWallet(
    refEntry.referrerPhone,
    'credit',
    rewardAmount,
    `پاداش اولین خرید دوست دعوت‌شده (${normalized}) · سفارش #${orderNumber}`,
    'referral'
  );
}

function signSession(record: SessionRecord): string {
  const payload = Buffer.from(JSON.stringify(record), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function readVerifiedSession(req: Request): SessionRecord | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return null;
  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) return null;
  const payload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as SessionRecord;
    if (!parsed.phone || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function buildCompactSessionRecord(record: SessionRecord): SessionRecord {
  const cleanAvatar = record.avatar || '';
  if (cleanAvatar.length > 256) {
    profileAvatarCache.set(record.phone, cleanAvatar);
    return { ...record, avatar: '' };
  }
  if (cleanAvatar) {
    profileAvatarCache.set(record.phone, cleanAvatar);
  }
  return record;
}

function resolveSessionAvatar(session: SessionRecord): string {
  return session.avatar || profileAvatarCache.get(session.phone) || '';
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.includes('https');
}

function writeSessionCookie(req: Request, res: Response, record: SessionRecord) {
  const compact = buildCompactSessionRecord(record);
  const signed = signSession(compact);
  const maxAge = 30 * 24 * 60 * 60;
  const securityFlags = isHttpsRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; Max-Age=${maxAge}; ${securityFlags}`
  );
}

function clearSessionCookie(req: Request, res: Response) {
  const securityFlags = isHttpsRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; ${securityFlags}`
  );
}

function verifySameOriginOrHeader(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(
      req.headers['x-forwarded-host'] || req.headers.host || ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function getPublicConfig(): WordPressConfigStatus {
  return {
    siteUrl: wpConfig.siteUrl,
    consumerKeyMasked: '',
    hasSecret: false,
    mode: 'live',
    connectedByDefault: true,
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
    const msg =
      err instanceof Error ? err.message : 'خطا در برقراری ارتباط با فروشگاه زبیلو';
    return {
      ok: false,
      status: 502,
      message: msg,
    };
  }
}

function normalizeAppUpdateConfig(raw: Partial<AppUpdateConfig> | undefined): AppUpdateConfig {
  const base = SEED_REMOTE_CONFIG.appUpdate || {
    latestVersion: APP_VERSION,
    minSupportedVersion: '1.0.0',
    forceUpdate: false,
    title: 'نسخه جدید زبیلو',
    releaseNotes: '',
    storeUrl: 'https://myket.ir/app/ir.zabilo.shop',
    apkUrl: '',
  };
  const envLatest = process.env.APP_LATEST_VERSION?.trim();
  const envMin = process.env.APP_MIN_VERSION?.trim();
  const envForce =
    process.env.APP_FORCE_UPDATE === 'true' || process.env.APP_FORCE_UPDATE === '1';
  const envNotes = process.env.APP_RELEASE_NOTES?.trim();
  const envStoreUrl = process.env.APP_MYKET_URL?.trim() || process.env.APP_STORE_URL?.trim();
  const envApkUrl = sanitizeSafeUpdateUrl(process.env.APP_APK_URL);
  const rawApkUrl = sanitizeSafeUpdateUrl(raw?.apkUrl);
  const resolvedStoreUrl =
    buildMyketStoreLinks(envStoreUrl || raw?.storeUrl || base.storeUrl).webUrl;

  return {
    latestVersion: envLatest || String(raw?.latestVersion || base.latestVersion || APP_VERSION).trim(),
    minSupportedVersion: envMin || String(raw?.minSupportedVersion || base.minSupportedVersion || '1.0.0').trim(),
    forceUpdate: envForce || Boolean(raw?.forceUpdate ?? base.forceUpdate),
    title: String(raw?.title || base.title || '').trim(),
    releaseNotes: envNotes || String(raw?.releaseNotes || base.releaseNotes || '').trim(),
    storeUrl: resolvedStoreUrl,
    apkUrl: envApkUrl || rawApkUrl || sanitizeSafeUpdateUrl(base.apkUrl) || '',
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

async function fetchRemoteConfigFromWp(): Promise<ZabiloRemoteConfig> {
  const cleanUrl = sanitizeSiteUrl(wpConfig.siteUrl);
  try {
    const response = await fetch(`${cleanUrl}/wp-json/zabilo/v1/config`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      return {
        ...SEED_REMOTE_CONFIG,
        appUpdate: normalizeAppUpdateConfig(SEED_REMOTE_CONFIG.appUpdate),
      };
    }
    const raw = (await response.json()) as Partial<ZabiloRemoteConfig>;
    return {
      ...SEED_REMOTE_CONFIG,
      ...raw,
      pluginDetected: Boolean(raw.pluginDetected ?? true),
      ...(raw.payment
        ? {
            payment: {
              onlineEnabled: Boolean(raw.payment.onlineEnabled),
              provider: String(raw.payment.provider || 'aqayepardakht'),
              title: String(raw.payment.title || 'درگاه پرداخت آنلاین آقای پرداخت'),
              sandbox: Boolean(raw.payment.sandbox),
              ...(Array.isArray(raw.payment.gateways)
                ? {
                    gateways: raw.payment.gateways
                      .filter(
                        (
                          gw
                        ): gw is {
                          id: 'aqayepardakht' | 'zarinpal' | 'behpardakht';
                          enabled: boolean;
                          title: string;
                          sandbox?: boolean;
                        } =>
                          Boolean(
                            gw &&
                              (gw.id === 'aqayepardakht' ||
                                gw.id === 'zarinpal' ||
                                gw.id === 'behpardakht')
                          )
                      )
                      .map((gw) => ({
                        id: gw.id,
                        enabled: Boolean(gw.enabled),
                        title:
                          String(gw.title || '').trim() ||
                          (gw.id === 'zarinpal'
                            ? 'درگاه پرداخت آنلاین زرین‌پال'
                            : gw.id === 'behpardakht'
                              ? 'درگاه پرداخت آنلاین به‌پرداخت ملت'
                              : 'درگاه پرداخت آنلاین آقای پرداخت'),
                        sandbox: Boolean(gw.sandbox),
                      })),
                  }
                : {}),
            },
          }
        : {}),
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
      bundleProducts: Array.isArray((raw as { bundleProducts?: unknown }).bundleProducts)
        ? ((raw as { bundleProducts?: unknown[] }).bundleProducts || [])
            .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
            .map((entry) =>
              'visualKey' in entry && typeof entry.price === 'number' && typeof entry.inStock === 'boolean'
                ? (entry as unknown as AppProduct)
                : mapWooProductToAppProduct(entry as unknown as Parameters<typeof mapWooProductToAppProduct>[0])
            )
        : [],
      staticCatalogUrl: sanitizeSafeUpdateUrl(
        (raw as { staticCatalogUrl?: string }).staticCatalogUrl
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
      appUpdate: normalizeAppUpdateConfig(raw.appUpdate),
    };
  } catch {
    return {
      ...SEED_REMOTE_CONFIG,
      appUpdate: normalizeAppUpdateConfig(SEED_REMOTE_CONFIG.appUpdate),
    };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const defaultJsonParser = express.json({ limit: '1mb' });
  const aiCatalogJsonParser = express.json({ limit: '4mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/ai/assistant') {
      aiCatalogJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  if (getBackendMode() === 'postgres') {
    app.use(createStrictCorsMiddleware());
    app.use(createPhase1PostgresRouter());
    app.use(createPhase2PostgresRouter());
    app.use(createPhase3PostgresRouter());
    app.use(createPhase4PostgresRouter());
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'live',
      backendMode: getBackendMode(),
      postgresConfigured: isPostgresConfigured(),
      connectedByDefault: true,
      siteUrl: wpConfig.siteUrl,
    });
  });

  app.get('/api/auth/session', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }

    let customer: {
      name: string;
      phone: string;
      email: string;
      avatar: string;
      walletBalance: number;
      addresses: DeliveryAddress[];
    } = {
      name: session.name,
      phone: session.phone,
      email: session.email || '',
      avatar: resolveSessionAvatar(session),
      walletBalance:
        typeof session.walletBalance === 'number'
          ? session.walletBalance
          : getLocalWalletForPhone(session.phone).balance,
      addresses: getLocalAddressesForPhone(session.phone),
    };

    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/profile`,
          {
            headers: buildWpAuthHeaders(session.wpToken),
            signal: AbortSignal.timeout(4500),
          }
        );
        if (remote.ok) {
          const data = (await remote.json()) as {
            ok?: boolean;
            customer?: {
              name?: string;
              phone?: string;
              email?: string;
              avatar?: string;
              walletBalance?: number;
              addresses?: DeliveryAddress[];
            };
          };
          if (data.ok && data.customer) {
            const remoteAddresses = Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : customer.addresses;
            const remoteWallet =
              typeof data.customer.walletBalance === 'number'
                ? data.customer.walletBalance
                : customer.walletBalance;
            customer = {
              name: data.customer.name || customer.name,
              phone: data.customer.phone || customer.phone,
              email: data.customer.email ?? customer.email,
              avatar: data.customer.avatar ?? customer.avatar,
              walletBalance: remoteWallet,
              addresses: remoteAddresses,
            };
            if (customer.avatar) {
              profileAvatarCache.set(customer.phone, customer.avatar);
            }
            if (Array.isArray(data.customer.addresses)) {
              setLocalAddressesForPhone(customer.phone, data.customer.addresses);
            }
          }
        }
      } catch {
        // Fallback to cached session values
      }
    }

    res.json({
      authenticated: true,
      customer,
    });
  });

  app.get('/api/auth/profile', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }

    let customer: {
      name: string;
      phone: string;
      email: string;
      avatar: string;
      walletBalance: number;
      addresses: DeliveryAddress[];
    } = {
      name: session.name,
      phone: session.phone,
      email: session.email || '',
      avatar: resolveSessionAvatar(session),
      walletBalance:
        typeof session.walletBalance === 'number'
          ? session.walletBalance
          : getLocalWalletForPhone(session.phone).balance,
      addresses: getLocalAddressesForPhone(session.phone),
    };

    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/profile`,
          {
            headers: buildWpAuthHeaders(session.wpToken),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (remote.ok) {
          const data = (await remote.json()) as {
            ok?: boolean;
            customer?: {
              name?: string;
              phone?: string;
              email?: string;
              avatar?: string;
              walletBalance?: number;
              addresses?: DeliveryAddress[];
            };
          };
          if (data.ok && data.customer) {
            const remoteAddresses = Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : customer.addresses;
            const remoteWallet =
              typeof data.customer.walletBalance === 'number'
                ? data.customer.walletBalance
                : customer.walletBalance;
            customer = {
              name: data.customer.name || customer.name,
              phone: data.customer.phone || customer.phone,
              email: data.customer.email ?? customer.email,
              avatar: data.customer.avatar ?? customer.avatar,
              walletBalance: remoteWallet,
              addresses: remoteAddresses,
            };
            if (customer.avatar) {
              profileAvatarCache.set(customer.phone, customer.avatar);
            }
            if (Array.isArray(data.customer.addresses)) {
              setLocalAddressesForPhone(customer.phone, data.customer.addresses);
            }
          }
        }
      } catch {
        // Return cached session profile
      }
    }

    res.json({ ok: true, customer });
  });

  app.post('/api/auth/profile', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }

    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }

    const body = req.body as {
      name?: string;
      email?: string;
      avatar?: string;
    };
    const nextName =
      typeof body.name === 'string'
        ? body.name.replace(/\s+/g, ' ').trim()
        : session.name;
    if (
      typeof body.name === 'string' &&
      nextName.length > 0 &&
      (nextName.length < 2 || nextName.length > 80)
    ) {
      res.status(400).json({
        ok: false,
        message: 'نام و نام خانوادگی باید بین ۲ تا ۸۰ کاراکتر باشد.',
      });
      return;
    }
    const nextEmail = typeof body.email === 'string' ? body.email.trim() : (session.email || '');
    const nextAvatar = typeof body.avatar === 'string' ? body.avatar.trim() : resolveSessionAvatar(session);

    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/profile`,
          {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, {
              'Content-Type': 'application/json',
            }),
            body: JSON.stringify({
              name: nextName,
              email: nextEmail,
              avatar: nextAvatar,
            }),
            signal: AbortSignal.timeout(9000),
          }
        );

        if (remote.status !== 404) {
          const data = (await remote.json()) as {
            ok?: boolean;
            message?: string;
            customer?: {
              name?: string;
              phone?: string;
              email?: string;
              avatar?: string;
              walletBalance?: number;
              addresses?: DeliveryAddress[];
            };
          };
          if (!remote.ok || !data.ok || !data.customer) {
            res.status(remote.status >= 400 ? remote.status : 400).json({
              ok: false,
              message: data.message || 'ذخیره اطلاعات در سایت ناموفق بود.',
            });
            return;
          }

          const syncedCustomer = {
            name: data.customer.name || nextName || 'کاربر زبیلو',
            phone: data.customer.phone || session.phone,
            email: data.customer.email ?? nextEmail,
            avatar: data.customer.avatar ?? nextAvatar,
            walletBalance:
              typeof data.customer.walletBalance === 'number'
                ? data.customer.walletBalance
                : getLocalWalletForPhone(session.phone).balance,
            addresses: Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : getLocalAddressesForPhone(session.phone),
          };

          writeSessionCookie(req, res, {
            ...session,
            name: syncedCustomer.name,
            email: syncedCustomer.email,
            avatar: syncedCustomer.avatar,
            walletBalance: syncedCustomer.walletBalance,
          });
          res.json({ ok: true, customer: syncedCustomer });
          return;
        }
      } catch {
        // Fall through to local session update if WP is temporarily unreachable
      }
    }

    const updatedCustomer = {
      name: nextName || session.name || 'کاربر زبیلو',
      phone: session.phone,
      email: nextEmail,
      avatar: nextAvatar,
      walletBalance: getLocalWalletForPhone(session.phone).balance,
      addresses: getLocalAddressesForPhone(session.phone),
    };

    if (nextAvatar === '') {
      profileAvatarCache.delete(session.phone);
    } else {
      profileAvatarCache.set(session.phone, nextAvatar);
    }

    writeSessionCookie(req, res, {
      ...session,
      name: updatedCustomer.name,
      email: updatedCustomer.email,
      avatar: updatedCustomer.avatar,
      walletBalance: updatedCustomer.walletBalance,
    });
    res.json({ ok: true, customer: updatedCustomer });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (session?.phone) {
      profileAvatarCache.delete(session.phone);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/store/addresses', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, addresses: [] });
      return;
    }

    const fallbackList = getLocalAddressesForPhone(session.phone);
    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/addresses`,
          {
            headers: buildWpAuthHeaders(session.wpToken),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (remote.ok) {
          const data = (await remote.json()) as {
            ok?: boolean;
            addresses?: DeliveryAddress[];
          };
          if (data.ok && Array.isArray(data.addresses)) {
            setLocalAddressesForPhone(session.phone, data.addresses);
            res.json({ ok: true, source: 'wordpress', addresses: data.addresses });
            return;
          }
        }
      } catch {
        // Return cached local addresses if WP unreachable
      }
    }

    res.json({ ok: true, source: 'local', addresses: fallbackList });
  });

  app.post('/api/store/addresses', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }

    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }

    const body = req.body as { addresses?: DeliveryAddress[] };
    if (!Array.isArray(body.addresses)) {
      res.status(400).json({ ok: false, message: 'لیست آدرس‌ها معتبر نیست.' });
      return;
    }

    setLocalAddressesForPhone(session.phone, body.addresses);

    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/addresses`,
          {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, {
              'Content-Type': 'application/json',
            }),
            body: JSON.stringify({ addresses: body.addresses }),
            signal: AbortSignal.timeout(7000),
          }
        );
        if (remote.ok) {
          const data = (await remote.json()) as {
            ok?: boolean;
            addresses?: DeliveryAddress[];
          };
          if (data.ok && Array.isArray(data.addresses)) {
            setLocalAddressesForPhone(session.phone, data.addresses);
            res.json({ ok: true, addresses: data.addresses });
            return;
          }
        }
      } catch {
        // Kept locally even if WP unreachable
      }
    }

    res.json({ ok: true, addresses: getLocalAddressesForPhone(session.phone) });
  });

  app.get('/api/wp/config', (_req, res) => {
    res.json(getPublicConfig());
  });

  app.post('/api/wp/test', async (_req, res) => {
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const [cfgRes, catRes, storeRes] = await Promise.all([
        fetch(`${siteUrl}/wp-json/zabilo/v1/config`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        }),
        fetch(`${siteUrl}/wp-json/zabilo/v1/catalog`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        }),
        fetch(`${siteUrl}/wp-json/wc/store/v1/products?per_page=20`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        }),
      ]);

      let productCount = 0;
      if (catRes.ok) {
        const catJson = (await catRes.json()) as { products?: unknown[] };
        productCount = Array.isArray(catJson.products) ? catJson.products.length : 0;
      } else if (storeRes.ok) {
        const storeJson = (await storeRes.json()) as unknown[];
        productCount = Array.isArray(storeJson) ? storeJson.length : 0;
      }

      if (cfgRes.ok && catRes.ok) {
        res.json({
          ok: true,
          pluginDetected: true,
          productCount,
          message: `اتصال خودکار و کامل به فروشگاه زبیلو برقرار است (${toPersianDigits(
            productCount
          )} محصول).`,
        });
        return;
      }

      if (cfgRes.ok || storeRes.ok) {
        res.json({
          ok: true,
          pluginDetected: cfgRes.ok,
          productCount,
          message: `فروشگاه متصل است (${toPersianDigits(
            productCount
          )} محصول). فایل افزونه نسخه ۲.۰.۰ آماده دریافت و بروزرسانی است.`,
        });
        return;
      }

      res.json({
        ok: false,
        pluginDetected: false,
        message: 'اتصال با فروشگاه زبیلو برقرار نشد.',
      });
    } catch {
      res.json({
        ok: false,
        message: 'برقراری ارتباط با سایت فروشگاه زبیلو ناموفق بود.',
      });
    }
  });

  const catalogCache = new Map<
    string,
    { expiresAt: number; payload: { source: 'wordpress'; syncedAt: string; products: AppProduct[]; categories: AppCategory[] } }
  >();
  const CATALOG_CACHE_TTL_MS = 3 * 60 * 1000;

  app.get('/api/store/catalog', async (req, res) => {
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const forceSync = String(req.query.sync || '') === '1';

    if (!forceSync) {
      const cached = catalogCache.get(siteUrl);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }
    }

    // 1. Primary secure default: zabilo/v1/catalog bridge endpoint (no admin keys required)
    const fetchAllStoreCategories = async (): Promise<AppCategory[]> => {
      const collected: WooCategoryRaw[] = [];
      for (let page = 1; page <= 5; page += 1) {
        try {
          const r = await fetch(
            `${siteUrl}/wp-json/wc/store/v1/products/categories?per_page=100&page=${page}`,
            {
              headers: { Accept: 'application/json' },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (!r.ok) break;
          const chunk = (await r.json()) as WooCategoryRaw[];
          if (!Array.isArray(chunk) || chunk.length === 0) break;
          collected.push(...chunk);
          if (chunk.length < 100) break;
        } catch {
          break;
        }
      }
      return collected
        .filter(isValidWooCategory)
        .map((c, idx) => mapWooCategoryToAppCategory(c, idx));
    };

    // 1a. Fast path: static NVMe catalog snapshot (~1.3s for all 3000+ products)
    const mapBridgeCatalogPayload = async (data: {
      ok?: boolean;
      products?: WooProductRaw[];
      categories?: WooCategoryRaw[];
    }) => {
      wpConfig.lastSyncAt = new Date().toISOString();
      wpConfig.lastError = undefined;
      let mappedCats = Array.isArray(data.categories)
        ? data.categories
            .filter(isValidWooCategory)
            .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
        : [];
      const hasParentInfo = mappedCats.some(
        (c) => typeof c.parentId === 'number' && c.parentId > 0
      );
      if (!hasParentInfo && mappedCats.length > 0) {
        const storeRefCats = await fetchAllStoreCategories();
        if (storeRefCats.length > 0) {
          mappedCats = mergeCategoryParentIds(mappedCats, storeRefCats);
        }
      }
      const payload = {
        source: 'wordpress' as const,
        syncedAt: wpConfig.lastSyncAt,
        products: (data.products || []).map(mapWooProductToAppProduct),
        categories: mappedCats,
      };
      catalogCache.set(siteUrl, {
        expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
        payload,
      });
      return payload;
    };

    if (!forceSync) {
      try {
        const snapRes = await fetch(
          `${siteUrl}/wp-content/uploads/zabilo-cache/catalog-compact.json`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(12000),
          }
        );
        if (snapRes.ok) {
          const snapData = (await snapRes.json()) as {
            ok?: boolean;
            products?: WooProductRaw[];
            categories?: WooCategoryRaw[];
          };
          if (Array.isArray(snapData.products) && snapData.products.length > 0) {
            const payload = await mapBridgeCatalogPayload(snapData);
            res.json(payload);
            return;
          }
        }
      } catch {
        // Fall through to live bridge compact endpoint
      }
    }

    // 1b. Live WP bridge compact catalog endpoint (use compact=1 + 25s timeout so it never truncates at 100 items)
    try {
      const bridgeRes = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/catalog?compact=1${forceSync ? '&sync=1' : ''}`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(25000),
        }
      );
      if (bridgeRes.ok) {
        const data = (await bridgeRes.json()) as {
          ok?: boolean;
          products?: WooProductRaw[];
          categories?: WooCategoryRaw[];
        };
        if (data.ok && Array.isArray(data.products)) {
          const payload = await mapBridgeCatalogPayload(data);
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall through to WooCommerce public Store API fallback
    }

    // 2. Public WooCommerce Store API fallback (/wc/store/v1 - zero admin keys required)
    try {
      const [storeProdRes, storeCats] = await Promise.all([
        fetch(`${siteUrl}/wp-json/wc/store/v1/products?per_page=100`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }),
        fetchAllStoreCategories(),
      ]);
      if (storeProdRes.ok) {
        const rawProds = (await storeProdRes.json()) as WooStoreProductRaw[];
        if (Array.isArray(rawProds)) {
          wpConfig.lastSyncAt = new Date().toISOString();
          wpConfig.lastError = undefined;
          const payload = {
            source: 'wordpress' as const,
            syncedAt: wpConfig.lastSyncAt,
            products: rawProds.map(mapWooStoreProductToAppProduct),
            categories: storeCats,
          };
          catalogCache.set(siteUrl, {
            expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
            payload,
          });
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall through to server-side WC REST fallback if configured
    }

    // 2. Server-side WooCommerce fallback (credentials stay strictly on server)
    if (wpConfig.siteUrl && wpConfig.consumerKey && wpConfig.consumerSecret) {
      const [prodRes, catRes] = await Promise.all([
        fetchFromWoo<WooProductRaw[]>(
          '/products?per_page=100&status=publish',
          wpConfig
        ),
        fetchFromWoo<WooCategoryRaw[]>(
          '/products/categories?per_page=100&hide_empty=false',
          wpConfig
        ),
      ]);

      if (prodRes.ok && Array.isArray(prodRes.data)) {
        const products: AppProduct[] = prodRes.data.map(mapWooProductToAppProduct);
        const categories: AppCategory[] =
          catRes.ok && Array.isArray(catRes.data)
            ? catRes.data
                .filter(isValidWooCategory)
                .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
            : [];

        wpConfig.lastSyncAt = new Date().toISOString();
        wpConfig.lastError = undefined;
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
        : 'دریافت محصولات از فروشگاه زبیلو ناموفق بود.';
      wpConfig.lastError = errMsg;
      res.json({
        source: 'error',
        warning: errMsg,
        syncedAt: new Date().toISOString(),
        products: [],
        categories: [],
      });
      return;
    }

    res.json({
      source: 'unconfigured',
      warning: 'اتصال با فروشگاه زبیلو موقتاً در دسترس نیست.',
      syncedAt: wpConfig.lastSyncAt || new Date().toISOString(),
      products: [],
      categories: [],
    });
  });

  app.get('/api/store/products', async (req, res) => {
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const categoryId = String(req.query.categoryId || '').trim();
    const slug = String(req.query.slug || '').trim();
    const wpCategoryIdRaw = Number(req.query.wpCategoryId || 0);
    const wpCategoryId = Number.isFinite(wpCategoryIdRaw) && wpCategoryIdRaw > 0 ? Math.round(wpCategoryIdRaw) : 0;
    const categoryName = String(req.query.categoryName || '').trim();
    const search = String(req.query.search || '').trim();

    const hasCategoryFilter = Boolean(categoryId || slug || wpCategoryId > 0 || categoryName);
    const hasSearchFilter = search.length > 0;
    const bridgeCategoryToken =
      wpCategoryId > 0 ? String(wpCategoryId) : slug || categoryId || categoryName;

    // 1. Try bridge plugin endpoint when it confirms server-side category/search filtering
    try {
      const bridgeParams = new URLSearchParams();
      if (hasCategoryFilter && bridgeCategoryToken) {
        bridgeParams.set('category', bridgeCategoryToken);
      }
      if (hasSearchFilter) {
        bridgeParams.set('search', search);
      }
      const bridgeQs = bridgeParams.toString();
      const bridgeRes = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/catalog${bridgeQs ? `?${bridgeQs}` : ''}`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }
      );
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
          res.json({
            ok: true,
            products: data.products.map(mapWooProductToAppProduct),
          });
          return;
        }
      }
    } catch {
      // Fall through to WooCommerce Store API
    }

    // 2. Public WooCommerce Store API (/wc/store/v1/products)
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
          `${siteUrl}/wp-json/wc/store/v1/products/categories?per_page=100`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
          }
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
        // Ignore category lookup error
      }
    }

    if (!hasCategoryFilter || resolvedWpCategoryId > 0 || hasSearchFilter) {
      try {
        const collected: WooStoreProductRaw[] = [];
        for (let page = 1; page <= 3; page++) {
          const params = new URLSearchParams({
            per_page: '100',
            page: String(page),
          });
          if (resolvedWpCategoryId > 0) {
            params.set('category', String(resolvedWpCategoryId));
          }
          if (hasSearchFilter) {
            params.set('search', search);
          }
          const storeRes = await fetch(
            `${siteUrl}/wp-json/wc/store/v1/products?${params.toString()}`,
            {
              headers: { Accept: 'application/json' },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (!storeRes.ok) break;
          const pageItems = (await storeRes.json()) as WooStoreProductRaw[];
          if (!Array.isArray(pageItems) || pageItems.length === 0) break;
          collected.push(...pageItems);
          if (pageItems.length < 100) break;
        }
        if (collected.length > 0 || resolvedWpCategoryId > 0 || hasSearchFilter) {
          res.json({
            ok: true,
            products: collected.map(mapWooStoreProductToAppProduct),
          });
          return;
        }
      } catch {
        // Fall through to server-side WC REST fallback
      }
    }

    // 3. Server-side WooCommerce REST fallback if configured
    if (wpConfig.siteUrl && wpConfig.consumerKey && wpConfig.consumerSecret) {
      const wcParams = new URLSearchParams({
        per_page: '100',
        status: 'publish',
      });
      if (resolvedWpCategoryId > 0) {
        wcParams.set('category', String(resolvedWpCategoryId));
      }
      if (hasSearchFilter) {
        wcParams.set('search', search);
      }
      const prodRes = await fetchFromWoo<WooProductRaw[]>(
        `/products?${wcParams.toString()}`,
        wpConfig
      );
      if (prodRes.ok && Array.isArray(prodRes.data)) {
        res.json({
          ok: true,
          products: prodRes.data.map(mapWooProductToAppProduct),
        });
        return;
      }
    }

    res.json({ ok: false, products: [] });
  });

  const expireLocalAbandonedPendingOrders = () => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    let changed = false;
    localOrders = localOrders.map((ord) => {
      if (ord.status !== 'pending' || ord.wpSynced) return ord;
      const createdTs = Date.parse(ord.createdAtIso || '');
      if (!Number.isFinite(createdTs) || createdTs > cutoff) return ord;
      changed = true;
      if (ord.walletUsed && ord.walletUsed > 0 && ord.customerPhone) {
        adjustLocalWallet(
          ord.customerPhone,
          'credit',
          ord.walletUsed,
          `بازگشت وجه کیف پول بابت لغو خودکار سفارش پرداخت‌نشده #${ord.orderNumber}`,
          'refund',
          ord.wpOrderId
        );
      }
      return { ...ord, status: 'cancelled' as const };
    });
    if (changed) {
      writeJsonSafe(ORDERS_FILE, localOrders);
    }
  };

  app.get('/api/store/orders', async (req, res) => {
    expireLocalAbandonedPendingOrders();
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);

    if (session?.wpToken) {
      try {
        const bridgeRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/orders`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(8000),
        });
        if (bridgeRes.ok) {
          const data = (await bridgeRes.json()) as {
            ok?: boolean;
            orders?: WooOrderRaw[];
          };
          if (data.ok && Array.isArray(data.orders)) {
            const wpMapped = data.orders.map(mapWooOrderToAppOrder);
            const wpOrderIds = new Set(wpMapped.map((o) => o.wpOrderId));
            const localOnly = localOrders.filter(
              (o) =>
                o.customerPhone === session.phone &&
                (!o.wpOrderId || !wpOrderIds.has(o.wpOrderId))
            );
            res.json({
              source: 'wordpress',
              orders: [...wpMapped, ...localOnly],
            });
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }

    if (session?.phone) {
      const userLocal = localOrders.filter((o) => o.customerPhone === session.phone);
      res.json({ source: 'local', orders: userLocal });
      return;
    }

    res.json({
      source: 'unauthenticated',
      orders: [],
    });
  });

  app.post('/api/store/orders', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }

    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      address?: DeliveryAddress;
      deliverySlot?: DeliverySlot;
      shippingMethod?: ShippingMethodId;
      paymentMethod?: PaymentMethodId | string;
      paymentGateway?: 'aqayepardakht' | 'zarinpal' | 'behpardakht' | string;
      useWallet?: boolean;
      loyaltyPointsToRedeem?: number;
      customerNote?: string;
      isOtherRecipient?: boolean;
      recipientName?: string;
      recipientPhone?: string;
      couponCode?: string;
      substitutionPolicy?: SubstitutionPolicy;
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
    if (!isValidCoordinatePair(body.address.lat, body.address.lng)) {
      res.status(400).json({
        ok: false,
        message: 'برای ثبت سفارش و مسیریابی پیک، ارسال موقعیت دقیق روی نقشه الزامی است.',
      });
      return;
    }
    if (String(body.paymentMethod || '').trim().toLowerCase() === 'cod') {
      res.status(400).json({
        ok: false,
        message: 'پرداخت درب منزل غیرفعال شده است. لطفاً پرداخت آنلاین یا کیف پول را انتخاب کنید.',
      });
      return;
    }
    if (!body.deliverySlot) {
      res.status(400).json({ ok: false, message: 'لطفاً زمان ارسال را انتخاب کنید.' });
      return;
    }

    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const bodyWithMeta = body as typeof body & { idempotencyKey?: string };
    const lockPhone = normalizeIranPhone(session?.phone || body.customerPhone || '') || (req.ip || 'guest');

    await withPhoneOrderLock(lockPhone, async () => {
      const nowMs = Date.now();
      const prevOrderAt = recentOrderTimestampByKey.get(lockPhone) ?? 0;
      if (nowMs - prevOrderAt < 2500) {
        res.status(429).json({
          ok: false,
          message: 'سفارش قبلی شما در حال ثبت است. لطفاً چند لحظه صبر کنید.',
        });
        return;
      }
      recentOrderTimestampByKey.set(lockPhone, nowMs);

      if (session?.wpToken) {
        try {
          const bridgeRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/orders`, {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, {
              'Content-Type': 'application/json',
            }),
            body: JSON.stringify({
              customerName: body.customerName || session.name || 'کاربر زبیلو',
              address: body.address,
              deliverySlot: body.deliverySlot,
              shippingMethod: body.shippingMethod || 'standard',
              paymentMethod: body.paymentMethod || 'online',
              ...(body.paymentGateway === 'zarinpal' ||
              body.paymentGateway === 'aqayepardakht' ||
              body.paymentGateway === 'behpardakht'
                ? { paymentGateway: body.paymentGateway }
                : {}),
              useWallet: Boolean(body.useWallet),
              ...(typeof body.loyaltyPointsToRedeem === 'number' && body.loyaltyPointsToRedeem > 0
                ? { loyaltyPointsToRedeem: Math.floor(body.loyaltyPointsToRedeem) }
                : {}),
              customerNote: body.customerNote,
              ...(body.isOtherRecipient && body.recipientName && body.recipientPhone
                ? {
                    isOtherRecipient: true,
                    recipientName: String(body.recipientName).trim(),
                    recipientPhone: normalizeIranPhone(String(body.recipientPhone)),
                  }
                : {}),
              couponCode: body.couponCode,
              substitutionPolicy:
                body.substitutionPolicy === 'replace_similar' ||
                body.substitutionPolicy === 'refund_wallet' ||
                body.substitutionPolicy === 'call_first'
                  ? body.substitutionPolicy
                  : 'call_first',
              ...(typeof (bodyWithMeta as { paymentReturnUrl?: string }).paymentReturnUrl === 'string'
                ? { paymentReturnUrl: (bodyWithMeta as { paymentReturnUrl?: string }).paymentReturnUrl }
                : {}),
              ...(bodyWithMeta.idempotencyKey ? { idempotencyKey: bodyWithMeta.idempotencyKey } : {}),
              items: body.items!.map((it) => ({
                productId: it.product.wpProductId || it.product.id,
                quantity: it.quantity,
              })),
            }),
            signal: AbortSignal.timeout(25000),
          });
          if (bridgeRes.ok) {
            const data = (await bridgeRes.json()) as {
              ok?: boolean;
              order?: WooOrderRaw;
              walletBalance?: number;
              loyaltyBalance?: number;
              payment?: Record<string, unknown>;
            };
            if (data.ok && data.order) {
              const mapped = mapWooOrderToAppOrder(data.order);
              localOrders = [mapped, ...localOrders];
              writeJsonSafe(ORDERS_FILE, localOrders);
              if (typeof data.walletBalance === 'number') {
                writeSessionCookie(req, res, {
                  ...session,
                  walletBalance: data.walletBalance,
                });
              }
              if (body.address) {
                const prevAddrs = getLocalAddressesForPhone(session.phone);
                const exists = prevAddrs.some(
                  (a) => a.id === body.address!.id || a.addressLine === body.address!.addressLine
                );
                if (!exists) {
                  setLocalAddressesForPhone(session.phone, [...prevAddrs, body.address]);
                }
              }
              res.status(201).json({
                ok: true,
                order: mapped,
                ...(typeof data.walletBalance === 'number'
                  ? { walletBalance: data.walletBalance }
                  : {}),
                ...(typeof data.loyaltyBalance === 'number'
                  ? { loyaltyBalance: data.loyaltyBalance }
                  : {}),
                ...(data.payment ? { payment: data.payment } : {}),
              });
              return;
            }
          } else if (bridgeRes.status >= 400 && bridgeRes.status < 500 && bridgeRes.status !== 404) {
            recentOrderTimestampByKey.delete(lockPhone);
            const errData = (await bridgeRes.json().catch(() => ({}))) as {
              message?: string;
            };
            res.status(bridgeRes.status).json({
              ok: false,
              message: errData.message || 'امکان ثبت سفارش در فروشگاه وجود نداشت.',
            });
            return;
          } else if (bridgeRes.status >= 500 && body.paymentMethod !== 'wallet') {
            recentOrderTimestampByKey.delete(lockPhone);
            const errData = (await bridgeRes.json().catch(() => ({}))) as {
              message?: string;
            };
            res.status(bridgeRes.status).json({
              ok: false,
              message:
                errData.message ||
                'خطای موقت در برقراری ارتباط با درگاه پرداخت یا سرور فروشگاه. لطفاً دوباره تلاش کنید.',
            });
            return;
          }
        } catch {
          if (body.paymentMethod !== 'wallet') {
            recentOrderTimestampByKey.delete(lockPhone);
            res.status(504).json({
              ok: false,
              message:
                'پاسخ از درگاه پرداخت یا سرور فروشگاه دریافت نشد. لطفاً اتصال یا وضعیت درگاه را بررسی و دوباره تلاش کنید.',
            });
            return;
          }
          // Fall through to fallback only for wallet orders
        }
      }

      let couponObj: CouponInfo | null = null;
      if (body.couponCode) {
        try {
          const cpnRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/coupons/validate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: body.couponCode.trim().toUpperCase() }),
            signal: AbortSignal.timeout(6000),
          });
          if (cpnRes.ok) {
            const cData = (await cpnRes.json()) as {
              ok?: boolean;
              coupon?: {
                code: string;
                discount_type: string;
                amount: string;
                free_shipping: boolean;
                description?: string;
              };
            };
            if (cData.ok && cData.coupon) {
              couponObj = {
                code: cData.coupon.code.toUpperCase(),
                type: cData.coupon.free_shipping
                  ? 'free_shipping'
                  : cData.coupon.discount_type === 'percent'
                    ? 'percent'
                    : 'fixed',
                amount: Number(cData.coupon.amount || 0),
                description: cData.coupon.description || `کد تخفیف ${cData.coupon.code}`,
              };
            }
          }
        } catch {
          // Ignore bridge coupon check error
        }
      }

      const remoteDelivery = await fetchRemoteConfigFromWp();
      const shippingMethod: ShippingMethodId = body.shippingMethod || 'standard';
      const configuredSlot = remoteDelivery.delivery.slots.find(
        (s) => s.id === body.deliverySlot?.id
      );
      const isSameDaySlot = (configuredSlot?.isSameDay ?? body.deliverySlot?.isSameDay) !== false;
      const tehranDateInfo = getTehranClockParts(undefined, isSameDaySlot ? 0 : 1);
      const targetDeliveryDate =
        body.deliverySlot!.deliveryDate || configuredSlot?.deliveryDate || tehranDateInfo.ymd;
      const targetDeliveryJalali =
        body.deliverySlot!.deliveryDateJalali ||
        configuredSlot?.deliveryDateJalali ||
        tehranDateInfo.jalaliYmd;
      const targetDeliveryJalaliLabel =
        body.deliverySlot!.deliveryDateLabel ||
        configuredSlot?.deliveryDateLabel ||
        tehranDateInfo.jalaliLabel;

      if (configuredSlot) {
        if (
          configuredSlot.allowedShippingMethods &&
          configuredSlot.allowedShippingMethods.length > 0 &&
          !configuredSlot.allowedShippingMethods.includes(shippingMethod)
        ) {
          recentOrderTimestampByKey.delete(lockPhone);
          res.status(400).json({
            ok: false,
            message: 'بازه زمانی انتخاب‌شده با روش ارسال سازگار نیست.',
          });
          return;
        }
        const currentHour =
          remoteDelivery.delivery.serverHourTehran ?? getTehranClockParts().hour;
        const cutoffHour = remoteDelivery.delivery.sameDayCutoffHour ?? 20;
        if (isSameDaySlot) {
          if (currentHour >= cutoffHour) {
            recentOrderTimestampByKey.delete(lockPhone);
            res.status(400).json({
              ok: false,
              message: 'مهلت ارسال امروز به پایان رسیده است.',
            });
            return;
          }
          if (
            !configuredSlot.isExpress &&
            typeof configuredSlot.startHour === 'number' &&
            configuredSlot.startHour > 0 &&
            currentHour >= configuredSlot.startHour
          ) {
            recentOrderTimestampByKey.delete(lockPhone);
            res.status(400).json({
              ok: false,
              message: 'زمان انتخاب این بازه گذشته است.',
            });
            return;
          }
          if (
            configuredSlot.isExpress &&
            typeof configuredSlot.endHour === 'number' &&
            configuredSlot.endHour > 0 &&
            currentHour >= configuredSlot.endHour
          ) {
            recentOrderTimestampByKey.delete(lockPhone);
            res.status(400).json({
              ok: false,
              message: 'بازه ارسال سریع برای امروز به پایان رسیده است.',
            });
            return;
          }
        }
        if (typeof configuredSlot.maxOrders === 'number' && configuredSlot.maxOrders > 0) {
          expireLocalAbandonedPendingOrders();
          const bookedInSlot = localOrders.filter(
            (o) =>
              o.status !== 'cancelled' &&
              o.deliverySlotId === configuredSlot.id &&
              (!o.deliveryDate || o.deliveryDate === targetDeliveryDate)
          ).length;
          if (bookedInSlot >= configuredSlot.maxOrders) {
            recentOrderTimestampByKey.delete(lockPhone);
            res.status(409).json({
              ok: false,
              message: 'ظرفیت پذیرش این بازه زمانی تکمیل شده است. لطفاً بازه دیگری انتخاب کنید.',
            });
            return;
          }
        }
      }

      const expressExtraFee =
        shippingMethod === 'express' ? remoteDelivery.delivery.expressDeliveryFee : 0;
      const summary = calculateCartSummary(
        body.items!,
        couponObj,
        (body.deliverySlot!.extraFee ?? 0) + expressExtraFee,
        {
          freeShippingThreshold: remoteDelivery.delivery.freeShippingThreshold,
          standardDeliveryFee: remoteDelivery.delivery.standardDeliveryFee,
          bundles: remoteDelivery.bundles,
        }
      );
      const safeSubPolicy: SubstitutionPolicy =
        body.substitutionPolicy === 'replace_similar' ||
        body.substitutionPolicy === 'refund_wallet' ||
        body.substitutionPolicy === 'call_first'
          ? body.substitutionPolicy
          : 'call_first';
      const cashbackEval = calculateOrderCashback(summary.subtotal, remoteDelivery.cashback);

      const requestedPaymentMethod: PaymentMethodId =
        body.paymentMethod === 'wallet' ? 'wallet' : 'online';
      const useWallet = Boolean(body.useWallet) || requestedPaymentMethod === 'wallet';
      const customerName = body.customerName?.trim() || session?.name || 'کاربر زبیلو';
      const customerPhone = normalizeIranPhone(session?.phone || body.customerPhone || '');

      const localWallet = getLocalWalletForPhone(customerPhone);
      const walletSplit = computeWalletSplit(localWallet.balance, summary.totalPayable, useWallet);

      if (requestedPaymentMethod === 'wallet' && !walletSplit.coveredByWalletFull) {
        recentOrderTimestampByKey.delete(lockPhone);
        res.status(400).json({
          ok: false,
          message: 'موجودی کیف پول شما برای پرداخت کامل این سفارش کافی نیست.',
        });
        return;
      }

      const effectivePaymentMethod: PaymentMethodId = walletSplit.coveredByWalletFull
        ? 'wallet'
        : 'online';
      const effectivePaymentTitle =
        walletSplit.walletUsed > 0 && walletSplit.remainingPayable > 0
          ? `${getPaymentMethodTitle(effectivePaymentMethod)} (مابقی پس از کسر کیف پول)`
          : getPaymentMethodTitle(effectivePaymentMethod);

      const wooPayload = buildWooOrderPayload({
        customerName,
        customerPhone,
        address: body.address!,
        deliverySlot: body.deliverySlot!,
        shippingMethod,
        paymentMethod: effectivePaymentMethod,
        customerNote: body.customerNote,
        ...(body.isOtherRecipient && body.recipientName && body.recipientPhone
          ? {
              isOtherRecipient: true,
              recipientName: String(body.recipientName).trim(),
              recipientPhone: normalizeIranPhone(String(body.recipientPhone)),
            }
          : {}),
        couponCode: couponObj?.code,
        substitutionPolicy: safeSubPolicy,
        items: body.items!,
        shippingFee: summary.shippingFee,
        discountAmount: summary.discountAmount,
      });

      let wpOrderId: number | undefined;
      let wpSynced = false;
      let syncError: string | undefined = session?.wpToken
        ? undefined
        : 'برای ثبت نهایی سفارش، لطفاً با شماره موبایل وارد حساب زبیلو شوید.';

      if (wpConfig.siteUrl && wpConfig.consumerKey && wpConfig.consumerSecret && session) {
        const wooRes = await fetchFromWoo<WooOrderRaw>('/orders', wpConfig, {
          method: 'POST',
          body: JSON.stringify(wooPayload),
        });
        if (wooRes.ok && wooRes.data?.id) {
          wpOrderId = wooRes.data.id;
          wpSynced = true;
          syncError = undefined;
        } else if (!wooRes.ok) {
          syncError = wooRes.message;
        }
      }

      const nextNumber = wpOrderId
        ? String(wpOrderId)
        : String(548763 + localOrders.length);

      let updatedLocalWalletBalance: number | undefined;
      if (walletSplit.walletUsed > 0) {
        const debitRes = adjustLocalWallet(
          customerPhone,
          'debit',
          walletSplit.walletUsed,
          walletSplit.coveredByWalletFull
            ? `پرداخت کامل سفارش #${nextNumber}`
            : `کسر بخشی از مبلغ سفارش #${nextNumber}`,
          'order',
          wpOrderId
        );
        if (!debitRes.ok) {
          res.status(409).json({
            ok: false,
            message: 'موجودی کیف پول شما برای پرداخت این سفارش کافی نیست.',
          });
          return;
        }
        updatedLocalWalletBalance = debitRes.balance;
        if (session) {
          writeSessionCookie(req, res, {
            ...session,
            walletBalance: updatedLocalWalletBalance,
          });
        }
      }

      maybeRewardLocalReferralOnFirstOrder(customerPhone, nextNumber);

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

      const hasValidCoords = isValidCoordinatePair(body.address!.lat, body.address!.lng);
      const deliveryWindowLabel = targetDeliveryJalaliLabel
        ? `${body.deliverySlot!.dayLabel} · ${targetDeliveryJalaliLabel} (${body.deliverySlot!.timeLabel})`
        : `${body.deliverySlot!.dayLabel}، ${body.deliverySlot!.timeLabel}`;
      const createdOrder: AppOrder = {
        id: `ord-${nextNumber}-${Date.now()}`,
        orderNumber: nextNumber,
        wpOrderId,
        wpSynced,
        syncError,
        createdAtLabel: nowFa,
        createdAtIso: new Date().toISOString(),
        status: effectivePaymentMethod === 'online' ? 'pending' : 'processing',
        deliveryWindowLabel,
        deliverySlotId: configuredSlot?.id || body.deliverySlot!.id,
        deliveryDate: targetDeliveryDate,
        deliveryDateJalali: targetDeliveryJalali,
        deliveryDateLabel: targetDeliveryJalaliLabel,
        shippingMethod,
        paymentMethod: effectivePaymentMethod,
        paymentMethodTitle: effectivePaymentTitle,
        addressLabel: body.address!.label,
        addressLine: body.address!.addressLine,
        ...(hasValidCoords
          ? {
              deliveryLat: body.address!.lat,
              deliveryLng: body.address!.lng,
              deliveryMapUrl: buildCourierMapUrl(body.address!.lat!, body.address!.lng!),
            }
          : {}),
        customerName,
        customerPhone,
        customerNote: body.customerNote,
        couponCode: couponObj?.code,
        substitutionPolicy: safeSubPolicy,
        subtotal: summary.subtotal,
        shippingFee: summary.shippingFee,
        discountAmount: summary.discountAmount,
        ...(summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0
          ? { bundleDiscountAmount: summary.bundleDiscountAmount }
          : {}),
        ...(cashbackEval.eligible && cashbackEval.amount > 0
          ? { cashbackEarned: cashbackEval.amount }
          : {}),
        ...(walletSplit.walletUsed > 0 ? { walletUsed: walletSplit.walletUsed } : {}),
        totalAmount: walletSplit.remainingPayable,
        items: body.items!.map((item) => ({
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
        ...(typeof updatedLocalWalletBalance === 'number'
          ? { walletBalance: updatedLocalWalletBalance }
          : {}),
      });
    });
  });

  app.post('/api/store/orders/:id/sync', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }

    const session = readVerifiedSession(req);
    const order = localOrders.find((o) => o.id === req.params.id);
    if (!order || (session?.phone && order.customerPhone !== session.phone)) {
      res.status(404).json({ ok: false, message: 'سفارش یافت نشد.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session?.wpToken) {
      try {
        const bridgeRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/orders`, {
          method: 'POST',
          headers: buildWpAuthHeaders(session.wpToken, {
            'Content-Type': 'application/json',
          }),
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
            items: order.items.map((it) => ({
              productId: it.wpProductId || it.productId,
              quantity: it.quantity,
            })),
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (bridgeRes.ok) {
          const data = (await bridgeRes.json()) as {
            ok?: boolean;
            order?: WooOrderRaw;
          };
          if (data.ok && data.order) {
            const mapped = mapWooOrderToAppOrder(data.order);
            const idx = localOrders.findIndex((o) => o.id === order.id);
            if (idx !== -1) {
              localOrders[idx] = mapped;
              writeJsonSafe(ORDERS_FILE, localOrders);
            }
            res.json({ ok: true, order: mapped });
            return;
          }
        }
      } catch {
        // Fall through
      }
    }

    res.status(401).json({
      ok: false,
      message: 'برای همگام‌سازی سفارش با فروشگاه، لطفاً مجدداً با کد پیامکی وارد شوید.',
    });
  });

  app.get('/api/store/payment/aqayepardakht/status', async (req, res) => {
    const session = readVerifiedSession(req);
    const orderId = Number(req.query.orderId || 0);
    if (!orderId || orderId <= 0) {
      res.status(400).json({ ok: false, message: 'شناسه سفارش نامعتبر است.' });
      return;
    }
    if (!session?.wpToken) {
      res.status(401).json({ ok: false, message: 'احراز هویت الزامی است.' });
      return;
    }
    try {
      const bridgeRes = await fetch(
        `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/payment/aqayepardakht/status?orderId=${encodeURIComponent(String(orderId))}`,
        {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(10000),
        }
      );
      const data = (await bridgeRes.json().catch(() => ({}))) as {
        ok?: boolean;
        paid?: boolean;
        cancelled?: boolean;
        order?: WooOrderRaw;
        walletBalance?: number;
        message?: string;
      };
      if (bridgeRes.ok && data.ok && data.order) {
        const mapped = mapWooOrderToAppOrder(data.order);
        const idx = localOrders.findIndex((o) => o.wpOrderId === mapped.wpOrderId);
        if (idx !== -1) {
          localOrders[idx] = mapped;
        } else {
          localOrders = [mapped, ...localOrders];
        }
        writeJsonSafe(ORDERS_FILE, localOrders);
        if (typeof data.walletBalance === 'number') {
          writeSessionCookie(req, res, { ...session, walletBalance: data.walletBalance });
        }
        res.json({
          ok: true,
          paid: Boolean(data.paid),
          cancelled: Boolean(data.cancelled),
          order: mapped,
          walletBalance: data.walletBalance,
        });
        return;
      }
      res.status(bridgeRes.status || 400).json({
        ok: false,
        message: data.message || 'امکان استعلام وضعیت پرداخت وجود نداشت.',
      });
    } catch {
      res.status(502).json({ ok: false, message: 'خطا در ارتباط با فروشگاه برای استعلام پرداخت.' });
    }
  });

  app.post('/api/store/payment/aqayepardakht/retry', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session?.wpToken) {
      res.status(401).json({ ok: false, message: 'احراز هویت الزامی است.' });
      return;
    }
    const body = (req.body || {}) as {
      orderId?: number;
      paymentReturnUrl?: string;
      paymentGateway?: string;
    };
    const safeGateway =
      body.paymentGateway === 'zarinpal' ||
      body.paymentGateway === 'aqayepardakht' ||
      body.paymentGateway === 'behpardakht'
        ? body.paymentGateway
        : undefined;
    try {
      const bridgeRes = await fetch(
        `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/payment/aqayepardakht/retry`,
        {
          method: 'POST',
          headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            orderId: body.orderId,
            paymentReturnUrl: body.paymentReturnUrl || '',
            ...(safeGateway ? { paymentGateway: safeGateway } : {}),
          }),
          signal: AbortSignal.timeout(10000),
        }
      );
      const data = (await bridgeRes.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: WooOrderRaw;
        payment?: Record<string, unknown>;
        message?: string;
      };
      if (bridgeRes.ok && data.ok && data.order && data.payment) {
        const mapped = mapWooOrderToAppOrder(data.order);
        const idx = localOrders.findIndex((o) => o.wpOrderId === mapped.wpOrderId);
        if (idx !== -1) {
          localOrders[idx] = mapped;
          writeJsonSafe(ORDERS_FILE, localOrders);
        }
        res.json({ ok: true, order: mapped, payment: data.payment });
        return;
      }
      res.status(bridgeRes.status || 400).json({
        ok: false,
        message: data.message || 'خطا در ایجاد تراکنش جدید.',
      });
    } catch {
      res.status(502).json({ ok: false, message: 'خطا در ارتباط با سرور پرداخت.' });
    }
  });

  app.post('/api/store/orders/:id/cancel-pending', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    const body = (req.body || {}) as { wpOrderId?: number };
    const matchedLocal = localOrders.find(
      (o) => o.id === req.params.id || (body.wpOrderId && o.wpOrderId === body.wpOrderId)
    );
    const wpId = Number(body.wpOrderId || matchedLocal?.wpOrderId || req.params.id || 0);

    if (session?.wpToken && wpId > 0) {
      try {
        const bridgeRes = await fetch(
          `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/orders/${encodeURIComponent(String(wpId))}/cancel-pending`,
          {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
            signal: AbortSignal.timeout(10000),
          }
        );
        const data = (await bridgeRes.json().catch(() => ({}))) as {
          ok?: boolean;
          order?: WooOrderRaw;
          walletBalance?: number;
          message?: string;
        };
        if (bridgeRes.ok && data.ok && data.order) {
          const mapped = mapWooOrderToAppOrder(data.order);
          const idx = localOrders.findIndex(
            (o) => o.wpOrderId === mapped.wpOrderId || o.id === req.params.id
          );
          if (idx !== -1) {
            localOrders[idx] = mapped;
            writeJsonSafe(ORDERS_FILE, localOrders);
          }
          if (typeof data.walletBalance === 'number') {
            writeSessionCookie(req, res, { ...session, walletBalance: data.walletBalance });
          }
          res.json({ ok: true, order: mapped, walletBalance: data.walletBalance });
          return;
        }
        res.status(bridgeRes.status || 400).json({
          ok: false,
          message: data.message || 'امکان لغو سفارش وجود نداشت.',
        });
        return;
      } catch {
        res.status(502).json({ ok: false, message: 'خطا در لغو سفارش.' });
        return;
      }
    }

    if (matchedLocal && matchedLocal.status === 'pending' && (!session?.phone || matchedLocal.customerPhone === session.phone)) {
      const updated: AppOrder = { ...matchedLocal, status: 'cancelled' };
      localOrders = localOrders.map((o) => (o.id === matchedLocal.id ? updated : o));
      writeJsonSafe(ORDERS_FILE, localOrders);
      res.json({ ok: true, order: updated });
      return;
    }

    res.status(404).json({ ok: false, message: 'سفارش در انتظار پرداخت یافت نشد.' });
  });

  app.get('/api/store/orders/:id/tracking', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, active: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const orderIdParam = String(req.params.id || '').trim();
    if (!/^\d+$/.test(orderIdParam) || !session.wpToken) {
      res.status(404).json({ ok: false, active: false, message: 'اطلاعات رهگیری زنده برای این سفارش در دسترس نیست.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/orders/${encodeURIComponent(orderIdParam)}/tracking`,
        {
          method: 'GET',
          headers: buildWpAuthHeaders(session.wpToken, { Accept: 'application/json' }),
          signal: AbortSignal.timeout(7000),
        }
      );
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.status(remote.status).json(data);
    } catch {
      res.status(502).json({ ok: false, active: false, message: 'خطا در دریافت موقعیت لحظه‌ای پیک.' });
    }
  });

  app.post('/api/store/orders/:id/add-items', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const orderIdParam = String(req.params.id || '').trim();
    const rawItems = (req.body as { items?: CartItem[] })?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({ ok: false, message: 'کالایی برای افزودن ارسال نشده است.' });
      return;
    }
    const validItems = rawItems.filter(
      (it) => it && it.product && it.product.inStock && Number(it.product.price) > 0 && Number(it.quantity) > 0
    );
    if (validItems.length === 0) {
      res.status(422).json({ ok: false, message: 'کالاهای انتخابی ناموجود یا نامعتبر هستند.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken && /^\d+$/.test(orderIdParam)) {
      try {
        const remote = await fetch(
          `${siteUrl}/wp-json/zabilo/v1/orders/${encodeURIComponent(orderIdParam)}/add-items`,
          {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              items: validItems.map((it) => ({
                productId: it.product.wpProductId || it.product.id,
                quantity: Math.max(1, Math.min(50, Math.round(it.quantity))),
              })),
            }),
            signal: AbortSignal.timeout(9000),
          }
        );
        if (remote.status !== 404) {
          const data = (await remote.json().catch(() => ({}))) as {
            ok?: boolean;
            order?: WooOrderRaw;
            message?: string;
          };
          if (!remote.ok || !data.ok || !data.order) {
            res.status(remote.status >= 400 ? remote.status : 400).json({
              ok: false,
              message: data.message || 'امکان افزودن کالا به این سفارش وجود نداشت.',
            });
            return;
          }
          const mapped = mapWooOrderToAppOrder(data.order);
          localOrders = localOrders.map((o) =>
            o.wpOrderId === mapped.wpOrderId || o.id === orderIdParam ? mapped : o
          );
          writeJsonSafe(ORDERS_FILE, localOrders);
          res.json({ ok: true, order: mapped, message: data.message });
          return;
        }
      } catch {
        // Fallback to local order update below
      }
    }

    const normPhone = normalizeIranPhone(session.phone);
    const matched = localOrders.find(
      (o) =>
        (o.id === orderIdParam || String(o.wpOrderId || '') === orderIdParam || o.orderNumber === orderIdParam) &&
        normalizeIranPhone(o.customerPhone) === normPhone
    );
    if (!matched) {
      res.status(404).json({ ok: false, message: 'سفارش فعال مورد نظر یافت نشد.' });
      return;
    }
    if (!canAddItemsToOrder(matched)) {
      res.status(409).json({
        ok: false,
        message: 'این سفارش وارد مرحله ارسال شده و دیگر امکان افزودن کالا ندارد.',
      });
      return;
    }

    const mergedItems = [...matched.items];
    for (const entry of validItems) {
      const qty = Math.max(1, Math.min(50, Math.round(entry.quantity)));
      const idx = mergedItems.findIndex(
        (m) => m.productId === entry.product.id || (entry.product.wpProductId && m.wpProductId === entry.product.wpProductId)
      );
      if (idx >= 0) {
        mergedItems[idx] = { ...mergedItems[idx], quantity: mergedItems[idx].quantity + qty };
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
    const nextTotal = Math.max(
      0,
      nextSubtotal + matched.shippingFee - matched.discountAmount - (matched.walletUsed || 0)
    );
    const updatedOrder: AppOrder = {
      ...matched,
      items: mergedItems,
      subtotal: nextSubtotal,
      totalAmount: nextTotal,
    };
    localOrders = localOrders.map((o) => (o.id === matched.id ? updatedOrder : o));
    writeJsonSafe(ORDERS_FILE, localOrders);
    res.json({
      ok: true,
      order: updatedOrder,
      message: `اقلام انتخاب‌شده به سفارش #${toPersianDigits(updatedOrder.orderNumber)} اضافه شدند.`,
    });
  });

  app.post('/api/store/coupons/validate', async (req, res) => {
    const code = String((req.body as { code?: string })?.code || '')
      .trim()
      .toUpperCase();
    if (!code) {
      res.status(400).json({ ok: false, message: 'لطفاً کد تخفیف را وارد کنید.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const bridgeRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(7000),
      });
      if (bridgeRes.status !== 404) {
        const data = (await bridgeRes.json()) as {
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
        if (bridgeRes.ok && data.ok && data.coupon) {
          const c = data.coupon;
          res.json({
            ok: true,
            coupon: {
              code: c.code.toUpperCase(),
              type: c.free_shipping
                ? 'free_shipping'
                : c.discount_type === 'percent'
                  ? 'percent'
                  : 'fixed',
              amount: Number(c.amount || 0),
              description: c.description || `کد تخفیف ${c.code}`,
            },
          });
          return;
        }
        res.status(bridgeRes.status).json({
          ok: false,
          message: data.message || 'کد تخفیف معتبر نیست.',
        });
        return;
      }
    } catch {
      // Fallback to server WC keys if configured
    }

    if (wpConfig.siteUrl && wpConfig.consumerKey && wpConfig.consumerSecret) {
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
          description: c.description || `کد تخفیف ${c.code} زبیلو`,
        };
        res.json({ ok: true, coupon: mapped });
        return;
      }
    }

    res.status(404).json({
      ok: false,
      message: 'کد تخفیف وارد شده معتبر نیست یا یافت نشد.',
    });
  });

  app.post('/api/store/product-request', async (req, res) => {
    const body = req.body as { query?: string; phone?: string };
    const query = (body.query || '').trim();
    if (query.length < 2) {
      res.status(400).json({ ok: false, message: 'نام محصول درخواستی باید حداقل ۲ حرف باشد.' });
      return;
    }

    const session = readVerifiedSession(req);
    const resolvedPhone = normalizeIranPhone(session?.phone || body.phone || '');
    const customerName = session?.name || '';
    let wpMessage = '';

    try {
      const headers = session?.wpToken
        ? buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' })
        : { 'Content-Type': 'application/json', Accept: 'application/json' };

      const remote = await fetch(
        `${sanitizeSiteUrl(wpConfig.siteUrl)}/wp-json/zabilo/v1/product-request`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query,
            phone: resolvedPhone,
            customerName,
          }),
          signal: AbortSignal.timeout(7000),
        }
      );

      if (remote.status !== 404) {
        const data = (await remote.json()) as { ok?: boolean; message?: string };
        if (!remote.ok || !data.ok) {
          res.status(remote.status >= 400 ? remote.status : 400).json({
            ok: false,
            message: data.message || 'ثبت درخواست محصول در فروشگاه ناموفق بود.',
          });
          return;
        }
        wpMessage = data.message || '';
      }
    } catch {
      // Store locally even if WordPress site is temporarily unreachable in local preview
    }

    const entry: ProductRequestEntry = {
      id: `req-${Date.now()}`,
      query,
      phone: resolvedPhone || undefined,
      customerName: customerName || undefined,
      createdAt: new Date().toISOString(),
    };
    productRequests = [entry, ...productRequests];
    writeJsonSafe(REQUESTS_FILE, productRequests);

    res.status(201).json({
      ok: true,
      message:
        wpMessage ||
        `درخواست «${query}» ثبت شد و برای تیم تامین فروشگاه ارسال گردید.`,
    });
  });

  app.get('/api/store/faqs', async (_req, res) => {
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/faqs`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (remote.ok) {
        const data = (await remote.json()) as { ok?: boolean; faqs?: FaqItem[] };
        if (data.ok && Array.isArray(data.faqs)) {
          writeJsonSafe(FAQS_FILE, data.faqs);
          res.json({ ok: true, source: 'wordpress', faqs: data.faqs });
          return;
        }
      }
    } catch {
      // Fallback to cached/seed FAQs
    }
    res.json({
      ok: true,
      source: 'local',
      faqs: readJsonSafe<FaqItem[]>(FAQS_FILE, SEED_FAQS),
    });
  });

  app.get('/api/store/tickets', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, tickets: [], message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/tickets`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(7000),
        });
        if (remote.ok) {
          const data = (await remote.json()) as { ok?: boolean; tickets?: SupportTicket[] };
          if (data.ok && Array.isArray(data.tickets)) {
            res.json({ ok: true, source: 'wordpress', tickets: data.tickets });
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }
    const normPhone = normalizeIranPhone(session.phone);
    res.json({
      ok: true,
      source: 'local',
      tickets: localTickets.filter((t) => normalizeIranPhone(t.phone) === normPhone),
    });
  });

  app.post('/api/store/tickets', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const body = req.body as { subject?: string; message?: string };
    const subject = (body.subject || '').trim();
    const message = (body.message || '').trim();
    if (subject.length < 2) {
      res.status(400).json({ ok: false, message: 'موضوع تیکت باید حداقل ۲ حرف باشد.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ ok: false, message: 'متن پیام تیکت باید حداقل ۵ حرف باشد.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/tickets`, {
          method: 'POST',
          headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ subject, message }),
          signal: AbortSignal.timeout(8000),
        });
        if (remote.status !== 404) {
          const data = (await remote.json().catch(() => ({}))) as {
            ok?: boolean;
            ticket?: SupportTicket;
            message?: string;
          };
          if (!remote.ok || !data.ok || !data.ticket) {
            res.status(remote.status >= 400 ? remote.status : 400).json({
              ok: false,
              message: data.message || 'ثبت تیکت پشتیبانی ناموفق بود.',
            });
            return;
          }
          res.status(201).json({ ok: true, ticket: data.ticket, message: data.message });
          return;
        }
      } catch {
        // Store locally on transient failure
      }
    }

    const entry: SupportTicket = {
      id: `tkt-${Date.now()}`,
      phone: normalizeIranPhone(session.phone),
      customerName: session.name || 'کاربر زبیلو',
      subject,
      message,
      status: 'open',
      adminReply: '',
      createdAt: new Date().toISOString(),
    };
    localTickets = [entry, ...localTickets];
    writeJsonSafe(TICKETS_FILE, localTickets);
    res.status(201).json({
      ok: true,
      ticket: entry,
      message: 'تیکت شما با موفقیت ثبت شد و به زودی توسط پشتیبانی پاسخ داده می‌شود.',
    });
  });

  app.get('/api/store/products/:id/reviews', async (req, res) => {
    const productId = Math.max(0, Math.round(Number(req.params.id || 0)));
    if (!Number.isFinite(productId) || productId <= 0) {
      res.status(400).json({ ok: false, reviews: [], message: 'شناسه محصول معتبر نیست.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const localList = Array.isArray(localReviewsByProduct[String(productId)])
      ? localReviewsByProduct[String(productId)]
      : [];

    let remoteReviews: ProductReview[] = [];
    let remoteSummary: ProductReviewSummary | undefined;

    try {
      const bridgeRes = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/products/${productId}/reviews`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (bridgeRes.ok) {
        const data = (await bridgeRes.json()) as {
          ok?: boolean;
          reviews?: ProductReview[];
          summary?: ProductReviewSummary;
        };
        if (data.ok && Array.isArray(data.reviews)) {
          remoteReviews = data.reviews;
          remoteSummary = data.summary;
        }
      } else if (bridgeRes.status === 404) {
        const storeRes = await fetch(
          `${siteUrl}/wp-json/wc/store/v1/products/reviews?product_id=${productId}&per_page=50`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(7000),
          }
        );
        if (storeRes.ok) {
          const rawList = (await storeRes.json()) as WooStoreReviewRaw[];
          if (Array.isArray(rawList)) {
            remoteReviews = rawList.map((raw) =>
              mapWooStoreReviewToProductReview(raw, productId)
            );
          }
        }
      }
    } catch {
      // Fall back to locally persisted reviews below
    }

    const merged = mergeProductReviews(remoteReviews, localList);
    const summary =
      remoteSummary && localList.length === 0
        ? remoteSummary
        : computeProductReviewSummary(merged);

    res.json({
      ok: true,
      reviews: merged,
      summary,
    });
  });

  app.post('/api/store/products/:id/reviews', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({
        ok: false,
        message: 'برای ثبت نظر و امتیاز، لطفاً ابتدا وارد حساب کاربری خود شوید.',
      });
      return;
    }

    const productId = Math.max(0, Math.round(Number(req.params.id || 0)));
    if (!Number.isFinite(productId) || productId <= 0) {
      res.status(400).json({ ok: false, message: 'شناسه محصول معتبر نیست.' });
      return;
    }

    const body = req.body as { rating?: number; comment?: string };
    const check = validateProductReviewInput({
      rating: Number(body?.rating ?? 0),
      comment: String(body?.comment ?? ''),
    });
    if (!check.ok) {
      res.status(400).json({ ok: false, message: check.message });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(
          `${siteUrl}/wp-json/zabilo/v1/products/${productId}/reviews`,
          {
            method: 'POST',
            headers: buildWpAuthHeaders(session.wpToken, {
              'Content-Type': 'application/json',
            }),
            body: JSON.stringify({ rating: check.rating, comment: check.comment }),
            signal: AbortSignal.timeout(8000),
          }
        );
        if (remote.status !== 404) {
          const data = (await remote.json().catch(() => ({}))) as {
            ok?: boolean;
            review?: ProductReview;
            summary?: ProductReviewSummary;
            message?: string;
          };
          if (!remote.ok || !data.ok || !data.review) {
            res.status(remote.status >= 400 ? remote.status : 400).json({
              ok: false,
              message: data.message || 'ثبت دیدگاه در فروشگاه ناموفق بود.',
            });
            return;
          }
          res.status(201).json({
            ok: true,
            review: data.review,
            summary: data.summary,
            message: data.message || 'نظر و امتیاز شما با موفقیت ثبت شد.',
          });
          return;
        }
      } catch {
        // Fallback to local review persistence if WP plugin route is unavailable
      }
    }

    const createdAtIso = new Date().toISOString();
    const entry: ProductReview = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId,
      reviewerName: session.name?.trim() || 'کاربر زبیلو',
      rating: check.rating,
      comment: check.comment,
      verified: false,
      createdAtIso,
      createdAtLabel: formatPersianDateLabel(createdAtIso),
    };
    const key = String(productId);
    const prevList = Array.isArray(localReviewsByProduct[key]) ? localReviewsByProduct[key] : [];
    const nextList = mergeProductReviews(prevList, [entry]);
    localReviewsByProduct = {
      ...localReviewsByProduct,
      [key]: nextList.slice(0, 100),
    };
    writeJsonSafe(REVIEWS_FILE, localReviewsByProduct);

    res.status(201).json({
      ok: true,
      review: entry,
      summary: computeProductReviewSummary(nextList),
      message: 'نظر و امتیاز شما با موفقیت ثبت شد.',
    });
  });

  app.get('/api/store/wallet', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/wallet`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(7000),
        });
        if (remote.ok) {
          const data = (await remote.json()) as Partial<WalletSummary> & { ok?: boolean };
          if (data.ok) {
            res.json({
              ok: true,
              balance: Number(data.balance || 0),
              transactions: Array.isArray(data.transactions) ? data.transactions : [],
              referralConfig: data.referralConfig || SEED_REFERRAL_CONFIG,
              referrals: Array.isArray(data.referrals) ? data.referrals : [],
            });
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }

    const localWallet = getLocalWalletForPhone(session.phone);
    res.json({
      ok: true,
      balance: localWallet.balance,
      transactions: localWallet.transactions,
      referralConfig: SEED_REFERRAL_CONFIG,
      referrals: getLocalReferralsForPhone(session.phone),
    });
  });

  // Loyalty Club authenticated proxy routes (strictly independent of wallet balance)
  app.get('/api/store/loyalty', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const filterType = typeof req.query.type === 'string' ? encodeURIComponent(req.query.type.trim()) : '';
    const limit = typeof req.query.limit === 'string' ? Math.max(1, Math.min(200, Math.floor(Number(req.query.limit) || 100))) : 100;
    const offset = typeof req.query.offset === 'string' ? Math.max(0, Math.floor(Number(req.query.offset) || 0)) : 0;

    if (session.wpToken) {
      try {
        const qs = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
          ...(filterType ? { type: decodeURIComponent(filterType) } : {}),
        }).toString();
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty?${qs}`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(7000),
        });
        const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
        if (remote.ok && data.ok) {
          res.json(data);
          return;
        }
        if (remote.status >= 400 && remote.status < 500 && remote.status !== 404) {
          res.status(remote.status).json(data);
          return;
        }
      } catch {
        // Fallback below when offline or plugin endpoint unavailable
      }
    }

    res.json({
      ok: true,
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
      walletBalanceSeparate: getLocalWalletForPhone(session.phone).balance,
      transactions: [],
      config: {
        enabled: false,
        canEarn: false,
        canRedeem: false,
        clubTitle: 'باشگاه مشتریان زبیلو',
        clubDescription: 'با هر خرید تکمیل‌شده امتیاز بگیرید و در سفارش‌های بعدی به تخفیف تبدیل کنید.',
        earnAmountStepToman: 100000,
        earnPointsPerStep: 10,
        minOrderAmountToman: 0,
        maxPointsPerOrder: 0,
        includedCategoryIds: [],
        excludedCategoryIds: [],
        includedProductIds: [],
        excludedProductIds: [],
        pointsExpiryDays: 180,
        redeemPointsStep: 100,
        redeemTomanPerStep: 10000,
        minRedeemPoints: 100,
        maxRedeemPointsPerOrder: 0,
        maxRedeemPercentOfOrder: 30,
        maxRedeemTomanPerOrder: 0,
        tiersEnabled: false,
        tierEvaluationMetric: 'qualifying_spent',
        tierValidityDays: 365,
        campaignsEnabled: false,
        campaignStackingMode: 'best_only',
        missionsEnabled: false,
        rewardsEnabled: false,
      },
    });
  });

  app.post('/api/store/loyalty/preview-redemption', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const body = (req.body || {}) as { points?: unknown; subtotal?: unknown };
    const points = Math.max(0, Math.floor(Number(body.points) || 0));
    const subtotal = Math.max(0, Math.round(Number(body.subtotal) || 0));
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);

    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/preview-redemption`, {
          method: 'POST',
          headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ points, subtotal }),
          signal: AbortSignal.timeout(7000),
        });
        const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
        if (remote.ok) {
          res.json(data);
          return;
        }
        res.status(remote.status).json(data);
        return;
      } catch {
        res.status(503).json({
          ok: false,
          points: 0,
          discountToman: 0,
          minPoints: 0,
          maxPointsAllowed: 0,
          maxDiscountToman: 0,
          message: 'عدم دسترسی موقت به سرور باشگاه مشتریان.',
        });
        return;
      }
    }

    res.status(503).json({
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints: 0,
      maxPointsAllowed: 0,
      maxDiscountToman: 0,
      message: 'باشگاه مشتریان در حال حاضر روی سرور فعال نیست.',
    });
  });

  // Helper for Phase 2 Loyalty GET proxy routes
  const proxyLoyaltyGet = (
    expressPath: string,
    wpPath: string,
    offlineFallback: Record<string, unknown>
  ) => {
    app.get(expressPath, async (req, res) => {
      const session = readVerifiedSession(req);
      if (!session) {
        res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
        return;
      }
      if (!session.wpToken) {
        res.json(offlineFallback);
        return;
      }
      const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
      const resolvedWpPath = wpPath.replace(':id', String(Math.max(0, Math.floor(Number(req.params.id) || 0))));
      try {
        const remote = await fetch(`${siteUrl}${resolvedWpPath}`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(7000),
        });
        const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
        if (remote.ok) {
          res.json(data);
          return;
        }
        if (remote.status === 404 && !expressPath.includes(':id')) {
          res.json(offlineFallback);
          return;
        }
        res.status(remote.status).json(data);
      } catch {
        res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به سرور باشگاه مشتریان.' });
      }
    });
  };

  proxyLoyaltyGet('/api/store/loyalty/tiers', '/wp-json/zabilo/v1/loyalty/tiers', {
    ok: true,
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

  proxyLoyaltyGet('/api/store/loyalty/missions', '/wp-json/zabilo/v1/loyalty/missions', {
    ok: true,
    enabled: false,
    missions: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/rewards', '/wp-json/zabilo/v1/loyalty/rewards', {
    ok: true,
    enabled: false,
    pointsBalance: 0,
    userTierRank: 1,
    rewards: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/rewards/:id', '/wp-json/zabilo/v1/loyalty/rewards/:id', {
    ok: false,
    message: 'جایزه موردنظر یافت نشد.',
  });

  proxyLoyaltyGet('/api/store/loyalty/my-rewards', '/wp-json/zabilo/v1/loyalty/my-rewards', {
    ok: true,
    redemptions: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/campaigns', '/wp-json/zabilo/v1/loyalty/campaigns', {
    ok: true,
    enabled: false,
    stackingMode: 'best_only',
    campaigns: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/benefits', '/wp-json/zabilo/v1/loyalty/benefits', {
    ok: true,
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
  });

  app.post('/api/store/loyalty/rewards/:id/redeem', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.status(503).json({ ok: false, message: 'فروشگاه جوایز در حال حاضر روی سرور فعال نیست.' });
      return;
    }
    const rewardId = Math.max(0, Math.floor(Number(req.params.id) || 0));
    if (rewardId <= 0) {
      res.status(400).json({ ok: false, message: 'شناسه جایزه نامعتبر است.' });
      return;
    }
    const body = (req.body || {}) as { idempotencyKey?: unknown };
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim().slice(0, 96)
        : '';
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);

    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/rewards/${rewardId}/redeem`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(idempotencyKey ? { idempotencyKey } : {}),
        signal: AbortSignal.timeout(9000),
      });
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.status(remote.ok ? 200 : remote.status).json(data);
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به سرور جوایز باشگاه مشتریان.' });
    }
  });

  // Phase 3 — Loyalty Club Gamification & Lucky Wheel proxy routes
  proxyLoyaltyGet('/api/store/loyalty/phase3/hub', '/wp-json/zabilo/v1/loyalty/phase3/hub', {
    ok: true,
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
  });

  app.post('/api/store/loyalty/phase3/wheel/:id/spin', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.status(503).json({ ok: false, message: 'گردونه شانس در حال حاضر روی سرور فعال نیست.' });
      return;
    }
    const wid = Math.max(0, Math.floor(Number(req.params.id) || 0));
    const body = (req.body || {}) as { idempotencyKey?: string; usePoints?: boolean };
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/wheel/${wid}/spin`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey.slice(0, 96) : '',
          usePoints: Boolean(body.usePoints),
        }),
        signal: AbortSignal.timeout(9000),
      });
      res.status(remote.ok ? 200 : remote.status).json(await remote.json().catch(() => ({ ok: false })));
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به سرور گردونه شانس.' });
    }
  });

  app.post('/api/store/loyalty/phase3/birthday', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.status(503).json({ ok: false, message: 'سرویس پاداش تولد در دسترس نیست.' });
      return;
    }
    const body = (req.body || {}) as { year?: number; month?: number; day?: number; calendarType?: string };
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/birthday`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          year: Number(body.year) || 0,
          month: Number(body.month) || 0,
          day: Number(body.day) || 0,
          calendarType: body.calendarType === 'gregorian' ? 'gregorian' : 'jalali',
        }),
        signal: AbortSignal.timeout(7000),
      });
      res.status(remote.ok ? 200 : remote.status).json(await remote.json().catch(() => ({ ok: false })));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت تاریخ تولد.' });
    }
  });

  app.post('/api/store/loyalty/phase3/occasions/:id/claim', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session || !session.wpToken) {
      res.status(session ? 503 : 401).json({ ok: false, message: session ? 'سرویس در دسترس نیست.' : 'لطفاً ابتدا وارد حساب شوید.' });
      return;
    }
    const oid = Math.max(0, Math.floor(Number(req.params.id) || 0));
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/occasions/${oid}/claim`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(7000),
      });
      res.status(remote.ok ? 200 : remote.status).json(await remote.json().catch(() => ({ ok: false })));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت جایزه مناسبتی.' });
    }
  });

  app.post('/api/store/loyalty/phase3/challenges/:id/claim', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session || !session.wpToken) {
      res.status(session ? 503 : 401).json({ ok: false, message: session ? 'سرویس در دسترس نیست.' : 'لطفاً ابتدا وارد حساب شوید.' });
      return;
    }
    const cid = Math.max(0, Math.floor(Number(req.params.id) || 0));
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/challenges/${cid}/claim`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(7000),
      });
      res.status(remote.ok ? 200 : remote.status).json(await remote.json().catch(() => ({ ok: false })));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت پاداش چالش گروهی.' });
    }
  });

  proxyLoyaltyGet('/api/store/loyalty/phase3/achievements', '/wp-json/zabilo/v1/loyalty/phase3/achievements', {
    ok: true,
    enabled: false,
    items: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/phase3/badges', '/wp-json/zabilo/v1/loyalty/phase3/badges', {
    ok: true,
    enabled: false,
    items: [],
  });

  proxyLoyaltyGet('/api/store/loyalty/phase3/calendar', '/wp-json/zabilo/v1/loyalty/phase3/calendar', {
    ok: true,
    enabled: false,
    events: [],
  });

  app.get('/api/store/loyalty/phase3/history', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session || !session.wpToken) {
      res.status(session ? 200 : 401).json({ ok: !session ? false : true, category: 'all', items: [] });
      return;
    }
    const cat = String(req.query.category || 'all').replace(/[^a-z_]/gi, '').slice(0, 32) || 'all';
    const limit = Math.max(1, Math.min(100, Math.floor(Number(req.query.limit) || 50)));
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/history?category=${encodeURIComponent(cat)}&limit=${limit}`,
        { headers: buildWpAuthHeaders(session.wpToken), signal: AbortSignal.timeout(7000) }
      );
      if (remote.ok) {
        res.json(await remote.json());
        return;
      }
      res.status(remote.status).json({ ok: false, category: cat, items: [] });
    } catch {
      res.json({ ok: false, category: cat, items: [] });
    }
  });

  app.get('/api/store/loyalty/phase3/rules', async (req, res) => {
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const headers = session?.wpToken ? buildWpAuthHeaders(session.wpToken) : {};
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/loyalty/phase3/rules`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (remote.ok) {
        res.json(await remote.json());
        return;
      }
      res.json({ ok: false, rules: [] });
    } catch {
      res.json({ ok: false, rules: [] });
    }
  });

  // Phase 3 — Smart CRM & Marketing Automation proxy routes
  app.get('/api/store/crm/recommendations', async (req, res) => {
    const session = readVerifiedSession(req);
    const placement = String(req.query.placement || 'home').replace(/[^a-z_]/gi, '') || 'home';
    const productId = Math.max(0, Math.floor(Number(req.query.product_id) || 0));
    const limit = Math.max(1, Math.min(16, Math.floor(Number(req.query.limit) || 8)));
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const qs = new URLSearchParams({
      placement,
      limit: String(limit),
      ...(productId > 0 ? { product_id: String(productId) } : {}),
    });
    try {
      const headers = session?.wpToken ? buildWpAuthHeaders(session.wpToken) : {};
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/recommendations?${qs.toString()}`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (remote.ok) {
        res.json(await remote.json());
        return;
      }
      res.json({ ok: true, enabled: false, placement, items: [] });
    } catch {
      res.json({ ok: true, enabled: false, placement, items: [] });
    }
  });

  app.get('/api/store/crm/notifications', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.json({ ok: true, enabled: false, marketingOptIn: true, items: [] });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const limit = Math.max(1, Math.min(80, Math.floor(Number(req.query.limit) || 40)));
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/notifications?limit=${limit}`, {
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(7000),
      });
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.status(remote.ok ? 200 : remote.status).json(
        remote.status === 404 ? { ok: true, enabled: false, marketingOptIn: true, items: [] } : data
      );
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به سرویس اعلان‌ها.' });
    }
  });

  app.post('/api/store/crm/notifications/:id/read', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const nid = Math.max(0, Math.floor(Number(req.params.id) || 0));
    if (nid <= 0 || !session.wpToken) {
      res.json({ ok: true, id: nid });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/notifications/${nid}/read`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(6000),
      });
      res.status(remote.ok ? 200 : remote.status).json(await remote.json().catch(() => ({ ok: remote.ok })));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت وضعیت مطالعه اعلان.' });
    }
  });

  app.get('/api/store/crm/notification-preferences', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.json({ ok: true, marketingOptIn: true, essentialLockedOn: true, essentialTypes: ['order', 'security'] });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/notification-preferences`, {
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(6000),
      });
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.status(remote.ok || remote.status === 404 ? 200 : remote.status).json(
        remote.status === 404
          ? { ok: true, marketingOptIn: true, essentialLockedOn: true, essentialTypes: ['order', 'security'] }
          : data
      );
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به تنظیمات اعلان.' });
    }
  });

  app.post('/api/store/crm/notification-preferences', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const body = (req.body || {}) as { marketingOptIn?: boolean };
    const marketingOptIn = Boolean(body.marketingOptIn);
    if (!session.wpToken) {
      res.json({ ok: true, marketingOptIn, essentialLockedOn: true });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/notification-preferences`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ marketingOptIn }),
        signal: AbortSignal.timeout(6000),
      });
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.status(remote.ok ? 200 : remote.status).json(data);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ذخیره تنظیمات اعلان.' });
    }
  });

  app.get('/api/store/profile/extended', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.status(503).json({ ok: false, message: 'سرویس پروفایل پیشرفته در دسترس نیست.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/customer/profile-extended`, {
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(7000),
      });
      const data = (await remote.json().catch(() => ({ ok: false }))) as Record<string, unknown>;
      res.status(remote.ok ? 200 : remote.status).json(data);
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به اطلاعات تکمیلی پروفایل.' });
    }
  });

  app.post('/api/store/profile/extended', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.status(503).json({ ok: false, message: 'سرویس پروفایل پیشرفته در دسترس نیست.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/customer/profile-extended`, {
        method: 'POST',
        headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await remote.json().catch(() => ({ ok: false }))) as Record<string, unknown>;
      res.status(remote.ok ? 200 : remote.status).json(data);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ذخیره اطلاعات تکمیلی پروفایل.' });
    }
  });

  app.get('/api/store/crm/my-offers', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (!session.wpToken) {
      res.json({ ok: true, enabled: false, offers: [] });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/crm/my-offers`, {
        headers: buildWpAuthHeaders(session.wpToken),
        signal: AbortSignal.timeout(6000),
      });
      const data = (await remote.json().catch(() => ({}))) as Record<string, unknown>;
      res.status(remote.ok || remote.status === 404 ? 200 : remote.status).json(
        remote.status === 404 ? { ok: true, enabled: false, offers: [] } : data
      );
    } catch {
      res.status(503).json({ ok: false, message: 'عدم دسترسی موقت به پیشنهادهای اختصاصی.' });
    }
  });

  app.get('/api/store/referrals', async (req, res) => {
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/referrals`, {
          headers: buildWpAuthHeaders(session.wpToken),
          signal: AbortSignal.timeout(7000),
        });
        if (remote.ok) {
          const data = (await remote.json()) as {
            ok?: boolean;
            referrals?: ReferralEntry[];
            referralConfig?: ReferralConfig;
            balance?: number;
          };
          if (data.ok) {
            res.json({
              ok: true,
              referrals: Array.isArray(data.referrals) ? data.referrals : [],
              referralConfig: data.referralConfig || SEED_REFERRAL_CONFIG,
              balance: Number(data.balance || 0),
            });
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }
    res.json({
      ok: true,
      referrals: getLocalReferralsForPhone(session.phone),
      referralConfig: SEED_REFERRAL_CONFIG,
      balance: getLocalWalletForPhone(session.phone).balance,
    });
  });

  app.post('/api/store/referrals', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ ok: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const session = readVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    const body = req.body as { friendPhone?: string };
    const check = validateReferralPhone(body.friendPhone || '', session.phone);
    if (!check.ok) {
      res.status(400).json({ ok: false, message: check.message });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    if (session.wpToken) {
      try {
        const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/referrals`, {
          method: 'POST',
          headers: buildWpAuthHeaders(session.wpToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ friendPhone: check.phone }),
          signal: AbortSignal.timeout(8000),
        });
        if (remote.status !== 404) {
          const data = (await remote.json().catch(() => ({}))) as {
            ok?: boolean;
            referral?: ReferralEntry;
            inviteMessage?: string;
            referralConfig?: ReferralConfig;
            message?: string;
          };
          if (!remote.ok || !data.ok) {
            res.status(remote.status >= 400 ? remote.status : 400).json({
              ok: false,
              message: data.message || 'ثبت شماره دوست برای دعوت ناموفق بود.',
            });
            return;
          }
          res.status(201).json(data);
          return;
        }
      } catch {
        // Fall through to local persistence
      }
    }

    const existing = localReferrals.find((r) => r.friendPhone === check.phone);
    if (existing) {
      res.status(400).json({
        ok: false,
        message: 'این شماره موبایل قبلاً در لیست دعوت‌ها ثبت شده است.',
      });
      return;
    }

    const newEntry: LocalReferralRecord = {
      id: `ref-${Date.now()}`,
      referrerPhone: normalizeIranPhone(session.phone),
      friendPhone: check.phone,
      status: 'invited',
      rewardAmount: 0,
      createdAt: new Date().toISOString(),
    };
    localReferrals = [newEntry, ...localReferrals];
    writeJsonSafe(REFERRALS_FILE, localReferrals);
    const { referrerPhone: _omit, ...publicEntry } = newEntry;
    res.status(201).json({
      ok: true,
      referral: publicEntry,
      referralConfig: SEED_REFERRAL_CONFIG,
      inviteMessage: buildInviteMessage(
        SEED_REFERRAL_CONFIG.inviteTemplate,
        SEED_REFERRAL_CONFIG.downloadUrl
      ),
    });
  });

  app.get('/api/store/remote-config', async (_req, res) => {
    const config = await fetchRemoteConfigFromWp();
    res.json(config);
  });

  app.get('/api/app/version', async (_req, res) => {
    const config = await fetchRemoteConfigFromWp();
    res.json({
      ok: true,
      currentVersion: APP_VERSION,
      appUpdate: config.appUpdate || normalizeAppUpdateConfig(undefined),
    });
  });

  app.post('/api/auth/otp/send', async (req, res) => {
    const phone = normalizeIranPhone(String((req.body as { phone?: string })?.phone || ''));
    if (!/^09\d{9}$/.test(phone)) {
      res.status(400).json({ ok: false, message: 'شماره موبایل معتبر نیست.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
        signal: AbortSignal.timeout(12000),
      });
      if (remote.status === 404) {
        res.status(404).json({
          ok: false,
          message:
            'سرویس ارسال پیامک زبیلو موقتاً در دسترس نیست. لطفاً چند لحظه دیگر تلاش کنید.',
        });
        return;
      }
      const data = (await remote.json()) as {
        ok?: boolean;
        message?: string;
      };
      if (remote.ok && data.ok) {
        res.json({
          ok: true,
          message: data.message || 'کد تایید پیامکی ارسال شد.',
        });
        return;
      }
      res.status(remote.status >= 400 ? remote.status : 400).json({
        ok: false,
        message: data.message || 'خطا در ارسال پیامک کد تایید. لطفاً دوباره تلاش کنید.',
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'ارتباط با زبیلو برای ارسال پیامک برقرار نشد. لطفاً اینترنت خود را بررسی کنید.',
      });
    }
  });

  app.post('/api/auth/otp/verify', async (req, res) => {
    const body = req.body as { phone?: string; code?: string; name?: string };
    const phone = normalizeIranPhone(String(body.phone || ''));
    const code = String(body.code || '').replace(/\D/g, '');
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!/^09\d{9}$/.test(phone) || code.length !== 6) {
      res.status(400).json({ ok: false, message: 'شماره موبایل یا کد ۶ رقمی معتبر نیست.' });
      return;
    }

    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code, name }),
        signal: AbortSignal.timeout(12000),
      });
      if (remote.status === 404) {
        res.status(404).json({
          ok: false,
          message:
            'سرویس تایید پیامکی زبیلو موقتاً در دسترس نیست. لطفاً چند لحظه دیگر تلاش کنید.',
        });
        return;
      }
      const data = (await remote.json()) as {
        ok?: boolean;
        isNewUser?: boolean;
        message?: string;
        token?: string;
        customer?: {
          name?: string;
          phone?: string;
          email?: string;
          avatar?: string;
          walletBalance?: number;
          addresses?: DeliveryAddress[];
        };
      };
      if (remote.ok && data.ok) {
        const resolvedPhone = data.customer?.phone || phone;
        const resolvedName = (data.customer?.name || name || 'کاربر زبیلو').trim();
        const isNewUser =
          typeof data.isNewUser === 'boolean'
            ? data.isNewUser
            : resolvedName === '' || resolvedName === 'کاربر زبیلو';
        markLocalReferralRegistered(resolvedPhone);
        if (Array.isArray(data.customer?.addresses) && resolvedPhone) {
          setLocalAddressesForPhone(resolvedPhone, data.customer.addresses);
        }
        const walletBalance =
          typeof data.customer?.walletBalance === 'number'
            ? data.customer.walletBalance
            : getLocalWalletForPhone(resolvedPhone).balance;
        writeSessionCookie(req, res, {
          phone: resolvedPhone,
          name: resolvedName,
          email: data.customer?.email || '',
          avatar: data.customer?.avatar || '',
          walletBalance,
          wpToken: data.token,
          exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
        });
        res.json({
          ok: true,
          isNewUser,
          customer: {
            ...data.customer,
            walletBalance,
            addresses: Array.isArray(data.customer?.addresses)
              ? data.customer.addresses
              : getLocalAddressesForPhone(resolvedPhone),
          },
        });
        return;
      }
      res.status(remote.status >= 400 ? remote.status : 401).json({
        ok: false,
        message: data.message || 'کد تایید اشتباه یا منقضی شده است.',
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'ارتباط با زبیلو برای بررسی کد تایید برقرار نشد. لطفاً اینترنت خود را بررسی کنید.',
      });
    }
  });

  function buildPushWpHeaders(
    wpToken?: string,
    extra?: Record<string, string>
  ): Record<string, string> {
    const pushSecret = process.env.ZABILO_PUSH_SECRET?.trim();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(wpToken
        ? {
            Authorization: `Bearer ${wpToken}`,
            'X-Zabilo-Token': wpToken,
          }
        : {}),
      ...(pushSecret ? { 'X-App-Secret': pushSecret } : {}),
      ...extra,
    };
    return headers;
  }

  app.post('/api/store/push/register', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ success: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const body = (req.body || {}) as {
      fcm_token?: string;
      device_id?: string;
      user_id?: number;
      phone?: string;
      platform?: string;
      app_version?: string;
      topic?: string;
    };
    const fcmToken = String(body.fcm_token || '').trim();
    if (!fcmToken) {
      res.status(400).json({ success: false, message: 'فیلد fcm_token الزامی است.' });
      return;
    }
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    const phone = normalizeIranPhone(String(session?.phone || body.phone || ''));
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/push/register`, {
        method: 'POST',
        headers: buildPushWpHeaders(session?.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          fcm_token: fcmToken,
          device_id: String(body.device_id || ''),
          user_id: Number(body.user_id || 0),
          phone,
          platform: String(body.platform || 'web'),
          app_version: String(body.app_version || '1.0.0'),
          topic: String(body.topic || 'zabilo_all_users'),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await remote.json().catch(() => ({}));
      if (remote.ok) {
        res.json(data);
        return;
      }
      res.status(remote.status).json(data);
    } catch {
      res.json({ success: true, localOnly: true, message: 'ثبت موقت انجام شد.' });
    }
  });

  app.post('/api/store/push/unregister', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ success: false, message: 'درخواست نامعتبر است.' });
      return;
    }
    const body = (req.body || {}) as { fcm_token?: string };
    const fcmToken = String(body.fcm_token || '').trim();
    if (!fcmToken) {
      res.status(400).json({ success: false, message: 'فیلد fcm_token الزامی است.' });
      return;
    }
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/push/unregister`, {
        method: 'POST',
        headers: buildPushWpHeaders(session?.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ fcm_token: fcmToken }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await remote.json().catch(() => ({ success: true }));
      res.status(remote.status >= 400 ? remote.status : 200).json(data);
    } catch {
      res.json({ success: true, localOnly: true });
    }
  });

  app.get('/api/store/push/notifications', async (req, res) => {
    const perPage = Math.min(50, Math.max(1, Number(req.query.per_page || 20)));
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(
        `${siteUrl}/wp-json/zabilo/v1/push/notifications?per_page=${perPage}`,
        {
          headers: buildPushWpHeaders(session?.wpToken),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (remote.ok) {
        const data = await remote.json().catch(() => ({ success: true, items: [] }));
        res.json(data);
        return;
      }
    } catch {
      // Fallback empty list
    }
    res.json({ success: true, items: [] });
  });

  app.post('/api/store/push/track-open', async (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ success: false });
      return;
    }
    const body = (req.body || {}) as { notification_id?: number | string };
    const notificationId = Number(body.notification_id || 0);
    if (!Number.isFinite(notificationId) || notificationId <= 0) {
      res.status(400).json({ success: false });
      return;
    }
    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);
    try {
      const remote = await fetch(`${siteUrl}/wp-json/zabilo/v1/push/track-open`, {
        method: 'POST',
        headers: buildPushWpHeaders(session?.wpToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ notification_id: notificationId }),
        signal: AbortSignal.timeout(6000),
      });
      const data = await remote.json().catch(() => ({ success: true }));
      res.status(remote.status >= 400 ? remote.status : 200).json(data);
    } catch {
      res.json({ success: true, localOnly: true });
    }
  });

  const crc32Table = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  const computeCrc32 = (buf: Buffer): number => {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crc32Table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const buildPluginZipBuffer = (entries: Array<{ name: string; data: Buffer }>): Buffer => {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.name, 'utf-8');
      const raw = entry.data;
      const compressed = zlib.deflateRawSync(raw);
      const crc = computeCrc32(raw);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt16LE(0, 10);
      localHeader.writeUInt16LE(0, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuf, compressed);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(20, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0, 8);
      centralHeader.writeUInt16LE(8, 10);
      centralHeader.writeUInt16LE(0, 12);
      centralHeader.writeUInt16LE(0, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(compressed.length, 20);
      centralHeader.writeUInt32LE(raw.length, 24);
      centralHeader.writeUInt16LE(nameBuf.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(0, 38);
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuf);
      offset += localHeader.length + nameBuf.length + compressed.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDir, eocd]);
  };

  app.get('/api/wp/plugin-snippet', (_req, res) => {
    const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
    const pluginPath = path.join(pluginDir, 'zabilo-wp-bridge.php');
    const includesDir = path.join(pluginDir, 'includes');
    let snippet = '';
    const modules: string[] = [];
    try {
      snippet = fs.readFileSync(pluginPath, 'utf-8');
      if (fs.existsSync(includesDir)) {
        for (const f of fs.readdirSync(includesDir).sort()) {
          if (f.endsWith('.php')) {
            modules.push(`includes/${f}`);
          }
        }
      }
    } catch {
      snippet = '<?php // Plugin file not found';
    }
    res.json({ snippet, modules });
  });

  app.get('/api/wp/plugin-download', (_req, res) => {
    const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
    const mainPath = path.join(pluginDir, 'zabilo-wp-bridge.php');
    if (!fs.existsSync(mainPath)) {
      res.status(404).send('Plugin file not found');
      return;
    }

    const entries: Array<{ name: string; data: Buffer }> = [
      {
        name: 'zabilo-wp-bridge/zabilo-wp-bridge.php',
        data: fs.readFileSync(mainPath),
      },
    ];

    const includesDir = path.join(pluginDir, 'includes');
    if (fs.existsSync(includesDir)) {
      for (const file of fs.readdirSync(includesDir).sort()) {
        if (!file.endsWith('.php')) continue;
        const full = path.join(includesDir, file);
        if (fs.statSync(full).isFile()) {
          entries.push({
            name: `zabilo-wp-bridge/includes/${file}`,
            data: fs.readFileSync(full),
          });
        }
      }
    }

    const zipBuffer = buildPluginZipBuffer(entries);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="zabilo-wp-bridge.zip"'
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  // In-memory daily quota tracking synced with WordPress AI daily_limit (Asia/Tehran date)
  const aiDailyUsage = new Map<string, number>();
  let wpAiDailyLimitCache: { value: number; expiresAt: number } | null = null;
  const getTehranDateKey = (): string => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };
  const resolveAiDailyLimit = async (): Promise<number> => {
    const envLimit = Number(process.env.AI_DAILY_LIMIT || 0);
    if (Number.isFinite(envLimit) && envLimit >= 1 && envLimit <= 200) {
      return Math.round(envLimit);
    }
    if (wpAiDailyLimitCache && wpAiDailyLimitCache.expiresAt > Date.now()) {
      return wpAiDailyLimitCache.value;
    }
    let resolved = 15;
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl || process.env.VITE_WP_SITE_URL || '');
    if (siteUrl) {
      try {
        const cfgRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/config`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        });
        if (cfgRes.ok) {
          const cfgData = (await cfgRes.json().catch(() => ({}))) as {
            aiAssistant?: { dailyLimit?: number };
          };
          const rawLimit = Number(cfgData?.aiAssistant?.dailyLimit || 0);
          if (Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 200) {
            resolved = Math.round(rawLimit);
          }
        }
      } catch {
        // Keep previous cached value or default 15
        if (wpAiDailyLimitCache) resolved = wpAiDailyLimitCache.value;
      }
    }
    wpAiDailyLimitCache = { value: resolved, expiresAt: Date.now() + 60_000 };
    return resolved;
  };
  const getAiQuotaKey = (req: Request): string => {
    const session = readVerifiedSession(req);
    const id = session?.phone ? `u:${session.phone}` : `ip:${String(req.ip || req.socket.remoteAddress || 'unknown')}`;
    return `${getTehranDateKey()}|${id}`;
  };
  const peekServerAiQuota = (key: string, dailyLimit: number) => {
    const todayPrefix = `${getTehranDateKey()}|`;
    if (aiDailyUsage.size > 500) {
      for (const k of aiDailyUsage.keys()) {
        if (!k.startsWith(todayPrefix)) aiDailyUsage.delete(k);
      }
    }
    const used = Math.max(0, aiDailyUsage.get(key) || 0);
    return {
      dailyLimit,
      usedToday: used,
      remainingDailyQuota: Math.max(0, dailyLimit - used),
    };
  };
  const consumeServerAiQuota = (key: string, dailyLimit: number) => {
    const cur = peekServerAiQuota(key, dailyLimit);
    if (cur.usedToday >= dailyLimit) {
      return { allowed: false, key, ...cur };
    }
    const nextUsed = cur.usedToday + 1;
    aiDailyUsage.set(key, nextUsed);
    return {
      allowed: true,
      key,
      dailyLimit,
      usedToday: nextUsed,
      remainingDailyQuota: Math.max(0, dailyLimit - nextUsed),
    };
  };
  const refundServerAiQuota = (key: string, dailyLimit: number) => {
    const cur = Math.max(0, aiDailyUsage.get(key) || 0);
    const nextUsed = Math.max(0, cur - 1);
    aiDailyUsage.set(key, nextUsed);
    return {
      dailyLimit,
      usedToday: nextUsed,
      remainingDailyQuota: Math.max(0, dailyLimit - nextUsed),
    };
  };

  // 30-minute cache for single-turn AI responses (starter buttons & repeated queries cost 0 tokens)
  const AI_RESPONSE_CACHE_TTL_MS = 30 * 60 * 1000;
  const aiResponseCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

  let cachedGeminiClient: GoogleGenAI | null = null;
  let cachedGeminiKey = '';
  const getGeminiClient = (apiKey: string): GoogleGenAI => {
    if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
      cachedGeminiKey = apiKey;
      cachedGeminiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return cachedGeminiClient;
  };

  type ResolvedServerAiProvider =
    | { enabled: false; kind: 'none'; model: ''; apiKey: ''; baseUrl: '' }
    | { enabled: true; kind: 'gemini'; model: string; apiKey: string; baseUrl: '' }
    | { enabled: true; kind: 'openai_compatible'; model: string; apiKey: string; baseUrl: string };

  const resolveServerAiProvider = (): ResolvedServerAiProvider => {
    const enabledFlag = String(process.env.AI_ASSISTANT_ENABLED ?? 'true').trim().toLowerCase();
    if (enabledFlag === 'false' || enabledFlag === '0' || enabledFlag === 'off') {
      return { enabled: false, kind: 'none', model: '', apiKey: '', baseUrl: '' };
    }
    const mode = String(process.env.AI_PROVIDER || 'auto').trim().toLowerCase();
    const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
    const geminiModel = String(process.env.GEMINI_MODEL || 'gemini-helium').trim() || 'gemini-helium';
    const gapgptKey = String(process.env.GAPGPT_API_KEY || '').trim();
    const gapgptBase = String(process.env.GAPGPT_BASE_URL || '').trim();
    const gapgptModel = String(process.env.GAPGPT_MODEL || 'gpt-4o-mini').trim() || 'gpt-4o-mini';

    if (mode === 'gemini') {
      return geminiKey
        ? { enabled: true, kind: 'gemini', model: geminiModel, apiKey: geminiKey, baseUrl: '' }
        : { enabled: false, kind: 'none', model: '', apiKey: '', baseUrl: '' };
    }
    if (mode === 'gapgpt') {
      return gapgptKey && gapgptBase
        ? { enabled: true, kind: 'openai_compatible', model: gapgptModel, apiKey: gapgptKey, baseUrl: gapgptBase }
        : { enabled: false, kind: 'none', model: '', apiKey: '', baseUrl: '' };
    }
    // auto: prefer GapGPT if explicitly configured (Iran-friendly), otherwise fall back to Gemini API
    if (gapgptKey && gapgptBase) {
      return { enabled: true, kind: 'openai_compatible', model: gapgptModel, apiKey: gapgptKey, baseUrl: gapgptBase };
    }
    if (geminiKey) {
      return { enabled: true, kind: 'gemini', model: geminiModel, apiKey: geminiKey, baseUrl: '' };
    }
    return { enabled: false, kind: 'none', model: '', apiKey: '', baseUrl: '' };
  };

  app.get('/api/ai/status', async (req, res) => {
    const provider = resolveServerAiProvider();
    const dailyLimit = await resolveAiDailyLimit();
    const quota = peekServerAiQuota(getAiQuotaKey(req), dailyLimit);
    res.json({
      configured: provider.enabled,
      enabled: provider.enabled,
      provider: provider.kind === 'none' ? undefined : provider.kind,
      ...quota,
    });
  });

  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    const provider = resolveServerAiProvider();
    const model = provider.model;

    if (!provider.enabled) {
      const enabledFlag = String(process.env.AI_ASSISTANT_ENABLED ?? 'true').trim().toLowerCase();
      const explicitlyDisabled = enabledFlag === 'false' || enabledFlag === '0' || enabledFlag === 'off';
      res.status(503).json({
        ok: false,
        code: explicitlyDisabled ? 'disabled' : 'not_configured',
        message: explicitlyDisabled
          ? 'دستیار خرید هوشمند در حال حاضر غیرفعال است.'
          : 'کلید یا آدرس سرویس هوش مصنوعی روی سرور تنظیم نشده است.',
      });
      return;
    }

    const dailyLimit = await resolveAiDailyLimit();
    const quotaKey = getAiQuotaKey(req);
    const rl = consumeServerAiQuota(quotaKey, dailyLimit);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        dailyLimit: rl.dailyLimit,
        usedToday: rl.usedToday,
        remainingDailyQuota: 0,
        message: `سقف استفاده روزانه شما (${dailyLimit} پیام) به پایان رسیده است. فردا دوباره امتحان کنید.`,
      });
      return;
    }

    const body = (req.body || {}) as {
      message?: unknown;
      budgetToman?: unknown;
      history?: unknown;
      catalog?: unknown;
    };
    const message = String(body.message || '').trim().slice(0, 600);
    if (message.length < 2) {
      res.status(400).json({
        ok: false,
        message: 'لطفاً درخواست خرید خود را بنویسید (مثلاً: سبد یک هفته برای ۴ نفر با بودجه ۲ میلیون).',
      });
      return;
    }

    const explicitBudget = Number(body.budgetToman || 0);
    const budgetToman =
      Number.isFinite(explicitBudget) && explicitBudget > 0
        ? Math.round(explicitBudget)
        : extractBudgetTomanFromText(message);

    // Always prefer the server's FULL live catalog (catalogCache / NVMe static snapshot = all 2600+ in-stock items)
    // so stale or truncated client caches (e.g. 100-item Store API fallback) never hide drinks or other aisles.
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl || process.env.VITE_WP_SITE_URL || '');
    let safeProducts: AppProduct[] = [];
    const cachedFull = siteUrl ? catalogCache.get(siteUrl) : undefined;
    if (cachedFull && Array.isArray(cachedFull.payload.products) && cachedFull.payload.products.length > 250) {
      safeProducts = cachedFull.payload.products.filter(
        (p) => p && p.inStock && Number(p.price) > 0
      );
    }
    if (safeProducts.length === 0 && siteUrl) {
      try {
        const snapRes = await fetch(
          `${siteUrl}/wp-content/uploads/zabilo-cache/catalog-compact.json`,
          { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) }
        );
        if (snapRes.ok) {
          const snapData = (await snapRes.json()) as {
            products?: WooProductRaw[];
            categories?: WooCategoryRaw[];
          };
          if (Array.isArray(snapData.products) && snapData.products.length > 0) {
            const mappedProducts = snapData.products.map(mapWooProductToAppProduct);
            const mappedCats = Array.isArray(snapData.categories)
              ? snapData.categories.filter(isValidWooCategory).map((c, idx) => mapWooCategoryToAppCategory(c, idx))
              : [];
            catalogCache.set(siteUrl, {
              expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
              payload: {
                source: 'wordpress',
                syncedAt: new Date().toISOString(),
                products: mappedProducts,
                categories: mappedCats,
              },
            });
            safeProducts = mappedProducts.filter((p) => p && p.inStock && Number(p.price) > 0);
          }
        }
      } catch {
        // Fall through to client-supplied catalog snapshot
      }
    }

    if (safeProducts.length === 0) {
      const rawCatalog = Array.isArray(body.catalog) ? body.catalog : [];
      for (const entry of rawCatalog.slice(0, 3500)) {
        if (!entry || typeof entry !== 'object') continue;
        const p = entry as Partial<AppProduct>;
        const id = Number(p.id || 0);
        const price = Math.round(Number(p.price || 0));
        if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(price) || price <= 0 || p.inStock === false) {
          continue;
        }
        const categoryNames = Array.isArray(p.categoryNames)
          ? p.categoryNames.map((c) => String(c || '').trim().slice(0, 60)).filter(Boolean).slice(0, 10)
          : undefined;
        safeProducts.push({
          id,
          wpProductId: typeof p.wpProductId === 'number' ? p.wpProductId : undefined,
          name: String(p.name || '').slice(0, 120),
          subtitle: String(p.subtitle || '').slice(0, 120),
          categoryId: String(p.categoryId || ''),
          categoryName: String(p.categoryName || ''),
          categoryNames,
          price,
          originalPrice: typeof p.originalPrice === 'number' ? p.originalPrice : price,
          discountPercent: typeof p.discountPercent === 'number' ? p.discountPercent : 0,
          rating: typeof p.rating === 'number' ? p.rating : 0,
          reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
          salesCount: typeof p.salesCount === 'number' ? p.salesCount : 0,
          inStock: true,
          stockQuantity:
            typeof p.stockQuantity === 'number' && Number.isFinite(p.stockQuantity) && p.stockQuantity > 0
              ? Math.floor(p.stockQuantity)
              : 0,
          visualKey: String(p.visualKey || 'grocery'),
          image: typeof p.image === 'string' ? p.image : undefined,
          description: String(p.description || '').slice(0, 200),
          specs: p.specs || {
            brand: '',
            productType: '',
            weight: '',
            origin: '',
            expiry: '',
            storage: '',
          },
        });
      }
    }

    if (safeProducts.length === 0) {
      res.status(422).json({
        ok: false,
        message: 'لیست کالاهای موجود هنوز بارگذاری نشده است. لطفاً چند لحظه بعد دوباره امتحان کنید.',
      });
      return;
    }

    const callUpstreamChat = async (
      chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
      opts: { temperature: number; maxTokens: number; timeoutMs: number; useJsonMode?: boolean }
    ): Promise<{ ok: true; content: string; model: string } | { ok: false; status: number; message: string }> => {
      const wantJson = opts.useJsonMode !== false;

      // Path A: Google AI Studio / Gemini API via official @google/genai Interactions API
      if (provider.kind === 'gemini') {
        const ai = getGeminiClient(provider.apiKey);
        const systemInstruction = chatMessages
          .filter((m) => m.role === 'system')
          .map((m) => m.content)
          .join('\n')
          .trim();
        const nonSystem = chatMessages.filter((m) => m.role !== 'system');
        const userInput =
          nonSystem.length === 1
            ? nonSystem[0].content
            : nonSystem
                .map((m) => `${m.role === 'assistant' ? 'دستیار' : 'مشتری'}: ${m.content}`)
                .join('\n');

        const supportsMinimalThinking =
          provider.model === 'gemini-helium' || /flash-lite/i.test(provider.model);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
        try {
          const interaction = await Promise.race([
            ai.interactions.create({
              model: provider.model,
              input: userInput,
              ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
              store: false,
              ...(supportsMinimalThinking
                ? { generation_config: { thinking_level: 'minimal' } }
                : {}),
              ...(wantJson
                ? { response_format: { type: 'text', mime_type: 'application/json' } }
                : {}),
            }),
            new Promise<never>((_, reject) => {
              controller.signal.addEventListener('abort', () => reject(new Error('TIMEOUT')));
            }),
          ]);
          const content = String(interaction.output_text || '').trim();
          if (!content) {
            return { ok: false, status: 502, message: 'پاسخ هوش مصنوعی خالی بود.' };
          }
          return { ok: true, content, model: provider.model };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err || '');
          const status = (err as { status?: number })?.status;
          if (msg === 'TIMEOUT') {
            return { ok: false, status: 504, message: 'زمان انتظار پاسخ از سرویس هوش مصنوعی تمام شد.' };
          }
          if (/User location is not supported/i.test(msg)) {
            return {
              ok: false,
              status: 400,
              message: 'موقعیت جغرافیایی سرور برای اتصال مستقیم به گوگل پشتیبانی نمی‌شود.',
            };
          }
          if (status === 401 || status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
            return {
              ok: false,
              status: 502,
              message: 'کلید Gemini API نامعتبر است. لطفاً آن را در بخش Secrets بررسی کنید.',
            };
          }
          if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
            return {
              ok: false,
              status: 429,
              message: 'سقف رایگان یا تعداد مجاز درخواست‌های Gemini API موقتاً پر شده است.',
            };
          }
          if (status === 404 || /NOT_FOUND/i.test(msg)) {
            return {
              ok: false,
              status: 502,
              message: `مدل انتخاب‌شده (${provider.model}) در Gemini API پیدا نشد.`,
            };
          }
          return {
            ok: false,
            status: 502,
            message: 'پاسخ معتبری از Gemini API دریافت نشد.',
          };
        } finally {
          clearTimeout(timer);
        }
      }

      // Path B: GapGPT or any OpenAI-compatible Chat Completions endpoint
      const baseUrl = normalizeOpenAiCompatibleBaseUrl(provider.baseUrl);
      const endpoint = `${baseUrl}/chat/completions`;
      const isGeminiReasoning = /gemini-(?:helium|2\.5|3|4)/i.test(provider.model);
      const supportsMinimalEffort = /gemini-helium|flash-lite/i.test(provider.model);
      const effectiveMaxTokens =
        isGeminiReasoning && opts.maxTokens < 2048 ? 2048 : opts.maxTokens;
      const execute = async (useJsonMode: boolean, useMinimalEffort: boolean) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), opts.timeoutMs);
        try {
          const payload: Record<string, unknown> = {
            model: provider.model,
            messages: chatMessages,
            temperature: opts.temperature,
            max_tokens: effectiveMaxTokens,
          };
          if (useMinimalEffort) {
            payload.reasoning_effort = 'minimal';
          }
          if (useJsonMode) {
            payload.response_format = { type: 'json_object' };
          }
          return await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${provider.apiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }
      };

      let useMinimalEffort = supportsMinimalEffort;
      let useJson = wantJson;
      let upstream = await execute(useJson, useMinimalEffort);
      let rawText = await upstream.text();
      if (useMinimalEffort && (upstream.status === 400 || upstream.status === 422) && /reasoning_effort/i.test(rawText)) {
        useMinimalEffort = false;
        upstream = await execute(useJson, useMinimalEffort);
        rawText = await upstream.text();
      }
      if (useJson && (upstream.status === 400 || upstream.status === 422) && /response_format/i.test(rawText)) {
        useJson = false;
        upstream = await execute(useJson, useMinimalEffort);
        rawText = await upstream.text();
      }
      if (!upstream.ok) {
        if (/User location is not supported/i.test(rawText)) {
          return {
            ok: false,
            status: 400,
            message: 'موقعیت جغرافیایی سرور برای اتصال مستقیم به گوگل پشتیبانی نمی‌شود.',
          };
        }
        if (upstream.status === 401 || upstream.status === 403) {
          return { ok: false, status: 502, message: 'کلید API یا دسترسی مدل در سرویس هوش مصنوعی نامعتبر است.' };
        }
        if (upstream.status === 429) {
          return { ok: false, status: 429, message: 'سرویس هوش مصنوعی موقتاً شلوغ است. لطفاً چند لحظه بعد تلاش کنید.' };
        }
        return {
          ok: false,
          status: 502,
          message: `پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد (کد ${upstream.status}).`,
        };
      }
      const data = JSON.parse(rawText) as {
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string | Array<{ text?: string }> };
        }>;
        model?: string;
      };
      const rawContent = data?.choices?.[0]?.message?.content;
      const finishReason = String(data?.choices?.[0]?.finish_reason || '');
      const content = (
        typeof rawContent === 'string'
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent.map((b) => (b && typeof b.text === 'string' ? b.text : '')).join('')
            : ''
      ).trim();
      if (!content) {
        return {
          ok: false,
          status: 502,
          message:
            finishReason === 'length'
              ? 'پاسخ هوش مصنوعی به‌دلیل سقف توکن قطع شد. مدل را روی gemini-3.5-flash-lite بگذارید.'
              : 'پاسخ هوش مصنوعی خالی بود.',
        };
      }
      return { ok: true, content, model: data?.model || provider.model };
    };

    const historyMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
    if (Array.isArray(body.history)) {
      for (const h of body.history.slice(-3)) {
        if (!h || typeof h !== 'object') continue;
        const rec = h as { role?: unknown; content?: unknown };
        const content = String(rec.content || '').trim().slice(0, 180);
        if (!content) continue;
        historyMessages.push({
          role: rec.role === 'assistant' ? 'assistant' : 'user',
          content,
        });
      }
    }

    // Check 30-minute cache for fresh single-turn requests (scoped per provider:model so switching providers stays fresh)
    const isFreshSingleTurn = historyMessages.length <= 1;
    const cacheKey = isFreshSingleTurn
      ? `${provider.kind}:${provider.model}|${normalizeSearchText(message)}|${budgetToman}|${Math.floor(safeProducts.length / 50)}`
      : '';
    if (cacheKey) {
      const hit = aiResponseCache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        const refunded = refundServerAiQuota(quotaKey, dailyLimit);
        res.json({ ...hit.payload, ...refunded, cached: true });
        return;
      }
      if (hit) aiResponseCache.delete(cacheKey);
    }

    try {
      // Step 1: Build fast local plan first; ONLY invoke the LLM planner for ambiguous/novel queries
      const fallbackPlan = buildFallbackAiSearchPlan(message, safeProducts);
      let searchPlan = fallbackPlan;
      const preRetrieval = selectCatalogByAiSearchPlan(safeProducts, fallbackPlan, message, 70);

      if (
        shouldRunAiSearchPlanner(
          message,
          fallbackPlan,
          preRetrieval.matchedGroups.length,
          preRetrieval.compact.length
        )
      ) {
        try {
          const categoriesSummary = summarizeCatalogCategoriesForAi(safeProducts, 50, false);
          const plannerMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            {
              role: 'system',
              content: [
                'برنامه‌ریز جستجوی زبیلو. فقط JSON برگردان:',
                '{"needsProducts":true,"intent":"direct_items|cooking_recipe|guest_hosting|weekly_grocery|category_bundle|chat","excludeReadyMade":false,"selectedCategories":[],"searchTerms":[],"directReply":""}',
                'قواعد: سلام/سوال عمومی=>needsProducts:false و پاسخ در directReply. آشپزی/پختن=>cooking_recipe و excludeReadyMade:true (فقط مواد خام). selectedCategories فقط از لیست زیر. searchTerms حداکثر 16 کلیدواژه فارسی دقیق.',
                'دسته‌ها: ' + (categoriesSummary.join('، ') || 'ندارد'),
              ].join('\n'),
            },
            { role: 'user', content: message },
          ];
          const planRes = await callUpstreamChat(plannerMessages, {
            temperature: 0.1,
            maxTokens: 260,
            timeoutMs: 14_000,
            useJsonMode: true,
          });
          if (planRes.ok) {
            const parsedSearch = extractJsonObjectFromAiText(planRes.content);
            if (parsedSearch) {
              searchPlan = normalizeAiCatalogSearchPlan(parsedSearch, message, safeProducts);
            }
          }
        } catch {
          // Keep deterministic fallback plan
        }
      }

      if (!searchPlan.needsProducts && searchPlan.directReply) {
        const directPayload = {
          ok: true,
          reply: searchPlan.directReply,
          budgetToman,
          totalPrice: 0,
          overBudget: false,
          items: [],
          dailyLimit: rl.dailyLimit,
          usedToday: rl.usedToday,
          remainingDailyQuota: rl.remainingDailyQuota,
          model,
        };
        res.json(directPayload);
        return;
      }

      // Step 2: Re-run retrieval ONLY if the LLM planner updated the plan; cap at 70 laser-focused items
      const retrieval =
        searchPlan === fallbackPlan
          ? preRetrieval
          : selectCatalogByAiSearchPlan(safeProducts, searchPlan, message, 70);

      // Step 3: Compact pipe-delimited catalog (id|name|price) cuts prompt tokens by ~84% vs verbose JSON
      const compactLines = formatCompactCatalogLinesForAi(retrieval.compact);
      const systemPrompt = [
        'دستیار خرید هوشمند زبیلو (فقط فارسی). فقط از ID لیست زیر انتخاب کن و کالا/قیمت نساز.',
        'قوانین: 1) بودجه رعایت شود. 2) برای درخواست چندگروهی (مثل نوشیدنی و تنقلات/مهمانی) از همه گروه‌ها متعادل بچین؛ برای نوشیدنی فقط نوشابه/آبمیوه/دلستر/دوغ/شربت انتخاب کن نه چای/قهوه خشک مگر خواسته شود. 3) برای پختن/مواد اولیه هرگز محصول آماده (کیک/پیتزا/غذای آماده) انتخاب نکن؛ فقط مواد خام موجود را بگذار و موارد ناموجود را در reply بگو. 4) فقط JSON برگردان:',
        '{"reply":"پاسخ کوتاه فارسی","budgetToman":0,"items":[{"productId":1,"quantity":1,"reason":"دلیل کوتاه"}]}',
        searchPlan.excludeReadyMade ? 'هشدار: درخواست پخت‌وپز است؛ فقط مواد اولیه خام.' : '',
        'کالاها (id|نام|تومان):',
        compactLines,
      ]
        .filter(Boolean)
        .join('\n');

      const userPrompt =
        budgetToman > 0
          ? `${message} (بودجه: ${budgetToman.toLocaleString('en-US')} تومان)`
          : message;

      const builderRes = await callUpstreamChat(
        [
          { role: 'system', content: systemPrompt },
          ...historyMessages,
          { role: 'user', content: userPrompt },
        ],
        { temperature: 0.3, maxTokens: 700, timeoutMs: 40_000, useJsonMode: true }
      );

      if (!builderRes.ok) {
        const refunded = refundServerAiQuota(quotaKey, dailyLimit);
        res.status(builderRes.status).json({
          ok: false,
          ...refunded,
          message: builderRes.message,
        });
        return;
      }

      const parsedPlan = extractJsonObjectFromAiText(builderRes.content) || {
        reply: builderRes.content.slice(0, 400),
        items: [],
      };
      const verified = verifyAndBuildAiSuggestedCart(parsedPlan, safeProducts, budgetToman);
      const responsePayload = {
        ok: true,
        ...verified,
        dailyLimit: rl.dailyLimit,
        usedToday: rl.usedToday,
        remainingDailyQuota: rl.remainingDailyQuota,
        model: builderRes.model,
      };
      if (cacheKey && verified.items.length > 0) {
        if (aiResponseCache.size >= 200) {
          const oldest = aiResponseCache.keys().next().value;
          if (oldest) aiResponseCache.delete(oldest);
        }
        aiResponseCache.set(cacheKey, {
          expiresAt: Date.now() + AI_RESPONSE_CACHE_TTL_MS,
          payload: responsePayload,
        });
      }
      res.json(responsePayload);
    } catch {
      const refunded = refundServerAiQuota(quotaKey, dailyLimit);
      res.status(502).json({
        ok: false,
        ...refunded,
        message: 'ارتباط با سرویس هوش مصنوعی برقرار نشد. لطفاً دوباره تلاش کنید.',
      });
    }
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
