import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { SEED_REMOTE_CONFIG } from './src/data/seedCatalog.ts';
import {
  buildCourierMapUrl,
  buildWooOrderPayload,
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

interface SessionRecord {
  phone: string;
  name: string;
  email?: string;
  avatar?: string;
  wpToken?: string;
  exp: number;
}

const profileAvatarCache = new Map<string, string>();

const DATA_DIR = path.resolve(process.cwd(), '.zabilo-data');
const CONFIG_FILE = path.join(DATA_DIR, 'wp-config.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const ADDRESSES_FILE = path.join(DATA_DIR, 'addresses.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'product-requests.json');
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

async function fetchRemoteConfigFromWp(): Promise<ZabiloRemoteConfig> {
  const cleanUrl = sanitizeSiteUrl(wpConfig.siteUrl);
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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'live',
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
      addresses: DeliveryAddress[];
    } = {
      name: session.name,
      phone: session.phone,
      email: session.email || '',
      avatar: resolveSessionAvatar(session),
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
              addresses?: DeliveryAddress[];
            };
          };
          if (data.ok && data.customer) {
            const remoteAddresses = Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : customer.addresses;
            customer = {
              name: data.customer.name || customer.name,
              phone: data.customer.phone || customer.phone,
              email: data.customer.email ?? customer.email,
              avatar: data.customer.avatar ?? customer.avatar,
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
      addresses: DeliveryAddress[];
    } = {
      name: session.name,
      phone: session.phone,
      email: session.email || '',
      avatar: resolveSessionAvatar(session),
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
              addresses?: DeliveryAddress[];
            };
          };
          if (data.ok && data.customer) {
            const remoteAddresses = Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : customer.addresses;
            customer = {
              name: data.customer.name || customer.name,
              phone: data.customer.phone || customer.phone,
              email: data.customer.email ?? customer.email,
              avatar: data.customer.avatar ?? customer.avatar,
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
    const nextName = typeof body.name === 'string' ? body.name.trim() : session.name;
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
            addresses: Array.isArray(data.customer.addresses)
              ? data.customer.addresses
              : getLocalAddressesForPhone(session.phone),
          };

          writeSessionCookie(req, res, {
            ...session,
            name: syncedCustomer.name,
            email: syncedCustomer.email,
            avatar: syncedCustomer.avatar,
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
          )} محصول). فایل افزونه نسخه ۱.۵.۰ آماده دریافت و بروزرسانی است.`,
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

  app.get('/api/store/catalog', async (_req, res) => {
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);

    // 1. Primary secure default: zabilo/v1/catalog bridge endpoint (no admin keys required)
    try {
      const bridgeRes = await fetch(`${siteUrl}/wp-json/zabilo/v1/catalog`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (bridgeRes.ok) {
        const data = (await bridgeRes.json()) as {
          ok?: boolean;
          products?: WooProductRaw[];
          categories?: WooCategoryRaw[];
        };
        if (data.ok && Array.isArray(data.products)) {
          wpConfig.lastSyncAt = new Date().toISOString();
          wpConfig.lastError = undefined;
          res.json({
            source: 'wordpress',
            syncedAt: wpConfig.lastSyncAt,
            products: data.products.map(mapWooProductToAppProduct),
            categories: Array.isArray(data.categories)
              ? data.categories
                  .filter(isValidWooCategory)
                  .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
              : [],
          });
          return;
        }
      }
    } catch {
      // Fall through to WooCommerce public Store API fallback
    }

    // 2. Public WooCommerce Store API fallback (/wc/store/v1 - zero admin keys required)
    try {
      const [storeProdRes, storeCatRes] = await Promise.all([
        fetch(`${siteUrl}/wp-json/wc/store/v1/products?per_page=50`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${siteUrl}/wp-json/wc/store/v1/products/categories?per_page=30`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }),
      ]);
      if (storeProdRes.ok) {
        const rawProds = (await storeProdRes.json()) as WooStoreProductRaw[];
        const rawCats = storeCatRes.ok
          ? ((await storeCatRes.json()) as WooCategoryRaw[])
          : [];
        if (Array.isArray(rawProds)) {
          wpConfig.lastSyncAt = new Date().toISOString();
          wpConfig.lastError = undefined;
          res.json({
            source: 'wordpress',
            syncedAt: wpConfig.lastSyncAt,
            products: rawProds.map(mapWooStoreProductToAppProduct),
            categories: Array.isArray(rawCats)
              ? rawCats
                  .filter(isValidWooCategory)
                  .map((c, idx) => mapWooCategoryToAppCategory(c, idx))
              : [],
          });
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
          '/products?per_page=50&status=publish',
          wpConfig
        ),
        fetchFromWoo<WooCategoryRaw[]>(
          '/products/categories?per_page=30&hide_empty=false',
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

  app.get('/api/store/orders', async (req, res) => {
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

    const session = readVerifiedSession(req);
    const siteUrl = sanitizeSiteUrl(wpConfig.siteUrl);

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
            customerNote: body.customerNote,
            couponCode: body.couponCode,
            items: body.items.map((it) => ({
              productId: it.product.wpProductId || it.product.id,
              quantity: it.quantity,
            })),
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (bridgeRes.ok) {
          const data = (await bridgeRes.json()) as {
            ok?: boolean;
            order?: WooOrderRaw;
          };
          if (data.ok && data.order) {
            const mapped = mapWooOrderToAppOrder(data.order);
            localOrders = [mapped, ...localOrders];
            writeJsonSafe(ORDERS_FILE, localOrders);
            if (body.address) {
              const prevAddrs = getLocalAddressesForPhone(session.phone);
              const exists = prevAddrs.some(
                (a) => a.id === body.address!.id || a.addressLine === body.address!.addressLine
              );
              if (!exists) {
                setLocalAddressesForPhone(session.phone, [...prevAddrs, body.address]);
              }
            }
            res.status(201).json({ ok: true, order: mapped });
            return;
          }
        }
      } catch {
        // Fall through to fallback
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
    const customerName = body.customerName?.trim() || session?.name || 'کاربر زبیلو';
    const customerPhone = normalizeIranPhone(session?.phone || body.customerPhone || '');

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

    const hasValidCoords = isValidCoordinatePair(body.address.lat, body.address.lng);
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
      ...(hasValidCoords
        ? {
            deliveryLat: body.address.lat,
            deliveryLng: body.address.lng,
            deliveryMapUrl: buildCourierMapUrl(body.address.lat!, body.address.lng!),
          }
        : {}),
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
              id: 'sync',
              dayLabel: order.deliveryWindowLabel,
              timeLabel: '',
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
          signal: AbortSignal.timeout(10000),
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
          message: data.message || 'کد تایید ۶ رقمی از طریق سامانه پیامکی ارسال شد.',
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
        message?: string;
        token?: string;
        customer?: {
          name?: string;
          phone?: string;
          email?: string;
          avatar?: string;
          addresses?: DeliveryAddress[];
        };
      };
      if (remote.ok && data.ok) {
        if (Array.isArray(data.customer?.addresses) && (data.customer?.phone || phone)) {
          setLocalAddressesForPhone(
            data.customer?.phone || phone,
            data.customer.addresses
          );
        }
        writeSessionCookie(req, res, {
          phone: data.customer?.phone || phone,
          name: data.customer?.name || name || 'کاربر زبیلو',
          email: data.customer?.email || '',
          avatar: data.customer?.avatar || '',
          wpToken: data.token,
          exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
        });
        res.json({
          ok: true,
          customer: {
            ...data.customer,
            addresses: Array.isArray(data.customer?.addresses)
              ? data.customer.addresses
              : getLocalAddressesForPhone(data.customer?.phone || phone),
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
