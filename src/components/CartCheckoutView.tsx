import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
  ShoppingBasket,
  Snowflake,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateCartSummary,
  computeWalletSplit,
  computeAvailableDeliverySlots,
  formatNumericFa,
  formatToman,
  toPersianDigits,
  type AppOrder,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type PaymentMethodId,
  type ShippingMethodId,
  type ZabiloRemoteConfig,
} from '../lib/storeLogic';
import { createStoreOrder, validateCoupon } from '../lib/zabiloApi';
import { AddressMapPicker } from './AddressMapPicker';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface CartCheckoutViewProps {
  items: CartItem[];
  addresses: DeliveryAddress[];
  remoteConfig: ZabiloRemoteConfig;
  appliedCoupon: CouponInfo | null;
  customerName: string;
  customerPhone: string;
  walletBalance: number;
  initialStep?: 'cart' | 'checkout';
  onBack: () => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onApplyCoupon: (coupon: CouponInfo | null) => void;
  onAddAddress: (addr: DeliveryAddress) => void;
  onOrderCreated: (order: AppOrder, newWalletBalance?: number) => void;
  onAddMoreProducts: () => void;
  onGoToOrders: () => void;
}

export const CartCheckoutView: React.FC<CartCheckoutViewProps> = ({
  items,
  addresses,
  remoteConfig,
  appliedCoupon,
  customerName,
  customerPhone,
  walletBalance,
  initialStep = 'cart',
  onBack,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onApplyCoupon,
  onAddAddress,
  onOrderCreated,
  onAddMoreProducts,
  onGoToOrders,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>(initialStep);
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || ''
  );

  const initialShippingMethod = useMemo(
    () =>
      computeAvailableDeliverySlots(items, 'express', remoteConfig.delivery)
        .recommendedShippingMethod,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [shippingMethod, setShippingMethod] =
    useState<ShippingMethodId>(initialShippingMethod);

  const deliveryEval = useMemo(
    () => computeAvailableDeliverySlots(items, shippingMethod, remoteConfig.delivery),
    [items, shippingMethod, remoteConfig.delivery]
  );

  useEffect(() => {
    const selectedMethodObj = deliveryEval.methods.find((m) => m.id === shippingMethod);
    if (selectedMethodObj && !selectedMethodObj.available) {
      setShippingMethod(deliveryEval.recommendedShippingMethod);
    }
  }, [deliveryEval.methods, deliveryEval.recommendedShippingMethod, shippingMethod]);

  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    () =>
      deliveryEval.slots.find((s) => s.available)?.id ||
      deliveryEval.slots[0]?.id ||
      ''
  );

  useEffect(() => {
    const current = deliveryEval.slots.find((s) => s.id === selectedSlotId);
    if (!current || !current.available) {
      const firstAvailable = deliveryEval.slots.find((s) => s.available);
      if (firstAvailable) {
        setSelectedSlotId(firstAvailable.id);
      }
    }
  }, [deliveryEval.slots, selectedSlotId]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('online');
  const [useWallet, setUseWallet] = useState(false);
  const [orderNote, setOrderNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<AppOrder | null>(null);

  const [newAddressOpen, setNewAddressOpen] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrCoords, setNewAddrCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [newAddrError, setNewAddrError] = useState('');

  const activeSlot =
    deliveryEval.slots.find((s) => s.id === selectedSlotId && s.available) ||
    deliveryEval.slots.find((s) => s.available) ||
    deliveryEval.slots[0];
  const activeAddress =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0];

  const expressExtraFee =
    shippingMethod === 'express' ? remoteConfig.delivery.expressDeliveryFee : 0;

  const summary = calculateCartSummary(
    items,
    appliedCoupon,
    (activeSlot?.extraFee ?? 0) + expressExtraFee,
    {
      freeShippingThreshold: remoteConfig.delivery.freeShippingThreshold,
      standardDeliveryFee: remoteConfig.delivery.standardDeliveryFee,
    }
  );

  const walletSplit = computeWalletSplit(walletBalance, summary.totalPayable, useWallet);

  useEffect(() => {
    if (activeAddress && submitError) {
      setSubmitError('');
    }
  }, [activeAddress, submitError]);

  useEffect(() => {
    if (walletBalance <= 0 && useWallet) {
      setUseWallet(false);
    }
  }, [walletBalance, useWallet]);

  useEffect(() => {
    if (paymentMethod === 'wallet' && !walletSplit.coveredByWalletFull) {
      setPaymentMethod('cod');
    }
  }, [paymentMethod, walletSplit.coveredByWalletFull]);

  useEffect(() => {
    const handleCloseOverlay = (ev: Event) => {
      if (newAddressOpen) {
        ev.preventDefault();
        setNewAddressOpen(false);
        return;
      }
      if (step === 'checkout' && initialStep === 'cart') {
        ev.preventDefault();
        setStep('cart');
      }
    };
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    return () => window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
  }, [initialStep, newAddressOpen, step]);

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) return;
    try {
      const data = await validateCoupon(couponCodeInput.trim());
      if (!data.ok || !data.coupon) {
        setCouponMessage({ ok: false, text: data.message || 'کد تخفیف معتبر نیست.' });
        return;
      }
      onApplyCoupon(data.coupon);
      setCouponMessage({ ok: true, text: data.coupon.description });
      setCouponCodeInput('');
    } catch {
      setCouponMessage({ ok: false, text: 'خطا در بررسی کد تخفیف.' });
    }
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddrLine.trim()) {
      setNewAddrError('لطفاً نشانی پستی یا آدرس دقیق تحویل را وارد کنید.');
      return;
    }
    const addr: DeliveryAddress = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel.trim() || 'آدرس من',
      addressLine: newAddrLine.trim(),
      city: newAddrCity.trim() || 'ایران',
      isDefault: addresses.length === 0,
      ...(newAddrCoords
        ? { lat: newAddrCoords.lat, lng: newAddrCoords.lng }
        : {}),
    };
    onAddAddress(addr);
    setSelectedAddressId(addr.id);
    setNewAddrLabel('');
    setNewAddrCity('');
    setNewAddrLine('');
    setNewAddrCoords(null);
    setNewAddrError('');
    setSubmitError('');
    setNewAddressOpen(false);
  };

  const handleSubmitOrder = async () => {
    if (items.length === 0) return;
    if (!activeAddress) {
      setSubmitError('لطفاً ابتدا یک آدرس تحویل اضافه و انتخاب کنید.');
      setNewAddressOpen(true);
      return;
    }
    if (!activeSlot) {
      setSubmitError('لطفاً بازه زمانی تحویل را انتخاب کنید.');
      return;
    }
    setIsSubmitting(true);
    setSubmitError('');

    const submittedMethod: PaymentMethodId = walletSplit.coveredByWalletFull
      ? 'wallet'
      : paymentMethod === 'cod'
        ? 'cod'
        : 'online';

    try {
      const data = await createStoreOrder({
        customerName,
        customerPhone,
        address: activeAddress,
        deliverySlot: activeSlot,
        shippingMethod,
        paymentMethod: submittedMethod,
        useWallet,
        customerNote: orderNote.trim() || undefined,
        couponCode: appliedCoupon?.code,
        items,
      });
      if (!data.ok || !data.order) {
        setSubmitError(data.message || 'خطا در ثبت سفارش');
        setIsSubmitting(false);
        return;
      }

      setCreatedOrder(data.order);
      onOrderCreated(data.order, data.walletBalance);
      onClearCart();
      setStep('confirmed');
    } catch {
      setSubmitError('ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت خود را بررسی و دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 4: Order Confirmation View
  if (step === 'confirmed' && createdOrder) {
    return (
      <div className="max-w-lg mx-auto py-8 space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            سفارش شما با موفقیت ثبت شد!
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-6">
            شماره سفارش:{' '}
            <strong className="text-[#0F7B33] tabular-nums">
              #{toPersianDigits(createdOrder.orderNumber)}
            </strong>
          </p>

          <div
            className={`rounded-2xl p-3.5 text-xs leading-6 ${
              createdOrder.wpSynced
                ? 'bg-[#EBF7EE] text-[#114222]'
                : 'bg-amber-50 text-amber-900'
            }`}
          >
            {createdOrder.wpSynced ? (
              <p>
                سفارش با کد پیگیری{' '}
                <strong className="tabular-nums">
                  #{toPersianDigits(createdOrder.wpOrderId ?? createdOrder.orderNumber)}
                </strong>{' '}
                با موفقیت در زبیلو ثبت شد و در حال آماده‌سازی است.
              </p>
            ) : (
              <p>
                سفارش به‌صورت موقت ثبت شد و بلافاصله پس از اتصال به زبیلو نهایی می‌شود.
              </p>
            )}
          </div>

          <div className="bg-[#F7FAF8] rounded-2xl p-4 text-xs space-y-2 text-right">
            <div className="flex justify-between">
              <span className="text-slate-500">تحویل در آدرس</span>
              <span className="font-bold text-slate-800">{createdOrder.addressLabel}</span>
            </div>
            {createdOrder.deliveryMapUrl && (
              <div className="flex justify-between">
                <span className="text-slate-500">موقعیت نقشه</span>
                <span className="font-bold text-[#0F7B33]">ثبت شده برای پیک</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">بازه زمانی ارسال</span>
              <span className="font-bold text-slate-800">
                {createdOrder.deliveryWindowLabel}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 shrink-0">روش پرداخت</span>
              <span className="font-bold text-slate-800 text-left">
                {createdOrder.paymentMethodTitle}
              </span>
            </div>
            {typeof createdOrder.walletUsed === 'number' && createdOrder.walletUsed > 0 && (
              <div className="flex justify-between text-[#0F7B33]">
                <span>کسر از کیف پول زبیلو</span>
                <span className="font-bold tabular-nums">
                  - {formatToman(createdOrder.walletUsed)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200">
              <span className="font-bold text-slate-700">
                {typeof createdOrder.walletUsed === 'number' && createdOrder.walletUsed > 0
                  ? 'مبلغ باقی‌مانده قابل پرداخت'
                  : 'مبلغ کل'}
              </span>
              <span className="font-extrabold text-[#0F7B33] tabular-nums">
                {formatToman(createdOrder.totalAmount)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToOrders}
              className="h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26]"
            >
              پیگیری سفارش
            </button>
            <button
              type="button"
              onClick={onAddMoreProducts}
              className="h-12 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] text-sm font-bold hover:bg-[#E1F1E5]"
            >
              بازگشت به خانه
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step === 'checkout' ? setStep('cart') : onBack())}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-[#0F7B33]"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
            {step === 'cart' ? 'زنبیل خرید' : 'تسویه حساب'}
          </h1>
          <p className="text-xs text-slate-500 tabular-nums">
            {step === 'cart'
              ? `${toPersianDigits(summary.itemCount)} محصول در سبد شما`
              : 'اطلاعات سفارش و پرداخت خود را تکمیل کنید'}
          </p>
        </div>

        <ZabiloBasketBadgeIcon count={summary.totalUnits} />
      </header>

      {/* Checkout 4-Step Progress Bar */}
      {step === 'checkout' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { n: '۱', label: 'زنبیل خرید', active: true },
              { n: '۲', label: 'اطلاعات ارسال', active: true },
              { n: '۳', label: 'پرداخت', active: true },
              { n: '۴', label: 'تایید سفارش', active: false },
            ].map((st, idx) => (
              <div key={st.n} className="flex flex-col items-center gap-1">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ${
                    idx === 1
                      ? 'bg-[#E9F5EC] text-[#0F7B33] ring-2 ring-[#0F7B33]'
                      : st.active
                        ? 'bg-[#0F7B33] text-white'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {idx === 0 ? <ShoppingBasket className="w-4 h-4" /> : st.n}
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    st.active ? 'text-[#0F7B33]' : 'text-slate-400'
                  }`}
                >
                  {st.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center mx-auto">
            <ShoppingBasket className="w-8 h-8" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">
            زنبیل خرید شما خالی است
          </h2>
          <p className="text-xs text-slate-500">
            برای ثبت سفارش، محصولات تازه را از فروشگاه به زنبیل خود اضافه کنید.
          </p>
          <button
            type="button"
            onClick={onAddMoreProducts}
            className="px-6 py-3 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26]"
          >
            مشاهده محصولات فروشگاه
          </button>
        </div>
      ) : step === 'cart' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cart Items Column */}
          <div className="lg:col-span-7 space-y-3">
            {/* Free Shipping Progress */}
            <div className="rounded-2xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 flex items-center justify-between gap-3">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#114222]">
                  <Truck className="w-4 h-4 text-[#0F7B33] shrink-0" />
                  <span>
                    ارسال رایگان برای خرید بالای{' '}
                    {formatToman(remoteConfig.delivery.freeShippingThreshold)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  {summary.remainingForFreeShipping === 0
                    ? 'تبریک! ارسال این سفارش برای شما رایگان است.'
                    : `برای رسیدن به ارسال رایگان ${formatToman(
                        summary.remainingForFreeShipping
                      )} دیگر خرید کنید.`}
                </p>
                <div className="h-2 rounded-full bg-white overflow-hidden">
                  <div
                    className="h-full bg-[#0F7B33] rounded-full transition-all"
                    style={{ width: `${summary.freeShippingProgress}%` }}
                  />
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#CBE5D2] px-3 py-2 text-center shrink-0">
                <p className="text-sm font-black text-[#0F7B33] tabular-nums">
                  {formatNumericFa(summary.remainingForFreeShipping)}
                </p>
                <p className="text-[10px] text-slate-500">تومان باقی مانده</p>
              </div>
            </div>

            {/* Item Rows */}
            <div className="space-y-2.5">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-[#FAFDFB] border border-slate-100 shrink-0 flex items-center justify-center overflow-hidden">
                      <ProductVisual
                        image={product.image}
                        visualKey={product.visualKey}
                        name={product.name}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {product.name}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {toPersianDigits(quantity)} عدد ·{' '}
                        <span className="text-[#0F7B33] font-semibold">موجود</span>
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        (هر عدد {formatToman(product.price)})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <div className="h-9 px-1 rounded-xl bg-[#F4F9F5] border border-[#D4EAD9] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label={`افزایش ${product.name}`}
                          className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                          {toPersianDigits(quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          aria-label={`کاهش ${product.name}`}
                          className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`حذف ${product.name}`}
                        className="w-9 h-9 rounded-xl bg-slate-50 text-slate-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm font-extrabold text-[#0F7B33] tabular-nums">
                      {formatToman(product.price * quantity)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onAddMoreProducts}
              className="w-full h-11 rounded-2xl border-2 border-dashed border-[#A7D3B4] bg-[#F7FBF8] text-xs font-bold text-[#0F7B33] hover:bg-[#EFF7F1]"
            >
              + افزودن محصول بیشتر
            </button>
          </div>

          {/* Coupon & Summary Column */}
          <div className="lg:col-span-5 space-y-3">
            {/* Coupon Card */}
            <div className="bg-[#EBF7EE] border border-[#D4EAD9] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Tag className="w-5 h-5 text-[#0F7B33]" />
                  <div>
                    <p className="text-xs font-extrabold text-[#114222]">
                      کد تخفیف دارید؟
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {appliedCoupon
                        ? `کد ${appliedCoupon.code} اعمال شد`
                        : 'کد تخفیف خود را وارد کنید'}
                    </p>
                  </div>
                </div>

                {appliedCoupon ? (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon(null);
                      setCouponMessage(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white text-rose-600 text-xs font-bold border border-rose-200"
                  >
                    حذف کد
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCouponOpen((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-white text-[#0F7B33] text-xs font-bold border border-[#CBE5D2]"
                  >
                    افزودن کد تخفیف
                  </button>
                )}
              </div>

              {couponOpen && !appliedCoupon && (
                <form onSubmit={handleValidateCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value)}
                    placeholder="کد تخفیف"
                    className="flex-1 h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs uppercase focus:outline-none focus:border-[#0F7B33]"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-xl bg-[#0F7B33] text-white text-xs font-bold"
                  >
                    اعمال
                  </button>
                </form>
              )}

              {couponMessage && (
                <p
                  className={`text-xs font-medium ${
                    couponMessage.ok ? 'text-[#0F7B33]' : 'text-rose-600'
                  }`}
                >
                  {couponMessage.text}
                </p>
              )}
            </div>

            {/* Summary */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">خلاصه سفارش</h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>جمع جزئیات ({toPersianDigits(summary.itemCount)} کالا)</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatToman(summary.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>هزینه ارسال</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {summary.shippingFee === 0
                      ? 'رایگان'
                      : formatToman(summary.shippingFee)}
                  </span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-100 flex justify-between text-sm">
                  <span className="font-extrabold text-slate-900">مبلغ قابل پرداخت</span>
                  <span className="font-black text-[#0F7B33] tabular-nums">
                    {formatToman(summary.totalPayable)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26]"
                >
                  <span>ادامه و ثبت سفارش</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="h-12 rounded-2xl bg-slate-100 text-slate-700 text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>پاک کردن سبد</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Checkout Form */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {/* Delivery Address */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <MapPin className="w-4 h-4 text-[#0F7B33]" />
                  <span>آدرس ارسال</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {addresses.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-2xl bg-slate-50 p-3 text-center">
                    هنوز آدرسی ثبت نشده است. لطفاً یک آدرس جدید اضافه کنید.
                  </p>
                ) : (
                addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setSelectedAddressId(addr.id);
                        setSubmitError('');
                      }}
                      className={`w-full text-right rounded-2xl border p-3.5 flex items-start justify-between gap-3 transition ${
                        selected
                          ? 'border-[#0F7B33] bg-[#F5FBF6]'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">
                            {addr.label}
                          </span>
                          {addr.isDefault && (
                            <span className="text-xs font-semibold text-[#0F7B33]">
                              (پیش‌فرض)
                            </span>
                          )}
                          {typeof addr.lat === 'number' &&
                            typeof addr.lng === 'number' && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0F7B33]">
                                <MapPin className="w-3 h-3" />
                                <span>دارای موقعیت نقشه</span>
                              </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-600 leading-5">
                          {addr.city ? `${addr.city}، ` : ''}{addr.addressLine}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                          selected ? 'border-[#0F7B33]' : 'border-slate-300'
                        }`}
                      >
                        {selected && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#0F7B33]" />
                        )}
                      </span>
                    </button>
                  );
                })
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setNewAddrError('');
                  setSubmitError('');
                  setNewAddressOpen(true);
                }}
                className="w-full h-11 rounded-2xl border-2 border-dashed border-[#A7D3B4] bg-[#F7FBF8] text-xs font-bold text-[#0F7B33]"
              >
                + افزودن آدرس جدید
              </button>
            </div>

            {/* Shipping Method & Managed Delivery Time */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <Truck className="w-4 h-4 text-[#0F7B33]" />
                    <span>روش ارسال</span>
                  </div>
                  {deliveryEval.hasColdChainItems && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg">
                      <Snowflake className="w-3.5 h-3.5" />
                      <span>شامل اقلام یخچالی</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {deliveryEval.methods.map((method) => {
                    const selected = shippingMethod === method.id;
                    const isRecommended =
                      deliveryEval.recommendedShippingMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        disabled={!method.available}
                        onClick={() => setShippingMethod(method.id)}
                        className={`text-right rounded-2xl border p-3 transition relative ${
                          !method.available
                            ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                            : selected
                              ? 'border-[#0F7B33] bg-[#EFF7F1]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-slate-900">
                            {method.title}
                          </span>
                          {isRecommended && method.available && (
                            <span className="text-[10px] font-bold text-[#0F7B33]">
                              پیشنهادی
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-4">
                          {!method.available && method.disabledReason
                            ? method.disabledReason
                            : method.subtitle}
                        </p>
                        {method.available && (
                          <p className="text-[11px] font-bold text-[#0F7B33] mt-1.5 tabular-nums">
                            {method.extraFee > 0
                              ? `+ ${formatToman(method.extraFee)}`
                              : 'تعرفه پایه'}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Clock className="w-4 h-4 text-[#0F7B33]" />
                  <span>بازه زمانی تحویل</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {deliveryEval.slots.map((slot) => {
                    const selected = slot.id === activeSlot?.id && slot.available;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`relative rounded-2xl border p-3 text-center transition ${
                          !slot.available
                            ? 'border-slate-200 bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed'
                            : selected
                              ? 'border-[#0F7B33] bg-[#EFF7F1] text-[#0F7B33]'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{slot.dayLabel}</p>
                        <p className="text-[11px] mt-0.5 tabular-nums">{slot.timeLabel}</p>
                        {!slot.available && slot.disabledReason && (
                          <p className="text-[10px] text-rose-500 mt-1 leading-3">
                            {slot.disabledReason}
                          </p>
                        )}
                        {selected && (
                          <span className="absolute -bottom-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0F7B33] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-[#F2F8F4] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#0F7B33]">مدیریت هوشمند زمان تحویل</p>
                  <p className="text-slate-600 leading-5">{deliveryEval.ruleNotice}</p>
                </div>
                <Truck className="w-6 h-6 text-[#0F7B33] shrink-0" />
              </div>
            </div>

            {/* Order Note */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2.5">
              <label
                htmlFor="checkout-note"
                className="flex items-center gap-2 text-sm font-extrabold text-slate-900"
              >
                <MessageSquare className="w-4 h-4 text-[#0F7B33]" />
                <span>یادداشت سفارش (اختیاری)</span>
              </label>
              <input
                id="checkout-note"
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="مثلاً: زنگ بزنید، درب ساختمان قفل است..."
                className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
              />
            </div>
          </div>

          {/* Payment & Summary Column */}
          <div className="lg:col-span-5 space-y-4">
            {/* Order Summary */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">خلاصه سفارش</h2>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>جمع جزئیات ({toPersianDigits(summary.itemCount)} کالا)</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatToman(summary.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>هزینه ارسال</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {summary.shippingFee === 0
                      ? 'رایگان'
                      : formatToman(summary.shippingFee)}
                  </span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.discountAmount)}
                    </span>
                  </div>
                )}
                {walletSplit.walletUsed > 0 && (
                  <div className="flex justify-between text-[#0F7B33]">
                    <span>کسر از کیف پول زبیلو</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(walletSplit.walletUsed)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 flex justify-between text-sm">
                  <span className="font-extrabold text-slate-900">
                    {walletSplit.walletUsed > 0 ? 'مبلغ باقی‌مانده قابل پرداخت' : 'مبلغ قابل پرداخت'}
                  </span>
                  <span className="font-black text-[#0F7B33] tabular-nums">
                    {formatToman(walletSplit.remainingPayable)}
                  </span>
                </div>
              </div>
            </div>

            {/* Wallet Deduction + Remainder Payment Method */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">روش پرداخت</h2>

              {walletBalance > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={useWallet}
                  data-testid="checkout-wallet-toggle"
                  onClick={() => setUseWallet((prev) => !prev)}
                  className={`w-full text-right rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition ${
                    useWallet
                      ? 'border-[#0F7B33] bg-[#EFF7F1]'
                      : 'border-emerald-200/80 bg-[#F7FBF8] hover:border-[#0F7B33]/60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-emerald-100 text-[#0F7B33] flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-slate-900">
                        استفاده از موجودی کیف پول زبیلو
                      </p>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        موجودی شما: <strong className="text-[#0F7B33]">{formatToman(walletBalance)}</strong>
                      </p>
                      {useWallet ? (
                        <p className="text-[11px] font-bold text-[#0F7B33] tabular-nums pt-0.5">
                          {walletSplit.coveredByWalletFull
                            ? `کل مبلغ (${formatToman(walletSplit.walletUsed)}) از کیف پول پرداخت می‌شود.`
                            : `${formatToman(walletSplit.walletUsed)} از کیف پول کسر و مابقی (${formatToman(
                                walletSplit.remainingPayable
                              )}) پرداخت می‌شود.`}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 pt-0.5">
                          برای کسر خودکار از مبلغ سبد خرید فعال کنید (مابقی نقدی یا آنلاین)
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition shrink-0 ${
                      useWallet ? 'bg-[#0F7B33] justify-start' : 'bg-slate-300 justify-end'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              )}

              {walletSplit.coveredByWalletFull ? (
                <div className="rounded-2xl bg-[#EBF7EE] border border-[#CBE5D2] p-3 text-xs font-bold text-[#114222] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <span>کل سفارش با موجودی کیف پول تسویه می‌شود</span>
                  <span className="tabular-nums text-[11px] text-[#0F7B33] shrink-0">
                    مبلغ نقدی/آنلاین: ۰ تومان
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {walletSplit.walletUsed > 0 && (
                    <p className="text-[11px] font-bold text-slate-600 pt-1">
                      روش پرداخت مبلغ باقی‌مانده ({formatToman(walletSplit.remainingPayable)}):
                    </p>
                  )}
                  {[
                    {
                      id: 'cod' as PaymentMethodId,
                      title:
                        walletSplit.walletUsed > 0
                          ? 'پرداخت نقدی / درب منزل (مابقی مبلغ)'
                          : 'پرداخت درب منزل',
                      sub:
                        walletSplit.walletUsed > 0
                          ? `مبلغ ${formatToman(
                              walletSplit.remainingPayable
                            )} را زمان تحویل نقدی یا با کارتخوان بپردازید`
                          : 'در زمان تحویل وجه یا کارتخوان پرداخت کنید',
                      icon: Banknote,
                    },
                    {
                      id: 'online' as PaymentMethodId,
                      title:
                        walletSplit.walletUsed > 0
                          ? 'پرداخت آنلاین (مابقی مبلغ)'
                          : 'پرداخت آنلاین',
                      sub:
                        walletSplit.walletUsed > 0
                          ? `پرداخت آنلاین مبلغ ${formatToman(
                              walletSplit.remainingPayable
                            )} با کارت بانکی`
                          : 'کلیه کارت‌های بانکی شتاب',
                      icon: CreditCard,
                    },
                  ].map((method) => {
                    const selected = paymentMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setPaymentMethod(method.id)}
                        className={`w-full text-right rounded-2xl border p-3 flex items-center justify-between gap-3 transition ${
                          selected
                            ? 'border-[#0F7B33] bg-[#F5FBF6]'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <method.icon className="w-5 h-5 text-[#0F7B33] shrink-0" />
                          <div>
                            <p className="text-xs font-bold text-slate-900">{method.title}</p>
                            <p className="text-[11px] text-slate-500">{method.sub}</p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#0F7B33]' : 'border-slate-300'
                          }`}
                        >
                          {selected && (
                            <span className="w-2.5 h-2.5 rounded-full bg-[#0F7B33]" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {submitError && (
              <p className="text-xs text-rose-600 font-semibold text-center">
                {submitError}
              </p>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmitOrder}
              className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:bg-[#0A5F26] disabled:opacity-60 transition"
            >
              <span>
                {isSubmitting
                  ? 'در حال ثبت سفارش...'
                  : walletSplit.coveredByWalletFull
                    ? 'ثبت سفارش و پرداخت کامل با کیف پول'
                    : walletSplit.walletUsed > 0
                      ? `ثبت سفارش · ${formatToman(walletSplit.remainingPayable)}`
                      : 'ثبت سفارش و پرداخت'}
              </span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add Address Modal with Interactive Map */}
      {newAddressOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="افزودن آدرس جدید"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-3.5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-extrabold text-slate-900">
                افزودن آدرس جدید و موقعیت نقشه
              </h3>
              <button
                type="button"
                aria-label="بستن پنجره افزودن آدرس"
                onClick={() => setNewAddressOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newAddrLabel}
                  onChange={(e) => {
                    setNewAddrLabel(e.target.value);
                    setNewAddrError('');
                  }}
                  placeholder="عنوان (مثلاً منزل)"
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
                />
                <input
                  type="text"
                  value={newAddrCity}
                  onChange={(e) => {
                    setNewAddrCity(e.target.value);
                    setNewAddrError('');
                  }}
                  placeholder="نام شهر"
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
                />
              </div>

              <AddressMapPicker
                lat={newAddrCoords?.lat}
                lng={newAddrCoords?.lng}
                onChangeLocation={(coords) => {
                  setNewAddrCoords(coords);
                  setNewAddrError('');
                }}
                onAddressSuggested={({ city, addressLine }) => {
                  if (city && !newAddrCity.trim()) {
                    setNewAddrCity(city);
                  }
                  if (addressLine && !newAddrLine.trim()) {
                    setNewAddrLine(addressLine);
                  }
                }}
              />

              <textarea
                rows={2}
                value={newAddrLine}
                onChange={(e) => {
                  setNewAddrLine(e.target.value);
                  setNewAddrError('');
                }}
                placeholder="آدرس کامل پستی، پلاک، طبقه و واحد..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
              />

              {newAddrError && (
                <p role="alert" className="text-xs text-rose-600 font-semibold">
                  {newAddrError}
                </p>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] transition"
              >
                ذخیره آدرس و موقعیت
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
