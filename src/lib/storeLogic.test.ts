import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWooOrderPayload,
  calculateCartSummary,
  formatToman,
  isValidIranPhone,
  mapWooOrderToAppOrder,
  mapWooProductToAppProduct,
  normalizeIranPhone,
  toPersianDigits,
  type AppProduct,
  type CouponInfo,
} from './storeLogic';

const milk: AppProduct = {
  id: 101,
  wpProductId: 501,
  name: 'شیر تازه میهن',
  subtitle: '۱ لیتری',
  categoryId: 'dairy',
  categoryName: 'لبنیات',
  price: 24000,
  originalPrice: 28500,
  discountPercent: 15,
  rating: 4.8,
  reviewCount: 120,
  salesCount: 640,
  inStock: true,
  stockQuantity: 40,
  visualKey: 'milk',
  description: 'شیر تازه پاستوریزه',
  specs: {
    brand: 'میهن',
    productType: 'لبنیات',
    weight: '۱ لیتر',
    origin: 'ایران',
    expiry: '۵ روز',
    storage: 'یخچال',
  },
};

const rice: AppProduct = {
  ...milk,
  id: 102,
  wpProductId: 502,
  name: 'برنج ایرانی طارم',
  subtitle: '۲ کیلویی',
  categoryId: 'bread',
  price: 185000,
};

test('toPersianDigits and formatToman format numbers cleanly', () => {
  assert.equal(toPersianDigits('24000'), '۲۴۰۰۰');
  assert.equal(formatToman(24000), '۲۴,۰۰۰ تومان');
});

test('Iranian phone normalization and validation handle +98 and Persian digits', () => {
  assert.equal(normalizeIranPhone('۰۹۱۲ ۱۲۳ ۴۵۶۷'), '09121234567');
  assert.equal(normalizeIranPhone('+989121234567'), '09121234567');
  assert.equal(isValidIranPhone('09121234567'), true);
  assert.equal(isValidIranPhone('۰۹۱۲۱۲۳۴۵۶۷'), true);
  assert.equal(isValidIranPhone('12345'), false);
});

test('calculateCartSummary computes shipping, coupon discount, and free-shipping threshold', () => {
  const summary = calculateCartSummary(
    [
      { product: milk, quantity: 2 },
      { product: rice, quantity: 1 },
    ],
    {
      code: 'ZABILO20',
      type: 'fixed',
      amount: 20000,
      description: 'تخفیف بیست هزار تومانی',
    }
  );

  assert.equal(summary.subtotal, 233000);
  assert.equal(summary.shippingFee, 29000);
  assert.equal(summary.discountAmount, 20000);
  assert.equal(summary.totalPayable, 242000);
  assert.equal(summary.remainingForFreeShipping, 267000);
  assert.equal(summary.freeShippingProgress, 47);
});

test('calculateCartSummary grants free shipping above 500,000 Toman or with FREESHIP coupon', () => {
  const highOrder = calculateCartSummary([{ product: rice, quantity: 3 }], null);
  assert.equal(highOrder.subtotal, 555000);
  assert.equal(highOrder.shippingFee, 0);
  assert.equal(highOrder.remainingForFreeShipping, 0);
  assert.equal(highOrder.freeShippingProgress, 100);

  const freeShipCoupon: CouponInfo = {
    code: 'FREESHIP',
    type: 'free_shipping',
    amount: 0,
    description: 'ارسال رایگان',
  };
  const withCoupon = calculateCartSummary([{ product: milk, quantity: 1 }], freeShipCoupon);
  assert.equal(withCoupon.shippingFee, 0);
  assert.equal(withCoupon.totalPayable, 24000);
});

test('buildWooOrderPayload produces valid WooCommerce REST API v3 payload', () => {
  const payload = buildWooOrderPayload({
    customerName: 'احمد رضایی',
    customerPhone: '۰۹۱۲۱۲۳۴۵۶۷',
    address: {
      id: 'home',
      label: 'خانه',
      addressLine: 'خیابان مطهری، کوچه ۱۲، پلاک ۸',
      city: 'رامسر',
      postalCode: '4691712345',
    },
    deliverySlot: {
      id: 'express',
      dayLabel: 'ارسال سریع',
      timeLabel: 'تا ۲ ساعت',
      isExpress: true,
    },
    paymentMethod: 'cod',
    customerNote: 'زنگ بزنید',
    couponCode: 'ZABILO20',
    items: [{ product: milk, quantity: 2 }],
    shippingFee: 29000,
    discountAmount: 20000,
  });

  assert.equal(payload.payment_method, 'cod');
  assert.equal(payload.set_paid, false);
  assert.equal(payload.billing.phone, '09121234567');
  assert.equal(payload.line_items[0].product_id, 501);
  assert.equal(payload.line_items[0].quantity, 2);
  assert.equal(payload.coupon_lines[0].code, 'ZABILO20');
  assert.equal(payload.shipping_lines[0].total, '29000');
});

test('mapWooProductToAppProduct and mapWooOrderToAppOrder map WooCommerce objects', () => {
  const mappedProduct = mapWooProductToAppProduct({
    id: 88,
    name: 'پنیر سفید پگاه',
    regular_price: '40000',
    sale_price: '34000',
    stock_status: 'instock',
    categories: [{ id: 3, name: 'لبنیات', slug: 'dairy' }],
  });
  assert.equal(mappedProduct.price, 34000);
  assert.equal(mappedProduct.originalPrice, 40000);
  assert.equal(mappedProduct.discountPercent, 15);
  assert.equal(mappedProduct.wpProductId, 88);

  const mappedOrder = mapWooOrderToAppOrder({
    id: 9912,
    number: '548900',
    status: 'completed',
    total: '68000',
    shipping_total: '0',
    discount_total: '0',
    payment_method_title: 'پرداخت آنلاین',
    line_items: [{ product_id: 88, name: 'پنیر سفید پگاه', quantity: 2, total: '68000' }],
  });
  assert.equal(mappedOrder.wpOrderId, 9912);
  assert.equal(mappedOrder.wpSynced, true);
  assert.equal(mappedOrder.status, 'completed');
  assert.equal(mappedOrder.totalAmount, 68000);
});
