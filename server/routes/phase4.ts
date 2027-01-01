import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { getAuthSigningSecret } from '../core/config.ts';
import { verifyAccessToken, type AccessTokenPayload } from '../core/crypto.ts';
import { readBearerToken } from '../core/authMiddleware.ts';
import {
  applyOkalaBatchSync,
  verifyConstantTimeApiKey,
} from '../modules/okalaSync.ts';
import {
  deliverCourierOrder,
  departCourierOrder,
  listCourierOrders,
  loginCourier,
  updateCourierLiveLocation,
} from '../modules/safir.ts';
import {
  adjustTarazInventory,
  ALLOWED_TARAZ_ORDER_STATUSES,
  createTarazFinanceEntry,
  createTarazTask,
  getTarazFinanceSummary,
  getTarazOverview,
  listTarazInventory,
  listTarazOrders,
  listTarazTasks,
  updateTarazOrderStatus,
  updateTarazTaskStatus,
} from '../modules/taraz.ts';
import { SEED_REMOTE_CONFIG } from '../../src/data/seedCatalog.ts';

declare global {
  namespace Express {
    interface Request {
      courierAuth?: AccessTokenPayload;
    }
  }
}

function requireCourierAuth(req: Request, res: Response, next: NextFunction): void {
  const token = readBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, message: 'لطفاً ابتدا وارد حساب سفیر شوید.' });
    return;
  }
  const { secret } = getAuthSigningSecret();
  const payload = verifyAccessToken(token, secret);
  if (!payload || payload.role !== 'courier') {
    res.status(401).json({ ok: false, message: 'توکن سفیر معتبر نیست یا منقضی شده است.' });
    return;
  }
  req.courierAuth = payload;
  next();
}

function requireOkalaSyncKey(req: Request, res: Response, next: NextFunction): void {
  const configured = (process.env.OKALA_SYNC_API_KEY || '').trim();
  if (!configured) {
    res.status(503).json({
      ok: false,
      message: 'کلید OKALA_SYNC_API_KEY روی سرور تنظیم نشده است.',
    });
    return;
  }
  const provided = String(req.headers['x-sync-key'] || '');
  if (!verifyConstantTimeApiKey(provided, configured)) {
    res.status(401).json({ ok: false, message: 'کلید همگام‌سازی معتبر نیست.' });
    return;
  }
  next();
}

function requireTarazAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey = (process.env.TARAZ_API_KEY || '').trim();
  const providedKey = String(req.headers['x-taraz-key'] || '');
  if (apiKey && providedKey && verifyConstantTimeApiKey(providedKey, apiKey)) {
    next();
    return;
  }
  const token = readBearerToken(req);
  if (token) {
    const { secret } = getAuthSigningSecret();
    const payload = verifyAccessToken(token, secret);
    if (payload && (payload.role === 'admin' || payload.role === 'super_admin')) {
      next();
      return;
    }
  }
  res.status(401).json({ ok: false, message: 'دسترسی مدیریت تراز مجاز نیست.' });
}

const courierLoginSchema = z.object({
  username: z.string().min(2).max(80),
  password: z.string().min(4).max(160),
});

const courierDeliverSchema = z.object({
  deliveryCode: z.string().min(4).max(12),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
});

const courierLocationSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  heading: z.number().finite().min(0).max(360).optional(),
  speed: z.number().finite().min(0).max(300).optional(),
  accuracy: z.number().finite().min(0).max(5000).optional(),
});

const okalaBatchSchema = z.object({
  items: z
    .array(
      z.object({
        sku: z.string().min(1).max(100),
        priceToman: z.number().finite().min(0).max(500_000_000),
        salePriceToman: z.number().finite().min(0).max(500_000_000).nullable().optional(),
        stockQty: z.number().finite().min(0).max(100_000).nullable().optional(),
        stockStatus: z.enum(['instock', 'outofstock', 'onbackorder']).optional(),
      })
    )
    .min(1)
    .max(500),
});

const tarazOrderStatusSchema = z.object({
  status: z.enum(ALLOWED_TARAZ_ORDER_STATUSES),
});

const tarazInventoryAdjustSchema = z.object({
  productRef: z.string().min(1).max(120),
  deltaQty: z.number().int().min(-50_000).max(50_000),
  reason: z.string().min(2).max(80),
});

const tarazFinanceSchema = z.object({
  entryKind: z.enum(['income', 'expense', 'purchase', 'refund']),
  amountToman: z.number().finite().min(0).max(500_000_000),
  title: z.string().min(2).max(200),
  meta: z.record(z.string(), z.unknown()).optional(),
});

const tarazTaskCreateSchema = z.object({
  title: z.string().min(2).max(200),
  priority: z.enum(['low', 'normal', 'high']).optional(),
  notes: z.string().max(1000).optional(),
});

const tarazTaskStatusSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'done']),
});

