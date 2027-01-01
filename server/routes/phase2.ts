import { Router } from 'express';
import { z } from 'zod';
import { optionalPgAuth, requirePgAuth } from '../core/authMiddleware.ts';
import { listUserAddresses, saveUserAddresses } from '../modules/addresses.ts';
import {
  createProductRequest,
  getCatalogSnapshot,
  getProductReviewsById,
  listActiveFaqs,
  searchProducts,
  submitProductReview,
} from '../modules/catalog.ts';
import {
  cancelPendingOrder,
  createAtomicOrder,
  getOrderTrackingForUser,
  listUserOrders,
  validateCouponForUser,
} from '../modules/orders.ts';
import {
  getOrderPaymentStatus,
  initiateOrderPayment,
  resolveSafeCallbackRedirectUrl,
  verifyPaymentCallback,
  type PaymentGatewayId,
} from '../modules/payments.ts';
import { loadCustomerPublicById } from '../modules/auth.ts';
import type { DeliveryAddress } from '../../src/lib/storeLogic.ts';

const addressSchema = z.object({
  id: z.string().max(64).optional(),
  label: z.string().max(64).optional(),
  addressLine: z.string().min(4).max(500),
  city: z.string().max(80).optional(),
  postalCode: z.string().max(20).optional(),
  isDefault: z.boolean().optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
});

const addressesPostSchema = z.object({
  addresses: z.array(addressSchema).max(20),
});

const couponSchema = z.object({
  code: z.string().min(1).max(40),
  subtotal: z.number().finite().min(0).max(500_000_000),
});

const orderCreateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.union([z.string().max(80), z.number().int().positive()]).optional(),
        sku: z.string().max(100).optional(),
        quantity: z.number().int().min(1).max(200),
      })
    )
    .min(1)
    .max(100),
  address: addressSchema,
  shippingMethod: z.enum(['express', 'standard', 'cold_chain']).optional(),
  deliverySlot: z.string().max(80).optional(),
  paymentMethod: z.string().max(32).optional(),
  substitutionPolicy: z.string().max(40).optional(),
  couponCode: z.string().max(40).optional(),
  useWallet: z.boolean().optional(),
  walletAmount: z.number().finite().min(0).max(500_000_000).optional(),
  note: z.string().max(500).optional(),
});

const reviewSchema = z.object({
  reviewerName: z.string().min(2).max(120),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(3).max(2000),
});

const productRequestSchema = z.object({
  query: z.string().min(2).max(255),
});

const retryPaymentSchema = z.object({
  orderId: z.string().min(2).max(80),
  gateway: z.enum(['aqayepardakht', 'zarinpal', 'behpardakht']).optional(),
});

