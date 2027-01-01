export interface CouponRowForCalc {
  code: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  max_discount_toman: number | null;
  min_order_toman: number;
  usage_limit: number | null;
  usage_count: number;
  user_id: string | null;
  starts_at: Date | string | null;
  expires_at: Date | string | null;
  is_active: boolean;
}

export interface AuthoritativeLineItem {
  productId: string;
  sku: string;
  title: string;
  unitPriceToman: number;
  quantity: number;
  totalToman: number;
  imageUrl: string;
}

export interface PricingRuleInput {
  standardDeliveryFee: number;
  expressDeliveryFee: number;
  freeShippingThreshold: number;
}

export interface OrderPricingResult {
  subtotalToman: number;
  discountToman: number;
  deliveryFeeToman: number;
  walletUsedToman: number;
  totalPayableToman: number;
}

export function evaluateCouponRule(
  coupon: CouponRowForCalc | null,
  subtotalToman: number,
  userId?: string | null,
  nowMs = Date.now()
): { valid: boolean; discountToman: number; message: string } {
  if (!coupon || !coupon.is_active) {
    return { valid: false, discountToman: 0, message: 'کد تخفیف معتبر نیست یا غیرفعال شده است.' };
  }
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > nowMs) {
    return { valid: false, discountToman: 0, message: 'زمان استفاده از این کد تخفیف هنوز شروع نشده است.' };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= nowMs) {
    return { valid: false, discountToman: 0, message: 'اعتبار این کد تخفیف به پایان رسیده است.' };
  }
  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
    return { valid: false, discountToman: 0, message: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' };
  }
  if (coupon.user_id && coupon.user_id !== userId) {
    return { valid: false, discountToman: 0, message: 'این کد تخفیف اختصاصی حساب کاربری دیگری است.' };
  }
  const safeSubtotal = Math.max(0, Math.trunc(subtotalToman));
  const minOrder = Math.max(0, Math.trunc(coupon.min_order_toman || 0));
  if (safeSubtotal < minOrder) {
    return {
      valid: false,
      discountToman: 0,
      message: `حداقل مبلغ خرید برای این کد ${minOrder.toLocaleString('fa-IR')} تومان است.`,
    };
  }

  let rawDiscount = 0;
  if (coupon.discount_type === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(coupon.discount_value || 0)));
    rawDiscount = Math.floor((safeSubtotal * pct) / 100);
    if (coupon.max_discount_toman !== null && coupon.max_discount_toman > 0) {
      rawDiscount = Math.min(rawDiscount, Math.trunc(coupon.max_discount_toman));
    }
  } else {
    rawDiscount = Math.max(0, Math.trunc(coupon.discount_value || 0));
  }

  const discountToman = Math.min(safeSubtotal, rawDiscount);
  return {
    valid: true,
    discountToman,
    message: 'کد تخفیف با موفقیت اعمال شد.',
  };
}

export function computeAuthoritativeOrderTotals(params: {
  items: AuthoritativeLineItem[];
  shippingMethod: string;
  rules: PricingRuleInput;
  discountToman: number;
  walletBalanceToman: number;
  requestedWalletUseToman?: number;
  useWallet?: boolean;
}): OrderPricingResult {
  const subtotalToman = params.items.reduce(
    (sum, item) => sum + Math.max(0, Math.trunc(item.unitPriceToman)) * Math.max(0, Math.trunc(item.quantity)),
    0
  );
  const discountToman = Math.min(subtotalToman, Math.max(0, Math.trunc(params.discountToman || 0)));
  const afterDiscount = subtotalToman - discountToman;

  const isExpress = params.shippingMethod === 'express';
  const freeThreshold = Math.max(0, Math.trunc(params.rules.freeShippingThreshold || 0));
  const qualifiesFree = !isExpress && freeThreshold > 0 && afterDiscount >= freeThreshold;
  const deliveryFeeToman = qualifiesFree
    ? 0
    : Math.max(
        0,
        Math.trunc(isExpress ? params.rules.expressDeliveryFee : params.rules.standardDeliveryFee)
      );

  const payableBeforeWallet = afterDiscount + deliveryFeeToman;
  const availableWallet = Math.max(0, Math.trunc(params.walletBalanceToman || 0));
  let walletUsedToman = 0;
  if (params.useWallet || (params.requestedWalletUseToman && params.requestedWalletUseToman > 0)) {
    const cap =
      typeof params.requestedWalletUseToman === 'number' && params.requestedWalletUseToman > 0
        ? Math.min(availableWallet, Math.trunc(params.requestedWalletUseToman))
        : availableWallet;
    walletUsedToman = Math.min(payableBeforeWallet, cap);
  }

  return {
    subtotalToman,
    discountToman,
    deliveryFeeToman,
    walletUsedToman,
    totalPayableToman: Math.max(0, payableBeforeWallet - walletUsedToman),
  };
}