export function createPhase4PostgresRouter(): Router {
  const router = Router();

  // --- zebilo-safir (Courier App) ---
  router.get('/api/courier/config', (_req, res) => {
    res.json({
      ok: true,
      storeName: 'زبیلو',
      supportPhone: SEED_REMOTE_CONFIG.supportPhone || '',
      trackingIntervalMs: 10_000,
    });
  });

  router.post('/api/courier/login', async (req, res) => {
    const parsed = courierLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'نام کاربری یا رمز عبور معتبر نیست.' });
      return;
    }
    try {
      const result = await loginCourier(parsed.data.username, parsed.data.password);
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ورود سفیر.' });
    }
  });

  router.get('/api/courier/orders', requireCourierAuth, async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const orders = await listCourierOrders(req.courierAuth!.sub, status);
      res.json({ ok: true, orders });
    } catch {
      res.status(503).json({ ok: false, orders: [] });
    }
  });

  router.post('/api/courier/orders/:id/depart', requireCourierAuth, async (req, res) => {
    try {
      const result = await departCourierOrder(req.courierAuth!.sub, String(req.params.id || ''));
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت شروع ارسال.' });
    }
  });

  router.post('/api/courier/orders/:id/deliver', requireCourierAuth, async (req, res) => {
    const parsed = courierDeliverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'کد تحویل معتبر نیست.' });
      return;
    }
    try {
      const result = await deliverCourierOrder({
        courierId: req.courierAuth!.sub,
        orderRef: String(req.params.id || ''),
        deliveryCode: parsed.data.deliveryCode,
        lat: parsed.data.lat,
        lng: parsed.data.lng,
      });
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت تحویل سفارش.' });
    }
  });

  router.post('/api/courier/location', requireCourierAuth, async (req, res) => {
    const parsed = courierLocationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'مختصات موقعیت مکانی نامعتبر است.' });
      return;
    }
    try {
      res.json(await updateCourierLiveLocation(req.courierAuth!.sub, parsed.data));
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // --- okala-automation (3-hour price & stock sync) ---
  router.post('/api/sync/okala/batch', requireOkalaSyncKey, async (req, res) => {
    const parsed = okalaBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'ساختار لیست قیمت/موجودی نامعتبر است.' });
      return;
    }
    try {
      res.json(await applyOkalaBatchSync(parsed.data.items));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در به‌روزرسانی گروهی کالاها.' });
    }
  });

  // --- zebilo-taraz (Admin Operations) ---
  router.get('/api/taraz/overview', requireTarazAuth, async (_req, res) => {
    try {
      res.json(await getTarazOverview());
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت خلاصه تراز.' });
    }
  });

  router.get('/api/taraz/orders', requireTarazAuth, async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 80;
      res.json({ ok: true, orders: await listTarazOrders(status, limit) });
    } catch {
      res.status(503).json({ ok: false, orders: [] });
    }
  });

  router.patch('/api/taraz/orders/:id/status', requireTarazAuth, async (req, res) => {
    const parsed = tarazOrderStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'وضعیت سفارش نامعتبر است.' });
      return;
    }
    try {
      const result = await updateTarazOrderStatus(String(req.params.id || ''), parsed.data.status);
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.get('/api/taraz/inventory', requireTarazAuth, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 200;
      res.json({ ok: true, products: await listTarazInventory(limit) });
    } catch {
      res.status(503).json({ ok: false, products: [] });
    }
  });

  router.post('/api/taraz/inventory/adjust', requireTarazAuth, async (req, res) => {
    const parsed = tarazInventoryAdjustSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'مقادیر اصلاح موجودی نامعتبر است.' });
      return;
    }
    try {
      const result = await adjustTarazInventory(parsed.data);
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.get('/api/taraz/finance/summary', requireTarazAuth, async (_req, res) => {
    try {
      res.json(await getTarazFinanceSummary());
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.post('/api/taraz/finance/entries', requireTarazAuth, async (req, res) => {
    const parsed = tarazFinanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'اطلاعات سند مالی نامعتبر است.' });
      return;
    }
    try {
      res.status(201).json(await createTarazFinanceEntry(parsed.data));
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.get('/api/taraz/tasks', requireTarazAuth, async (_req, res) => {
    try {
      res.json({ ok: true, tasks: await listTarazTasks() });
    } catch {
      res.status(503).json({ ok: false, tasks: [] });
    }
  });

  router.post('/api/taraz/tasks', requireTarazAuth, async (req, res) => {
    const parsed = tarazTaskCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'عنوان وظیفه نامعتبر است.' });
      return;
    }
    try {
      res.status(201).json(await createTarazTask(parsed.data));
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.patch('/api/taraz/tasks/:id', requireTarazAuth, async (req, res) => {
    const parsed = tarazTaskStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'وضعیت وظیفه نامعتبر است.' });
      return;
    }
    try {
      const ok = await updateTarazTaskStatus(String(req.params.id || ''), parsed.data.status);
      res.status(ok ? 200 : 404).json({ ok });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  return router;
}
