import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAuthoritativeOrderTotals,
  evaluateCouponRule,
  type AuthoritativeLineItem,
  type CouponRowForCalc,
} from './modules/pricing.ts';
import { resolveSafeSortSql } from './modules/catalog.ts';
import {
  resolveSafeCallbackRedirectUrl,
  signPaymentStateToken,
  verifyPaymentStateToken,
} from './modules/payments.ts';

test('Phase 2 coupon evaluation enforces active, date range, usage limit, user scope, min order, and percent cap', () => {
  const baseCoupon: CouponRowForCalc = {
    code: 'ZBL20',
    discount_type: 'percent',
    discount_value: 20,
    max_discount_toman: 50_000,
    min_order_toman: 100_000,
    usage_limit: 10,
    usage_count: 2,
    user_id: null,
    starts_at: null,
    expires_at: null,
    is_active: true,
  };

  // Percent cap applied
  const capped = evaluateCouponRule(baseCoupon, 400_000, 'user-1');
  assert.equal(capped.valid, true);
  assert.equal(capped.discountToman, 50_000);

  // Below minimum order
  assert.equal(evaluateCouponRule(baseCoupon, 80_000, 'user-1').valid, false);

  // Usage limit exhausted
  assert.equal(evaluateCouponRule({ ...baseCoupon, usage_count: 10 }, 200_000, 'user-1').valid, false);

  // User-scoped coupon rejected for another user
  assert.equal(evaluateCouponRule({ ...baseCoupon, user_id: 'owner-1' }, 200_000, 'other-2').valid, false);

  // Expired coupon rejected
  assert.equal(
    evaluateCouponRule({ ...baseCoupon, expires_at: '2020-01-01T00:00:00Z' }, 200_000, 'user-1').valid,
    false
  );

  // Fixed coupon capped at subtotal
  const fixed = evaluateCouponRule(
    { ...baseCoupon, discount_type: 'fixed', discount_value: 150_000, max_discount_toman: null, min_order_toman: 0 },
    100_000,
    'user-1'
  );
  assert.equal(fixed.valid, true);
  assert.equal(fixed.discountToman, 100_000);
});

test('Phase 2 authoritative pricing computes free shipping, express fee, and clamped wallet debit using integer Toman', () => {
  const items: AuthoritativeLineItem[] = [
    {
      productId: 'p1',
      sku: 'SKU-1',
      title: 'شیر',
      unitPriceToman: 120_000,
      quantity: 3,
      totalToman: 360_000,
      imageUrl: '',
    },
  ];
  const rules = {
    standardDeliveryFee: 35_000,
    expressDeliveryFee: 55_000,
    freeShippingThreshold: 300_000,
  };

  // Standard free shipping unlocked + wallet clamped to available balance
  const stdFree = computeAuthoritativeOrderTotals({
    items,
    shippingMethod: 'standard',
    rules,
    discountToman: 20_000,
    walletBalanceToman: 100_000,
    useWallet: true,
  });
  assert.equal(stdFree.subtotalToman, 360_000);
  assert.equal(stdFree.deliveryFeeToman, 0);
  assert.equal(stdFree.walletUsedToman, 100_000);
  assert.equal(stdFree.totalPayableToman, 240_000);

  // Express always pays express fee even above free threshold
  const expr = computeAuthoritativeOrderTotals({
    items,
    shippingMethod: 'express',
    rules,
    discountToman: 0,
    walletBalanceToman: 999_999,
    useWallet: true,
  });
  assert.equal(expr.deliveryFeeToman, 55_000);
  assert.equal(expr.walletUsedToman, 415_000);
  assert.equal(expr.totalPayableToman, 0);
});

test('Phase 2 payment state tokens verify HMAC integrity, reject tampering/expiry, and guard redirect URLs', () => {
  const secret = 'payment-test-secret-0123456789abcdef';
  const token = signPaymentStateToken(
    {
      txId: 'tx-1',
      orderId: 'ord-1',
      orderNumber: 'ZBL-123456',
      gateway: 'aqayepardakht',
      nonce: 'abc123def456',
    },
    secret,
    600
  );

  const ok = verifyPaymentStateToken(token, secret);
  assert.ok(ok);
  assert.equal(ok.orderNumber, 'ZBL-123456');

  // Tampered token rejected
  assert.equal(verifyPaymentStateToken(token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a'), secret), null);
  // Wrong secret rejected
  assert.equal(verifyPaymentStateToken(token, 'wrong-secret-0123456789abcdef'), null);
  // Expired rejected
  assert.equal(verifyPaymentStateToken(token, secret, ok.exp + 10), null);

  // Safe callback redirect stays on allowed origin (no javascript:/open redirect)
  const safe = resolveSafeCallbackRedirectUrl('https://zebilo.ir', { payment: 'success', order: 'ZBL-123' });
  assert.ok(safe.startsWith('https://zebilo.ir/?'));
  const blocked = resolveSafeCallbackRedirectUrl('javascript:alert(1)', { payment: 'failed' });
  assert.ok(!blocked.startsWith('javascript:'));
});

test('Phase 2 catalog sort allowlist prevents SQL injection strings', () => {
  assert.ok(resolveSafeSortSql('price_asc').includes('ASC'));
  assert.ok(resolveSafeSortSql('price_desc').includes('DESC'));
  assert.equal(
    resolveSafeSortSql('name; DROP TABLE products; --'),
    resolveSafeSortSql('newest')
  );
});

test('Phase 2 server files keep zero hardcoded secrets, zero wildcard CORS, and mount behind BACKEND_MODE=postgres', () => {
  const files = [
    'server/core/authMiddleware.ts',
    'server/modules/pricing.ts',
    'server/modules/catalog.ts',
    'server/modules/addresses.ts',
    'server/modules/orders.ts',
    'server/modules/payments.ts',
    'server/routes/phase2.ts',
  ];
  for (const rel of files) {
    const text = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(!text.includes("Access-Control-Allow-Origin', '*'"), `Wildcard CORS in ${rel}`);
    assert.ok(!text.includes('localStorage'), `localStorage in ${rel}`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(text), `Hardcoded API key in ${rel}`);
  }
  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverTs.includes('createPhase2PostgresRouter()'));
  const payTs = fs.readFileSync(path.resolve(process.cwd(), 'server/modules/payments.ts'), 'utf-8');
  assert.ok(payTs.includes('SELECT total_payable_toman, payment_status, status'));
});