function resolveServerBaseUrl(req: { headers: Record<string, string | string[] | undefined>; protocol?: string }): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader)?.split(',')[0]?.trim() || req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader)?.split(',')[0]?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createPhase2PostgresRouter(): Router {
  const router = Router();

  // --- Catalog, Search, FAQs, Reviews, Product Requests ---
  router.get('/api/store/catalog', async (_req, res) => {
    try {
      res.json(await getCatalogSnapshot());
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت کاتالوگ فروشگاه.' });
    }
  });

  router.get('/api/store/products', async (req, res) => {
    try {
      const result = await searchProducts({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        inStockOnly: req.query.inStock === '1' || req.query.inStock === 'true',
        sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        perPage: req.query.perPage ? Number(req.query.perPage) : 24,
      });
      res.json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در جستجوی محصولات.' });
    }
  });

  router.get('/api/store/faqs', async (_req, res) => {
    try {
      const faqs = await listActiveFaqs();
      res.json({ ok: true, faqs });
    } catch {
      res.status(503).json({ ok: false, faqs: [] });
    }
  });

  router.get('/api/store/products/:id/reviews', async (req, res) => {
    try {
      const result = await getProductReviewsById(String(req.params.id || ''));
      res.json(result);
    } catch {
      res.status(503).json({ ok: false, reviews: [], message: 'خطا در دریافت نظرات محصول.' });
    }
  });

  router.post('/api/store/products/:id/reviews', optionalPgAuth, async (req, res) => {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'اطلاعات نظر وارد شده معتبر نیست.' });
      return;
    }
    try {
      const result = await submitProductReview({
        rawProductId: String(req.params.id || ''),
        userId: req.pgAuth?.sub ?? null,
        reviewerName: parsed.data.reviewerName,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      });
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت نظر.' });
    }
  });

  router.post('/api/store/product-request', optionalPgAuth, async (req, res) => {
    const parsed = productRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'نام محصول درخواستی معتبر نیست.' });
      return;
    }
    try {
      const customer = req.pgAuth ? await loadCustomerPublicById(req.pgAuth.sub) : null;
      const result = await createProductRequest({
        userId: req.pgAuth?.sub ?? null,
        phone: customer?.phone || req.pgAuth?.phone || '',
        customerName: customer?.name || '',
        queryText: parsed.data.query,
      });
      res.status(201).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت درخواست محصول.' });
    }
  });

  // --- Addresses ---
  router.get('/api/store/addresses', requirePgAuth, async (req, res) => {
    try {
      const addresses = await listUserAddresses(req.pgAuth!.sub);
      res.json({ ok: true, addresses });
    } catch {
      res.status(503).json({ ok: false, addresses: [] });
    }
  });

  router.post('/api/store/addresses', requirePgAuth, async (req, res) => {
    const parsed = addressesPostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'اطلاعات آدرس معتبر نیست.' });
      return;
    }
    try {
      const normalized = parsed.data.addresses.map((a) => ({
        id: a.id || '',
        label: a.label || 'آدرس',
        addressLine: a.addressLine,
        city: a.city || '',
        postalCode: a.postalCode,
        isDefault: a.isDefault,
        lat: a.lat,
        lng: a.lng,
      })) as DeliveryAddress[];
      const addresses = await saveUserAddresses(req.pgAuth!.sub, normalized);
      res.json({ ok: true, addresses });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ذخیره آدرس‌ها.' });
    }
  });

  // --- Coupons ---
  router.post('/api/store/coupons/validate', optionalPgAuth, async (req, res) => {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, valid: false, discountAmount: 0, message: 'اطلاعات کد تخفیف نامعتبر است.' });
      return;
    }
    try {
      const result = await validateCouponForUser({
        code: parsed.data.code,
        subtotalToman: parsed.data.subtotal,
        userId: req.pgAuth?.sub ?? null,
      });
      res.json(result);
    } catch {
      res.status(503).json({ ok: false, valid: false, discountAmount: 0, message: 'خطا در بررسی کد تخفیف.' });
    }
  });

  // --- Orders ---
  router.get('/api/store/orders', requirePgAuth, async (req, res) => {
    try {
      const orders = await listUserOrders(req.pgAuth!.sub);
      res.json({ ok: true, orders });
    } catch {
      res.status(503).json({ ok: false, orders: [], message: 'خطا در دریافت سفارش‌ها.' });
    }
  });

  router.post('/api/store/orders', requirePgAuth, async (req, res) => {
    const parsed = orderCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'اطلاعات سفارش معتبر نیست.' });
      return;
    }
    try {
      const customer = await loadCustomerPublicById(req.pgAuth!.sub);
      const result = await createAtomicOrder(
        req.pgAuth!.sub,
        customer?.phone || req.pgAuth!.phone,
        customer?.name || 'کاربر زبیلو',
        parsed.data
      );
      if (!result.ok) {
        res.status(result.status).json({ ok: false, message: result.message });
        return;
      }

      let paymentUrl: string | undefined;
      const pm = String(parsed.data.paymentMethod || 'aqayepardakht');
      const isOnline = pm === 'aqayepardakht' || pm === 'zarinpal' || pm === 'behpardakht';
      if (isOnline && result.paymentStatus === 'unpaid' && (result.totalPayableToman || 0) > 0) {
        const pay = await initiateOrderPayment({
          orderId: result.orderId!,
          orderNumber: result.orderNumber!,
          userId: req.pgAuth!.sub,
          gateway: pm as PaymentGatewayId,
          callbackBaseUrl: resolveServerBaseUrl(req),
          mobile: customer?.phone || req.pgAuth!.phone,
        });
        if (pay.ok && pay.paymentUrl) {
          paymentUrl = pay.paymentUrl;
        }
      }

      res.status(201).json({
        ok: true,
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        totalAmount: result.totalPayableToman,
        paymentStatus: result.paymentStatus,
        paymentUrl,
      });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت سفارش.' });
    }
  });

  router.post('/api/store/orders/:id/cancel-pending', requirePgAuth, async (req, res) => {
    try {
      const result = await cancelPendingOrder(req.pgAuth!.sub, String(req.params.id || ''));
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در لغو سفارش.' });
    }
  });

  router.get('/api/store/orders/:id/tracking', requirePgAuth, async (req, res) => {
    try {
      const result = await getOrderTrackingForUser(req.pgAuth!.sub, String(req.params.id || ''));
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت وضعیت پیک.' });
    }
  });

  // --- Payments (Authoritative server-side amount & HMAC callbacks) ---
  router.get('/api/store/payment/aqayepardakht/status', requirePgAuth, async (req, res) => {
    const orderId = String(req.query.orderId || '').trim();
    if (!orderId) {
      res.status(400).json({ ok: false, message: 'شناسه سفارش ارسال نشده است.' });
      return;
    }
    try {
      const result = await getOrderPaymentStatus(req.pgAuth!.sub, orderId);
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در بررسی وضعیت پرداخت.' });
    }
  });

  router.post('/api/store/payment/aqayepardakht/retry', requirePgAuth, async (req, res) => {
    const parsed = retryPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'شناسه سفارش نامعتبر است.' });
      return;
    }
    try {
      const status = await getOrderPaymentStatus(req.pgAuth!.sub, parsed.data.orderId);
      if (!status.ok || !status.orderNumber) {
        res.status(status.status).json({ ok: false, message: status.message });
        return;
      }
      const orders = await listUserOrders(req.pgAuth!.sub);
      const order = orders.find((o) => o.id === parsed.data.orderId || o.orderNumber === status.orderNumber);
      if (!order) {
        res.status(404).json({ ok: false, message: 'سفارش یافت نشد.' });
        return;
      }
      const pay = await initiateOrderPayment({
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: req.pgAuth!.sub,
        gateway: parsed.data.gateway || 'aqayepardakht',
        callbackBaseUrl: resolveServerBaseUrl(req),
        mobile: req.pgAuth!.phone,
      });
      res.status(pay.status).json(pay);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ایجاد لینک پرداخت جدید.' });
    }
  });

  router.all('/api/store/payment/callback', async (req, res) => {
    const stateToken = String(req.query.state || '');
    const transId = String(req.body?.transid || req.query.transid || '');
    const authority = String(req.query.Authority || req.body?.Authority || '');
    try {
      const verify = await verifyPaymentCallback({ stateToken, transId, authority });
      const redirectUrl = resolveSafeCallbackRedirectUrl(process.env.APP_URL, {
        tab: 'orders',
        payment: verify.ok ? 'success' : 'failed',
        order: verify.orderNumber || '',
        reason: verify.reason,
      });
      res.redirect(303, redirectUrl);
    } catch {
      const redirectUrl = resolveSafeCallbackRedirectUrl(process.env.APP_URL, {
        tab: 'orders',
        payment: 'failed',
        reason: 'server_error',
      });
      res.redirect(303, redirectUrl);
    }
  });

  return router;
}
