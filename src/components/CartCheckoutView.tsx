import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  AlertCircle,
  ArrowRight,
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  MapPin,
  MessageSquare,
  Minus,
  Package,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBasket,
  Snowflake,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  appendQuickOrderNote,
  calculateCartSummary,
  calculateEstimatedEarnPoints,
  calculateOrderCashback,
  canAddItemsToOrder,
  computeWalletSplit,
  computeAvailableDeliverySlots,
  evaluateLoyaltyRedemptionPreview,
  formatNumericFa,
  formatToman,
  getCartComplementSuggestions,
  getOnlineGatewayTitle,
  getSubstitutionPolicyLabel,
  isLoyaltyProductEligible,
  isValidCoordinatePair,
  ORDER_NOTE_PRESETS,
  parseCheckoutPreferences,
  resolveAvailableOnlineGateways,
  SUBSCRIPTION_CADENCE_OPTIONS,
  SUBSTITUTION_POLICY_OPTIONS,
  toPersianDigits,
  validateOtherRecipient,
  type AppOrder,
  type AppProduct,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type OnlineGatewayProvider,
  type PaymentMethodId,
  type SavedShoppingList,
  type ShippingMethodId,
  type SubscriptionCadenceDays,
  type SubstitutionPolicy,
  type ZabiloRemoteConfig,
} from '../lib/storeLogic';
import {
  cancelPendingOrder,
  createStoreOrder,
  getAqayepardakhtPaymentStatus,
  isNativeCapacitorRuntime,
  previewLoyaltyRedemption,
  retryAqayepardakhtPayment,
  validateCoupon,
  type PaymentSessionInfo,
} from '../lib/zabiloApi';
import { openExternalPushUrl } from '../lib/pushNotifications';
import { AddressMapPicker } from './AddressMapPicker';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface CartCheckoutViewProps {
  items: CartItem[];
  products?: AppProduct[];
  orders?: AppOrder[];
  savedLists?: SavedShoppingList[];
  addresses: DeliveryAddress[];
  remoteConfig: ZabiloRemoteConfig;
  appliedCoupon: CouponInfo | null;
  customerName: string;
  customerPhone: string;
  walletBalance: number;
  loyaltyPointsBalance?: number;
  initialStep?: 'cart' | 'checkout';
  reorderBannerMessage?: string | null;
  onDismissReorderBanner?: () => void;
  onBack: () => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onAddSuggestedProduct?: (product: AppProduct) => void;
  onOpenProduct?: (product: AppProduct) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onApplyCoupon: (coupon: CouponInfo | null) => void;
  onAddAddress: (addr: DeliveryAddress) => void;
  onUpdateAddress?: (addr: DeliveryAddress) => void;
  onSaveCartAsList?: (name: string) => { ok: boolean; message?: string };
  onAddSavedListToCart?: (list: SavedShoppingList) => { ok: boolean; message?: string };
  onRepeatOrder?: (order: AppOrder) => { ok: boolean; message?: string };
  activeAddableOrder?: AppOrder | null;
  onAddCartToActiveOrder?: (order: AppOrder) => Promise<{ ok: boolean; message?: string }>;
  onCreateSubscriptionFromCart?: (
    title: string,
    cadenceDays: SubscriptionCadenceDays
  ) => { ok: boolean; message?: string };
  onOrderCreated: (
    order: AppOrder,
    newWalletBalance?: number,
    newLoyaltyBalance?: number
  ) => void;
  onOrderUpdated?: (order: AppOrder, newWalletBalance?: number) => void;
  onAddMoreProducts: () => void;
  onGoToOrders: () => void;
}

function getGatewayShortName(id: OnlineGatewayProvider): string {
  switch (id) {
    case 'zarinpal':
      return 'زرین‌پال';
    case 'behpardakht':
      return 'به‌پرداخت ملت';
    case 'aqayepardakht':
    default:
      return 'آقای پرداخت';
  }
}

const PaymentGatewayLogo: React.FC<{ id: OnlineGatewayProvider }> = ({ id }) => {
  if (id === 'zarinpal') {
    return (
      <svg
        viewBox="0 0 40 40"
        className="w-9 h-9 shrink-0"
        aria-hidden="true"
        role="img"
      >
        <rect width="40" height="40" rx="11" fill="#FFD60A" />
        <path
          d="M11 11.5h15.5l-3.8 5.2H11v-5.2Z"
          fill="#0F172A"
        />
        <path
          d="M27.8 11.5 19.6 28.5H12l8.3-17h7.5Z"
          fill="#0F172A"
        />
        <path
          d="M29 23.3H21.7l-2.6 5.2H29v-5.2Z"
          fill="#0F172A"
        />
      </svg>
    );
  }
  if (id === 'behpardakht') {
    return (
      <svg
        viewBox="0 0 40 40"
        className="w-9 h-9 shrink-0"
        aria-hidden="true"
        role="img"
      >
        <rect width="40" height="40" rx="11" fill="#D81736" />
        <path
          d="M20 7.5c6.9 0 12.5 5.6 12.5 12.5S26.9 32.5 20 32.5 7.5 26.9 7.5 20 13.1 7.5 20 7.5Z"
          fill="#FFFFFF"
          fillOpacity="0.16"
        />
        <path
          d="M12.2 26.2c2.1-6.5 4.4-12.1 7.8-16.2 3.4 4.1 5.7 9.7 7.8 16.2-2.6-1.9-5.1-3-7.8-3s-5.2 1.1-7.8 3Z"
          fill="#FFFFFF"
        />
        <circle cx="20" cy="19.6" r="3.6" fill="#FDBD51" />
        <path
          d="M14.5 27.6c1.7-1.1 3.6-1.7 5.5-1.7s3.8.6 5.5 1.7c-1.5 1.7-3.4 2.7-5.5 2.7s-4-1-5.5-2.7Z"
          fill="#FDBD51"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 40 40"
      className="w-9 h-9 shrink-0"
      aria-hidden="true"
      role="img"
    >
      <rect width="40" height="40" rx="11" fill="#4B3484" />
      <path
        d="M20 8.8 10.6 26.8h5.3l4.1-8.2 4.1 8.2h5.3L20 8.8Z"
        fill="#FFFFFF"
      />
      <circle cx="20" cy="28.3" r="2.7" fill="#C4B5FD" />
    </svg>
  );
};

export const CartCheckoutView: React.FC<CartCheckoutViewProps> = ({
  items,
  products = [],
  orders = [],
  savedLists = [],
  addresses,
  remoteConfig,
  appliedCoupon,
  customerName,
  customerPhone,
  walletBalance,
  loyaltyPointsBalance = 0,
  initialStep = 'cart',
  reorderBannerMessage = null,
  onDismissReorderBanner,
  onBack,
  onUpdateQty,
  onAddSuggestedProduct,
  onOpenProduct,
  onRemoveItem,
  onClearCart,
  onApplyCoupon,
  onAddAddress,
  onUpdateAddress,
  onSaveCartAsList,
  onAddSavedListToCart,
  onRepeatOrder,
  activeAddableOrder = null,
  onAddCartToActiveOrder,
  onCreateSubscriptionFromCart,
  onOrderCreated,
  onOrderUpdated,
  onAddMoreProducts,
  onGoToOrders,
}) => {
  const savedCheckoutPrefs = useMemo(() => {
    if (typeof window === 'undefined') return {};
    return parseCheckoutPreferences(window.localStorage.getItem('zabilo_checkout_prefs_v1'));
  }, []);

  const [step, setStep] = useState<'cart' | 'checkout' | 'payment' | 'awaiting_payment' | 'confirmed'>(
    initialStep
  );
  const [shippingStepError, setShippingStepError] = useState('');
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [saveListOpen, setSaveListOpen] = useState(false);
  const [saveListName, setSaveListName] = useState('');
  const [saveListFeedback, setSaveListFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [emptyRecoveryNote, setEmptyRecoveryNote] = useState('');
  const [subFormOpen, setSubFormOpen] = useState(false);
  const [subTitle, setSubTitle] = useState('');
  const [subCadence, setSubCadence] = useState<SubscriptionCadenceDays>(7);
  const [subFeedback, setSubFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [addingToActiveOrder, setAddingToActiveOrder] = useState(false);
  const [activeOrderFeedback, setActiveOrderFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [selectedAddressId, setSelectedAddressId] = useState<string>(() => {
    if (
      savedCheckoutPrefs.preferredAddressId &&
      addresses.some((a) => a.id === savedCheckoutPrefs.preferredAddressId)
    ) {
      return savedCheckoutPrefs.preferredAddressId;
    }
    return addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || '';
  });

  const initialShippingMethod = useMemo(() => {
    const evalInit = computeAvailableDeliverySlots(items, 'express', remoteConfig.delivery);
    if (savedCheckoutPrefs.shippingMethod) {
      const matched = evalInit.methods.find((m) => m.id === savedCheckoutPrefs.shippingMethod);
      if (matched && matched.available) {
        return matched.id;
      }
    }
    return evalInit.recommendedShippingMethod;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
  const [selectedGateway, setSelectedGateway] = useState<OnlineGatewayProvider>('aqayepardakht');
  const [useWallet, setUseWallet] = useState<boolean>(() =>
    Boolean(savedCheckoutPrefs.useWallet && walletBalance > 0)
  );
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState<boolean>(false);
  const [loyaltyPointsInput, setLoyaltyPointsInput] = useState<number>(0);
  const [serverLoyaltyPreview, setServerLoyaltyPreview] = useState<{
    points: number;
    discountToman: number;
    message?: string;
  } | null>(null);
  const [substitutionPolicy, setSubstitutionPolicy] = useState<SubstitutionPolicy>(
    () => savedCheckoutPrefs.substitutionPolicy || 'call_first'
  );
  const [orderNote, setOrderNote] = useState('');
  const [isOtherRecipient, setIsOtherRecipient] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<AppOrder | null>(null);
  const [paymentSession, setPaymentSession] = useState<PaymentSessionInfo | null>(null);
  const [paymentStatusMsg, setPaymentStatusMsg] = useState('');
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isRetryingPayment, setIsRetryingPayment] = useState(false);
  const [isCancellingPending, setIsCancellingPending] = useState(false);
  const [isRedirectingToGateway, setIsRedirectingToGateway] = useState(false);
  const autoLaunchedTransIdRef = useRef<string>('');
  const redirectFallbackTimerRef = useRef<number | null>(null);

  const [newAddressOpen, setNewAddressOpen] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrCoords, setNewAddrCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [newAddrError, setNewAddrError] = useState('');
  const [fixingLocationAddr, setFixingLocationAddr] = useState<DeliveryAddress | null>(null);
  const [fixingCoords, setFixingCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [fixingCoordsError, setFixingCoordsError] = useState('');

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
      bundles: remoteConfig.bundles,
    }
  );
  const cashbackEval = calculateOrderCashback(summary.subtotal, remoteConfig.cashback);
  const loyaltyConfig = remoteConfig.loyalty;
  const loyaltyEligibleSubtotal = useMemo(() => {
    if (!loyaltyConfig?.enabled) return 0;
    return items.reduce((sum, entry) => {
      const pid = entry.product.wpProductId || entry.product.id;
      const catIds = (entry.product.categoryIds || [])
        .map((c) => Number(c))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (isLoyaltyProductEligible(pid, catIds, loyaltyConfig)) {
        return sum + entry.product.price * entry.quantity;
      }
      return sum;
    }, 0);
  }, [items, loyaltyConfig]);
  const estimatedLoyaltyEarn = calculateEstimatedEarnPoints(
    loyaltyEligibleSubtotal,
    loyaltyConfig
  );
  const loyaltySubtotalBasis = Math.max(
    0,
    summary.subtotal - (summary.bundleDiscountAmount || 0)
  );
  const localLoyaltyEval = evaluateLoyaltyRedemptionPreview(
    useLoyaltyPoints ? loyaltyPointsInput : 0,
    loyaltyPointsBalance,
    loyaltySubtotalBasis,
    loyaltyConfig
  );
  const appliedLoyaltyPoints =
    useLoyaltyPoints && localLoyaltyEval.ok ? localLoyaltyEval.points : 0;
  const appliedLoyaltyDiscount =
    useLoyaltyPoints && localLoyaltyEval.ok
      ? serverLoyaltyPreview?.points === appliedLoyaltyPoints
        ? serverLoyaltyPreview.discountToman
        : localLoyaltyEval.discountToman
      : 0;
  const payableAfterLoyalty = Math.max(0, summary.totalPayable - appliedLoyaltyDiscount);

  const walletSplit = computeWalletSplit(walletBalance, payableAfterLoyalty, useWallet);

  const complementSuggestions = useMemo(() => {
    if (products.length === 0) return [];
    const cartQtyMap: Record<number, number> = {};
    for (const entry of items) {
      cartQtyMap[entry.product.id] = entry.quantity;
    }
    return getCartComplementSuggestions({
      products,
      cartQuantities: cartQtyMap,
      orders,
      remainingForFreeShipping: summary.remainingForFreeShipping,
      limit: 6,
    });
  }, [items, orders, products, summary.remainingForFreeShipping]);

  useEffect(() => {
    if (
      activeAddress &&
      isValidCoordinatePair(activeAddress.lat, activeAddress.lng) &&
      submitError
    ) {
      setSubmitError('');
    }
  }, [activeAddress, submitError]);

  useEffect(() => {
    if (walletBalance <= 0 && useWallet) {
      setUseWallet(false);
    }
  }, [walletBalance, useWallet]);

  useEffect(() => {
    if (!useLoyaltyPoints || !loyaltyConfig?.enabled || loyaltyPointsInput <= 0) {
      setServerLoyaltyPreview(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void previewLoyaltyRedemption(loyaltyPointsInput, loyaltySubtotalBasis).then((res) => {
        if (!active) return;
        if (res.ok && res.points > 0) {
          setServerLoyaltyPreview({
            points: res.points,
            discountToman: res.discountToman,
          });
        } else {
          setServerLoyaltyPreview({
            points: 0,
            discountToman: 0,
            message: res.message,
          });
        }
      });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [useLoyaltyPoints, loyaltyConfig?.enabled, loyaltyPointsInput, loyaltySubtotalBasis]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        'zabilo_checkout_prefs_v1',
        JSON.stringify({
          shippingMethod,
          useWallet,
          substitutionPolicy,
          ...(selectedAddressId ? { preferredAddressId: selectedAddressId } : {}),
        })
      );
    } catch {
      // Ignore quota error
    }
  }, [selectedAddressId, shippingMethod, substitutionPolicy, useWallet]);

  const lastEligibleOrder = useMemo(
    () =>
      orders.find(
        (o) => o.status !== 'cancelled' && Array.isArray(o.items) && o.items.length > 0
      ),
    [orders]
  );

  const quickRecoveryProducts = useMemo(() => {
    return products
      .filter((p) => p.inStock && p.price > 0)
      .slice(0, 4);
  }, [products]);

  const remotePayment = remoteConfig.payment;
  const availableGateways = useMemo(
    () => resolveAvailableOnlineGateways(remotePayment),
    [remotePayment]
  );
  const enabledGateways = useMemo(
    () => availableGateways.filter((gw) => gw.enabled),
    [availableGateways]
  );
  const activeGatewayOption =
    enabledGateways.find((gw) => gw.id === selectedGateway) ||
    enabledGateways[0] ||
    availableGateways.find((gw) => gw.id === selectedGateway) ||
    availableGateways[0];
  const onlineGatewayDisabled = Boolean(
    remoteConfig.pluginDetected && remotePayment && enabledGateways.length === 0
  );
  const onlineGatewayTitle =
    activeGatewayOption?.title || getOnlineGatewayTitle(activeGatewayOption?.id);

  useEffect(() => {
    if (enabledGateways.length > 0 && !enabledGateways.some((gw) => gw.id === selectedGateway)) {
      setSelectedGateway(enabledGateways[0].id);
    }
  }, [enabledGateways, selectedGateway]);

  useEffect(() => {
    if (paymentMethod === 'wallet' && !walletSplit.coveredByWalletFull) {
      setPaymentMethod('online');
    }
  }, [paymentMethod, walletSplit.coveredByWalletFull]);

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const launchGatewayRedirect = useCallback(
    (url: string) => {
      if (typeof window === 'undefined' || !url) return;
      if (redirectFallbackTimerRef.current) {
        window.clearTimeout(redirectFallbackTimerRef.current);
      }
      setIsRedirectingToGateway(true);
      openExternalPushUrl(url);
      const fallbackDelayMs = isInIframe && !isNativeCapacitorRuntime() ? 1800 : 4500;
      redirectFallbackTimerRef.current = window.setTimeout(() => {
        setIsRedirectingToGateway(false);
      }, fallbackDelayMs);
    },
    [isInIframe]
  );

  useEffect(() => {
    return () => {
      if (redirectFallbackTimerRef.current) {
        window.clearTimeout(redirectFallbackTimerRef.current);
      }
    };
  }, []);

  const verifyPendingPayment = useCallback(
    async (silent = false) => {
      if (!createdOrder?.wpOrderId) return;
      if (!silent) {
        setIsCheckingPayment(true);
        setPaymentStatusMsg('');
      }
      try {
        const res = await getAqayepardakhtPaymentStatus(createdOrder.wpOrderId);
        if (res.order) {
          setCreatedOrder(res.order);
          onOrderUpdated?.(res.order, res.walletBalance);
        }
        if (res.paid) {
          setIsRedirectingToGateway(false);
          setStep('confirmed');
          setPaymentStatusMsg('');
          return;
        }
        if (res.cancelled) {
          setIsRedirectingToGateway(false);
          setPaymentStatusMsg('این سفارش لغو شده است.');
          return;
        }
        if (!silent) {
          setIsRedirectingToGateway(false);
          setPaymentStatusMsg(
            res.message ||
              'پرداخت هنوز تکمیل نشده است. پس از پرداخت در صفحه بانک، مجدداً وضعیت را بررسی کنید.'
          );
        }
      } finally {
        if (!silent) {
          setIsCheckingPayment(false);
        }
      }
    },
    [createdOrder?.wpOrderId, onOrderUpdated]
  );

  useEffect(() => {
    if (step !== 'awaiting_payment' || !createdOrder?.wpOrderId) return;
    const poll = window.setInterval(() => {
      void verifyPendingPayment(true);
    }, 4500);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setIsRedirectingToGateway(false);
        void verifyPendingPayment(true);
      }
    };
    const onPaymentReturn = (ev: Event) => {
      const detail = (ev as CustomEvent<{ oid?: string | number }>).detail;
      if (!detail?.oid || String(detail.oid) === String(createdOrder.wpOrderId)) {
        setIsRedirectingToGateway(false);
        void verifyPendingPayment(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('zabilo-payment-return', onPaymentReturn);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('zabilo-payment-return', onPaymentReturn);
    };
  }, [createdOrder?.wpOrderId, step, verifyPendingPayment]);

  useEffect(() => {
    const handleCloseOverlay = (ev: Event) => {
      if (fixingLocationAddr) {
        ev.preventDefault();
        setFixingLocationAddr(null);
        return;
      }
      if (newAddressOpen) {
        ev.preventDefault();
        setNewAddressOpen(false);
        return;
      }
      if (step === 'payment') {
        ev.preventDefault();
        setStep('checkout');
        return;
      }
      if (step === 'checkout' && initialStep === 'cart') {
        ev.preventDefault();
        setStep('cart');
      }
    };
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    return () => window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
  }, [fixingLocationAddr, initialStep, newAddressOpen, step]);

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
    if (!isValidCoordinatePair(newAddrCoords?.lat, newAddrCoords?.lng)) {
      setNewAddrError('لطفاً موقعیت دقیق تحویل را روی نقشه انتخاب کنید.');
      return;
    }
    const addr: DeliveryAddress = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel.trim() || 'آدرس من',
      addressLine: newAddrLine.trim(),
      city: newAddrCity.trim() || 'ایران',
      isDefault: addresses.length === 0,
      lat: newAddrCoords!.lat,
      lng: newAddrCoords!.lng,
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

  const handleSaveFixedLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fixingLocationAddr) return;
    if (!isValidCoordinatePair(fixingCoords?.lat, fixingCoords?.lng)) {
      setFixingCoordsError('لطفاً یک نقطه روی نقشه انتخاب کنید تا پیک بتواند آدرس شما را پیدا کند.');
      return;
    }
    const updatedAddr: DeliveryAddress = {
      ...fixingLocationAddr,
      lat: fixingCoords!.lat,
      lng: fixingCoords!.lng,
    };
    onUpdateAddress?.(updatedAddr);
    setSelectedAddressId(updatedAddr.id);
    setFixingLocationAddr(null);
    setFixingCoords(null);
    setFixingCoordsError('');
    setSubmitError('');
  };

  const handleSubmitOrder = async () => {
    if (items.length === 0) return;
    const outOfStockItem = items.find((entry) => !entry.product.inStock);
    if (outOfStockItem) {
      setSubmitError(
        `محصول «${outOfStockItem.product.name}» در حال حاضر ناموجود است. لطفاً ابتدا آن را از سبد خرید حذف کنید.`
      );
      return;
    }
    if (!activeAddress) {
      setSubmitError('لطفاً ابتدا یک آدرس تحویل اضافه و انتخاب کنید.');
      setNewAddressOpen(true);
      return;
    }
    if (!isValidCoordinatePair(activeAddress.lat, activeAddress.lng)) {
      setSubmitError('برای ارسال سفارش توسط پیک، ثبت موقعیت مکانی این آدرس روی نقشه الزامی است.');
      setFixingLocationAddr(activeAddress);
      setFixingCoords(null);
      setFixingCoordsError('');
      return;
    }
    if (!activeSlot) {
      setSubmitError('لطفاً بازه زمانی تحویل را انتخاب کنید.');
      return;
    }
    if (!walletSplit.coveredByWalletFull && onlineGatewayDisabled) {
      setSubmitError(
        'درگاه پرداخت آنلاین در حال حاضر غیرفعال است و تنها پرداخت کامل از کیف پول امکان‌پذیر است.'
      );
      return;
    }
    const recipientCheck = validateOtherRecipient(
      isOtherRecipient,
      recipientName,
      recipientPhone
    );
    if (!recipientCheck.ok) {
      setSubmitError(recipientCheck.error || 'اطلاعات تحویل‌گیرنده معتبر نیست.');
      return;
    }
    setIsSubmitting(true);
    setSubmitError('');

    const submittedMethod: PaymentMethodId = walletSplit.coveredByWalletFull
      ? 'wallet'
      : 'online';

    try {
      const data = await createStoreOrder({
        customerName,
        customerPhone,
        address: activeAddress,
        deliverySlot: activeSlot,
        shippingMethod,
        paymentMethod: submittedMethod,
        paymentGateway: submittedMethod === 'online' ? activeGatewayOption?.id || selectedGateway : undefined,
        useWallet,
        ...(appliedLoyaltyPoints > 0 ? { loyaltyPointsToRedeem: appliedLoyaltyPoints } : {}),
        customerNote: orderNote.trim() || undefined,
        ...(isOtherRecipient && recipientCheck.cleanName && recipientCheck.normalizedPhone
          ? {
              isOtherRecipient: true,
              recipientName: recipientCheck.cleanName,
              recipientPhone: recipientCheck.normalizedPhone,
            }
          : {}),
        couponCode: appliedCoupon?.code,
        substitutionPolicy,
        items,
      });
      if (!data.ok || !data.order) {
        setSubmitError(data.message || 'خطا در ثبت سفارش');
        setIsSubmitting(false);
        return;
      }

      setCreatedOrder(data.order);
      onOrderCreated(data.order, data.walletBalance, data.loyaltyBalance);
      onClearCart();
      if (data.payment?.required) {
        if (!data.payment.paymentUrl) {
          setPaymentStatusMsg('سفارش ثبت شد اما لینک انتقال به درگاه پرداخت دریافت نشد. می‌توانید از بخش سفارش‌ها مجدداً پرداخت را انجام دهید.');
          setStep('confirmed');
          return;
        }
        setPaymentSession(data.payment);
        setPaymentStatusMsg('');
        setStep('awaiting_payment');
        if (autoLaunchedTransIdRef.current !== data.payment.transid) {
          autoLaunchedTransIdRef.current = data.payment.transid;
          launchGatewayRedirect(data.payment.paymentUrl);
        }
      } else if (submittedMethod === 'online' && !walletSplit.coveredByWalletFull) {
        setPaymentStatusMsg(
          data.order.syncError ||
            'سفارش ثبت شد اما لینک انتقال به درگاه پرداخت دریافت نشد. لطفاً از بخش سفارش‌ها مجدداً تلاش کنید.'
        );
        setStep('confirmed');
      } else {
        setStep('confirmed');
      }
    } catch {
      setSubmitError('ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت خود را بررسی و دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!createdOrder?.wpOrderId) return;
    setIsRetryingPayment(true);
    setPaymentStatusMsg('');
    try {
      const res = await retryAqayepardakhtPayment(
        createdOrder.wpOrderId,
        paymentSession?.provider === 'zarinpal' ||
          paymentSession?.provider === 'behpardakht' ||
          paymentSession?.provider === 'aqayepardakht'
          ? paymentSession.provider
          : activeGatewayOption?.id
      );
      if (!res.ok || !res.payment?.paymentUrl) {
        setPaymentStatusMsg(res.message || 'ایجاد لینک پرداخت جدید با خطا مواجه شد.');
        return;
      }
      if (res.order) {
        setCreatedOrder(res.order);
        onOrderUpdated?.(res.order);
      }
      setPaymentSession(res.payment);
      launchGatewayRedirect(res.payment.paymentUrl);
    } finally {
      setIsRetryingPayment(false);
    }
  };

  const handleCancelUnpaidOrder = async () => {
    if (!createdOrder) return;
    setIsCancellingPending(true);
    setPaymentStatusMsg('');
    try {
      const res = await cancelPendingOrder({
        orderId: createdOrder.id,
        wpOrderId: createdOrder.wpOrderId,
      });
      if (!res.ok) {
        setPaymentStatusMsg(res.message || 'امکان لغو سفارش در این لحظه وجود نداشت.');
        return;
      }
      const nextOrder: AppOrder = res.order || { ...createdOrder, status: 'cancelled' };
      setCreatedOrder(nextOrder);
      onOrderUpdated?.(nextOrder, res.walletBalance);
      onGoToOrders();
    } finally {
      setIsCancellingPending(false);
    }
  };

  // Step 3b: Direct Redirect / Return Verification View for Online Gateway
  if (step === 'awaiting_payment' && createdOrder && paymentSession) {
    if (isRedirectingToGateway) {
      return (
        <div className="max-w-lg mx-auto py-8 space-y-5">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-7 text-center space-y-4 shadow-sm">
            <div className="w-16 h-16 rounded-full bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold text-slate-900">
                در حال انتقال مستقیم به درگاه پرداخت...
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-6">
                سفارش{' '}
                <strong className="text-[#0F7B33] tabular-nums">
                  #{toPersianDigits(createdOrder.orderNumber)}
                </strong>{' '}
                ثبت شد. لطفاً چند لحظه صبر کنید، هم‌اکنون به{' '}
                <strong className="text-slate-800">{onlineGatewayTitle}</strong> هدایت می‌شوید.
              </p>
            </div>
            <div className="bg-[#F7FAF8] rounded-2xl p-4 text-xs space-y-2 text-right">
              <div className="flex justify-between">
                <span className="text-slate-500">مبلغ قابل پرداخت در درگاه</span>
                <span className="font-black text-[#0F7B33] tabular-nums">
                  {formatToman(paymentSession.amount)}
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
            </div>
            <p className="text-[11px] text-slate-400">
              انتقال به صورت خودکار انجام می‌شود و نیازی به زدن دکمه نیست.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-lg mx-auto py-8 space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <CreditCard className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-slate-900">
              در انتظار تایید پرداخت آنلاین
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-6">
              سفارش{' '}
              <strong className="text-[#0F7B33] tabular-nums">
                #{toPersianDigits(createdOrder.orderNumber)}
              </strong>{' '}
              منتظر تکمیل یا تایید پرداخت در{' '}
              <strong className="text-slate-800">{onlineGatewayTitle}</strong> است.
            </p>
          </div>

          {isInIframe && !isNativeCapacitorRuntime() && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] text-slate-600 leading-5 text-right">
              در حالت پیش‌نمایش (داخل فریم)، مرورگر ممکن است پنجره خودکار درگاه را مسدود کند؛ در نسخه نهایی وب و اپلیکیشن اندروید انتقال بلافاصله و بدون این صفحه انجام می‌شود.
            </div>
          )}

          {paymentSession.sandbox && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-[11px] font-bold text-amber-800">
              درگاه در حالت آزمایشی (Sandbox) است — صفحه تست{' '}
              {paymentSession.provider === 'zarinpal'
                ? 'زرین‌پال'
                : paymentSession.provider === 'behpardakht'
                  ? 'به‌پرداخت ملت'
                  : 'آقای پرداخت'}{' '}
              گزینه‌های شبیه‌سازی پرداخت موفق/ناموفق را نمایش می‌دهد.
            </div>
          )}

          <div className="bg-[#F7FAF8] rounded-2xl p-4 text-xs space-y-2 text-right">
            <div className="flex justify-between">
              <span className="text-slate-500">مبلغ قابل پرداخت در درگاه</span>
              <span className="font-black text-[#0F7B33] tabular-nums">
                {formatToman(paymentSession.amount)}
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
            <div className="flex justify-between">
              <span className="text-slate-500">کد پیگیری تراکنش</span>
              <span dir="ltr" className="font-mono font-bold text-slate-700">
                {paymentSession.transid}
              </span>
            </div>
          </div>

          {paymentStatusMsg && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2 text-right leading-5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{paymentStatusMsg}</span>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            {isNativeCapacitorRuntime() ? (
              <button
                type="button"
                onClick={() => launchGatewayRedirect(paymentSession.paymentUrl)}
                className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0A5F26] transition"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>باز کردن مجدد صفحه پرداخت بانک</span>
                <ExternalLink className="w-4 h-4" />
              </button>
            ) : (
              <a
                href={paymentSession.paymentUrl}
                target={isInIframe ? '_blank' : '_self'}
                rel="noopener noreferrer"
                className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0A5F26] transition"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>ورود به {onlineGatewayTitle}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              disabled={isCheckingPayment}
              onClick={() => void verifyPendingPayment(false)}
              className="w-full h-11 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#E1F1E5] disabled:opacity-60 transition"
            >
              <RefreshCw className={`w-4 h-4 ${isCheckingPayment ? 'animate-spin' : ''}`} />
              <span>{isCheckingPayment ? 'در حال استعلام از درگاه...' : 'پرداخت را انجام دادم · بررسی وضعیت'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isRetryingPayment}
                onClick={() => void handleRetryPayment()}
                className="h-10 rounded-2xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-60 transition"
              >
                {isRetryingPayment ? 'در حال صدور لینک...' : 'تلاش مجدد پرداخت'}
              </button>
              <button
                type="button"
                disabled={isCancellingPending}
                onClick={() => void handleCancelUnpaidOrder()}
                className="h-10 rounded-2xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 disabled:opacity-60 transition"
              >
                {isCancellingPending
                  ? 'در حال لغو...'
                  : createdOrder.walletUsed
                    ? 'لغو و بازگشت کیف پول'
                    : 'لغو سفارش'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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

          {paymentStatusMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2 text-right leading-5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{paymentStatusMsg}</span>
            </div>
          )}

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
            {(createdOrder.deliveryDateLabel || createdOrder.deliveryDateJalali) && (
              <div className="flex justify-between">
                <span className="text-slate-500">تاریخ تحویل (شمسی)</span>
                <span className="font-bold text-slate-800 tabular-nums">
                  {createdOrder.deliveryDateLabel ||
                    toPersianDigits(createdOrder.deliveryDateJalali || '')}
                </span>
              </div>
            )}
            {createdOrder.deliveryCode && (
              <div className="flex items-center justify-between gap-2 bg-[#E9F5EC] border border-[#CBE5D2] rounded-xl px-3 py-2 my-1">
                <div>
                  <span className="font-extrabold text-[#0F7B33] block">کد تحویل به پیک</span>
                  <span className="text-[10px] text-slate-600">
                    هنگام تحویل بسته این کد را به پیک اعلام کنید
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="font-mono text-base font-black text-[#0F7B33] tracking-widest bg-white px-2.5 py-1 rounded-lg border border-[#CBE5D2]"
                >
                  {toPersianDigits(createdOrder.deliveryCode)}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 shrink-0">روش پرداخت</span>
              <span className="font-bold text-slate-800 text-left">
                {createdOrder.paymentMethodTitle}
              </span>
            </div>
            {createdOrder.gatewayTrackingNumber && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 shrink-0">کد رهگیری شاپرک</span>
                <span dir="ltr" className="font-mono font-bold text-slate-800">
                  {createdOrder.gatewayTrackingNumber}
                </span>
              </div>
            )}
            {createdOrder.gatewayBank && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 shrink-0">بانک صادرکننده</span>
                <span className="font-bold text-slate-800">{createdOrder.gatewayBank}</span>
              </div>
            )}
            {createdOrder.gatewayCardNumber && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 shrink-0">شماره کارت</span>
                <span dir="ltr" className="font-mono font-bold text-slate-800">
                  {createdOrder.gatewayCardNumber}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 shrink-0">سیاست جایگزینی کالا</span>
              <span className="font-bold text-slate-800 text-left">
                {getSubstitutionPolicyLabel(createdOrder.substitutionPolicy)}
              </span>
            </div>
            {createdOrder.isOtherRecipient &&
              (createdOrder.recipientName || createdOrder.recipientPhone) && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">تحویل‌گیرنده سفارش</span>
                  <span className="font-bold text-slate-800 text-left">
                    {createdOrder.recipientName || 'شخص دیگر'}
                    {createdOrder.recipientPhone ? (
                      <span dir="ltr" className="mr-1.5 font-mono text-[11px] text-slate-600">
                        ({createdOrder.recipientPhone})
                      </span>
                    ) : null}
                  </span>
                </div>
              )}
            {typeof createdOrder.bundleDiscountAmount === 'number' &&
              createdOrder.bundleDiscountAmount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>تخفیف ترکیبی پکیج</span>
                  <span className="font-bold tabular-nums">
                    - {formatToman(createdOrder.bundleDiscountAmount)}
                  </span>
                </div>
              )}
            {typeof createdOrder.cashbackEarned === 'number' &&
              createdOrder.cashbackEarned > 0 && (
                <div className="flex justify-between text-[#0F7B33]">
                  <span>کش‌بک کیف پول این سفارش</span>
                  <span className="font-bold tabular-nums">
                    + {formatToman(createdOrder.cashbackEarned)}
                  </span>
                </div>
              )}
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
          onClick={() => {
            if (step === 'payment') {
              setStep('checkout');
            } else if (step === 'checkout') {
              setStep('cart');
            } else {
              onBack();
            }
          }}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-[#0F7B33]"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
            {step === 'cart'
              ? 'زنبیل خرید'
              : step === 'checkout'
                ? 'اطلاعات ارسال'
                : 'خلاصه سفارش و پرداخت'}
          </h1>
          <p className="text-xs text-slate-500 tabular-nums">
            {step === 'cart'
              ? `${toPersianDigits(summary.itemCount)} محصول در سبد شما`
              : step === 'checkout'
                ? 'آدرس، روش و زمان ارسال را انتخاب کنید'
                : 'جزئیات فاکتور را بررسی و پرداخت کنید'}
          </p>
        </div>

        <ZabiloBasketBadgeIcon count={summary.totalUnits} />
      </header>

      {/* Checkout 4-Step Progress Bar */}
      {(step === 'checkout' || step === 'payment') && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { n: '۱', label: 'زنبیل خرید', target: 'cart' as const },
              { n: '۲', label: 'اطلاعات ارسال', target: 'checkout' as const },
              { n: '۳', label: 'پرداخت', target: 'payment' as const },
              { n: '۴', label: 'تایید سفارش', target: null },
            ].map((st, idx) => {
              const currentIdx = step === 'checkout' ? 1 : 2;
              const isCompleted = idx < currentIdx;
              const isCurrent = idx === currentIdx;
              const canClick = isCompleted && st.target !== null;
              return (
                <button
                  key={st.n}
                  type="button"
                  disabled={!canClick}
                  onClick={() => {
                    if (canClick && st.target) {
                      setStep(st.target);
                      if (typeof window !== 'undefined') window.scrollTo(0, 0);
                    }
                  }}
                  className="flex flex-col items-center gap-1 disabled:cursor-default"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition ${
                      isCurrent
                        ? 'bg-[#E9F5EC] text-[#0F7B33] ring-2 ring-[#0F7B33]'
                        : isCompleted
                          ? 'bg-[#0F7B33] text-white'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {idx === 0 ? (
                      <ShoppingBasket className="w-4 h-4" />
                    ) : isCompleted ? (
                      <Check className="w-4 h-4" strokeWidth={2.5} />
                    ) : (
                      st.n
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      isCurrent || isCompleted ? 'text-[#0F7B33]' : 'text-slate-400'
                    }`}
                  >
                    {st.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center mx-auto">
              <ShoppingBasket className="w-8 h-8" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              زنبیل خرید شما خالی است
            </h2>
            <p className="text-xs text-slate-500">
              برای ثبت سفارش، محصولات تازه را از فروشگاه به زنبیل خود اضافه کنید.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onAddMoreProducts}
                className="px-6 py-3 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26]"
              >
                مشاهده محصولات فروشگاه
              </button>
              {lastEligibleOrder && onRepeatOrder && (
                <button
                  type="button"
                  data-testid="empty-cart-repeat-order"
                  onClick={() => {
                    const res = onRepeatOrder(lastEligibleOrder);
                    if (!res.ok && res.message) {
                      setEmptyRecoveryNote(res.message);
                    }
                  }}
                  className="px-5 py-3 rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] text-[#0F7B33] text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#E1F1E5] transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>تکرار آخرین سفارش (#{toPersianDigits(lastEligibleOrder.orderNumber)})</span>
                </button>
              )}
            </div>
            {emptyRecoveryNote && (
              <p role="status" className="text-xs font-semibold text-amber-700">
                {emptyRecoveryNote}
              </p>
            )}
          </div>

          {savedLists.length > 0 && onAddSavedListToCart && (
            <section
              aria-label="سبدهای ذخیره‌شده شما"
              className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                افزودن سریع از سبدهای ذخیره‌شده
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {savedLists.slice(0, 4).map((list) => (
                  <div
                    key={list.id}
                    className="rounded-2xl border border-slate-200/80 bg-[#FAFDFB] p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {list.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                        {toPersianDigits(list.items.length)} کالا ·{' '}
                        {list.items
                          .slice(0, 2)
                          .map((it) => it.name)
                          .join('، ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = onAddSavedListToCart(list);
                        if (!res.ok && res.message) {
                          setEmptyRecoveryNote(res.message);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold shrink-0 hover:bg-[#0A5F26]"
                    >
                      افزودن
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {quickRecoveryProducts.length > 0 && onAddSuggestedProduct && (
            <section
              aria-label="پیشنهادهای سریع برای شروع خرید"
              data-testid="empty-cart-quick-adds"
              className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                شروع سریع با کالاهای پرمصرف
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {quickRecoveryProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-2xl border border-slate-200/80 bg-[#FAFDFB] p-2.5 flex flex-col justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProduct?.(prod)}
                      className="text-right space-y-1.5"
                    >
                      <div className="aspect-square rounded-xl bg-white border border-slate-100 overflow-hidden flex items-center justify-center">
                        <ProductVisual
                          image={prod.image}
                          visualKey={prod.visualKey}
                          name={prod.name}
                        />
                      </div>
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">
                        {prod.name}
                      </p>
                      <p className="text-[11px] font-extrabold text-[#0F7B33] tabular-nums">
                        {formatToman(prod.price)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddSuggestedProduct(prod)}
                      className="w-full h-8 rounded-xl bg-[#EBF7EE] border border-[#CBE5D2] text-[#0F7B33] text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:bg-[#0F7B33] hover:text-white transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>افزودن</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : step === 'cart' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cart Items Column */}
          <div className="lg:col-span-7 space-y-3">
            {reorderBannerMessage && (
              <div
                role="status"
                className="rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#114222]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B33] shrink-0" />
                  <span>{reorderBannerMessage}</span>
                </div>
                {onDismissReorderBanner && (
                  <button
                    type="button"
                    aria-label="بستن پیام خرید مجدد"
                    onClick={onDismissReorderBanner}
                    className="text-slate-500 hover:text-slate-800 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Forgotten-item shortcut: add cart directly into active non-dispatched order */}
            {activeAddableOrder &&
              canAddItemsToOrder(activeAddableOrder) &&
              onAddCartToActiveOrder && (
                <div
                  data-testid="cart-add-to-active-order"
                  className="rounded-2xl bg-[#EEF6FF] border border-[#C6DDF8] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#154A8A]">
                        سفارش فعال #{toPersianDigits(activeAddableOrder.orderNumber)} هنوز ارسال نشده است
                      </p>
                      <p className="text-[11px] text-[#1D5CA8]/90 mt-0.5">
                        می‌توانید همین اقلام را بدون هزینه ارسال جدید به آن اضافه کنید.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={addingToActiveOrder || items.some((entry) => !entry.product.inStock)}
                      onClick={async () => {
                        setAddingToActiveOrder(true);
                        setActiveOrderFeedback(null);
                        try {
                          const res = await onAddCartToActiveOrder(activeAddableOrder);
                          setActiveOrderFeedback({
                            ok: res.ok,
                            text:
                              res.message ||
                              (res.ok
                                ? `اقلام به سفارش #${toPersianDigits(activeAddableOrder.orderNumber)} اضافه شدند.`
                                : 'امکان افزودن به سفارش فعال وجود نداشت.'),
                          });
                        } finally {
                          setAddingToActiveOrder(false);
                        }
                      }}
                      className="h-9 px-3.5 rounded-xl bg-[#1D63B8] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#175197] disabled:opacity-50 transition shrink-0"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>{addingToActiveOrder ? 'در حال افزودن...' : 'افزودن به سفارش فعال'}</span>
                    </button>
                  </div>
                  {activeOrderFeedback && (
                    <p
                      role="status"
                      className={`text-[11px] font-bold ${
                        activeOrderFeedback.ok ? 'text-[#0F7B33]' : 'text-rose-600'
                      }`}
                    >
                      {activeOrderFeedback.text}
                    </p>
                  )}
                </div>
              )}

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
              {summary.remainingForFreeShipping === 0 ? (
                <div className="bg-[#0F7B33] text-white rounded-xl px-3 py-2 text-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 mx-auto mb-0.5" />
                  <p className="text-[11px] font-extrabold whitespace-nowrap">
                    ارسال رایگان
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-[#CBE5D2] px-3 py-2 text-center shrink-0">
                  <p className="text-sm font-black text-[#0F7B33] tabular-nums">
                    {formatNumericFa(summary.remainingForFreeShipping)}
                  </p>
                  <p className="text-[10px] text-slate-500">تومان باقی مانده</p>
                </div>
              )}
            </div>

            {/* Item Rows */}
            <div className="space-y-2.5">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3 space-y-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct?.(product)}
                    disabled={!onOpenProduct}
                    aria-label={`مشاهده ${product.name}`}
                    className="w-full flex items-center gap-3 text-right active:opacity-80 transition cursor-pointer disabled:cursor-default"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-[#FAFDFB] border border-slate-100 shrink-0 flex items-center justify-center overflow-hidden">
                      <ProductVisual
                        image={product.image}
                        visualKey={product.visualKey}
                        name={product.name}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h3 className="text-sm font-bold text-slate-900 leading-5">
                        {product.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span>{toPersianDigits(quantity)} عدد</span>
                        <span aria-hidden="true">·</span>
                        {product.inStock ? (
                          <span className="text-[#0F7B33] font-semibold">موجود</span>
                        ) : (
                          <span className="text-rose-600 font-semibold">ناموجود</span>
                        )}
                        {product.inStock && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-400">
                              قیمت واحد: {formatToman(product.price)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="h-9 px-1 rounded-xl bg-[#F4F9F5] border border-[#D4EAD9] flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!product.inStock}
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label={`افزایش ${product.name}`}
                          className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums min-w-[16px] text-center">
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

                    {product.inStock ? (
                      <p className="text-sm font-extrabold text-[#0F7B33] tabular-nums whitespace-nowrap">
                        {formatToman(product.price * quantity)}
                      </p>
                    ) : (
                      <p className="text-sm font-extrabold text-rose-600 whitespace-nowrap">ناموجود</p>
                    )}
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

            {/* Cart Complement / Free-Shipping Booster Suggestions */}
            {complementSuggestions.length > 0 && onAddSuggestedProduct && (
              <section
                aria-label="تکمیل‌کننده سبد خرید"
                className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">
                      {summary.remainingForFreeShipping > 0
                        ? 'برای ارسال رایگان اضافه کنید'
                        : 'تکمیل‌کننده سبد خرید'}
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {summary.remainingForFreeShipping > 0
                        ? `فقط ${formatToman(summary.remainingForFreeShipping)} تا ارسال رایگان باقی مانده`
                        : 'پیشنهادهای سریع از کالاهای موجود'}
                    </p>
                  </div>
                </div>

                <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {complementSuggestions.map((suggested) => (
                    <div
                      key={suggested.id}
                      className="w-36 shrink-0 rounded-2xl border border-slate-200/80 bg-[#FAFDFB] p-2.5 flex flex-col justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProduct?.(suggested)}
                        className="text-right space-y-1.5"
                      >
                        <div className="aspect-square rounded-xl bg-white border border-slate-100 overflow-hidden flex items-center justify-center">
                          <ProductVisual
                            image={suggested.image}
                            visualKey={suggested.visualKey}
                            name={suggested.name}
                          />
                        </div>
                        <p className="text-xs font-bold text-slate-900 line-clamp-1">
                          {suggested.name}
                        </p>
                        <p className="text-[11px] font-extrabold text-[#0F7B33] tabular-nums">
                          {formatToman(suggested.price)}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddSuggestedProduct(suggested)}
                        className="w-full h-8 rounded-xl bg-[#EBF7EE] border border-[#CBE5D2] text-[#0F7B33] text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:bg-[#0F7B33] hover:text-white transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>افزودن</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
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
                {summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0 ? (
                  <div
                    data-testid="cart-bundle-discount"
                    className="flex justify-between text-[#0F7B33]"
                  >
                    <span className="inline-flex items-center gap-1">
                      <Package className="w-3.5 h-3.5" />
                      <span>
                        تخفیف پکیج
                        {summary.appliedBundleTitles && summary.appliedBundleTitles[0]
                          ? ` (${summary.appliedBundleTitles[0]})`
                          : ''}
                      </span>
                    </span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.bundleDiscountAmount)}
                    </span>
                  </div>
                ) : null}
                {(summary.couponDiscountAmount ?? 0) > 0 ? (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف کد</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.couponDiscountAmount || 0)}
                    </span>
                  </div>
                ) : summary.discountAmount > 0 && !(summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0) ? (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.discountAmount)}
                    </span>
                  </div>
                ) : null}
                <div className="pt-2.5 border-t border-slate-100 flex justify-between text-sm">
                  <span className="font-extrabold text-slate-900">مبلغ قابل پرداخت</span>
                  <span className="font-black text-[#0F7B33] tabular-nums">
                    {formatToman(summary.totalPayable)}
                  </span>
                </div>
              </div>

              {cashbackEval.enabled && (
                <div
                  data-testid="cart-cashback-banner"
                  className={`rounded-2xl px-3 py-2.5 text-[11px] flex items-center gap-2 ${
                    cashbackEval.eligible
                      ? 'bg-[#EFF7F1] border border-[#CBE5D2] text-[#114222]'
                      : 'bg-slate-50 border border-slate-200/80 text-slate-600'
                  }`}
                >
                  <Gift
                    className={`w-4 h-4 shrink-0 ${
                      cashbackEval.eligible ? 'text-[#0F7B33]' : 'text-slate-400'
                    }`}
                  />
                  <span className="leading-4 tabular-nums">
                    {cashbackEval.eligible
                      ? `پاداش این خرید: ${formatToman(cashbackEval.amount)} کش‌بک کیف پول (${toPersianDigits(cashbackEval.percent)}٪، اعتبار ${toPersianDigits(cashbackEval.expiryDays)} روز)`
                      : `با افزودن ${formatToman(cashbackEval.remainingForMinOrder)} دیگر، ${toPersianDigits(cashbackEval.percent)}٪ کش‌بک کیف پول هدیه می‌گیرید.`}
                  </span>
                </div>
              )}

              {items.some((entry) => !entry.product.inStock) && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
                  برخی کالاهای سبد خرید شما ناموجود شده‌اند. لطفاً پیش از ادامه، آن‌ها را حذف کنید.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="proceed-to-checkout-btn"
                  disabled={items.some((entry) => !entry.product.inStock)}
                  onClick={() => {
                    setStep('checkout');
                    if (typeof window !== 'undefined') {
                      window.scrollTo(0, 0);
                    }
                  }}
                  className="h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] touch-manipulation disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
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

              {onSaveCartAsList && (
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <button
                    type="button"
                    data-testid="save-cart-list-toggle"
                    onClick={() => {
                      setSaveListOpen((prev) => !prev);
                      setSaveListFeedback(null);
                    }}
                    className="w-full h-10 rounded-xl bg-[#F4F9F5] border border-[#D4EAD9] text-[#0F7B33] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#EBF7EE] transition"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    <span>ذخیره این سبد برای خریدهای بعدی</span>
                  </button>

                  {saveListOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const res = onSaveCartAsList(saveListName);
                        if (res.ok) {
                          setSaveListFeedback({
                            ok: true,
                            text: res.message || 'سبد خرید در لیست‌های شما ذخیره شد.',
                          });
                          setSaveListName('');
                          setSaveListOpen(false);
                        } else {
                          setSaveListFeedback({
                            ok: false,
                            text: res.message || 'ذخیره سبد ناموفق بود.',
                          });
                        }
                      }}
                      className="space-y-2 rounded-2xl bg-[#FAFDFB] border border-[#CBE5D2] p-3"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {['خرید هفتگی', 'اقلام صبحانه', 'مایحتاج منزل'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSaveListName(preset)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:border-[#0F7B33] hover:text-[#0F7B33]"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={saveListName}
                          onChange={(e) => setSaveListName(e.target.value)}
                          placeholder="نام لیست (مثلاً خرید هفتگی)"
                          className="flex-1 h-9 rounded-xl bg-white border border-slate-200 px-3 text-xs focus:outline-none focus:border-[#0F7B33]"
                        />
                        <button
                          type="submit"
                          className="px-4 h-9 rounded-xl bg-[#0F7B33] text-white text-xs font-bold shrink-0"
                        >
                          ذخیره
                        </button>
                      </div>
                    </form>
                  )}

                  {saveListFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-semibold ${
                        saveListFeedback.ok ? 'text-[#0F7B33]' : 'text-rose-600'
                      }`}
                    >
                      {saveListFeedback.text}
                    </p>
                  )}
                </div>
              )}

              {onCreateSubscriptionFromCart && (
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <button
                    type="button"
                    data-testid="create-subscription-toggle"
                    onClick={() => {
                      setSubFormOpen((prev) => !prev);
                      setSubFeedback(null);
                    }}
                    className="w-full h-10 rounded-xl bg-[#FFF8EB] border border-[#F2DAA8] text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#FEF1D4] transition"
                  >
                    <CalendarClock className="w-4 h-4" />
                    <span>تبدیل این سبد به خرید دوره‌ای</span>
                  </button>

                  {subFormOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const res = onCreateSubscriptionFromCart(subTitle, subCadence);
                        if (res.ok) {
                          setSubFeedback({
                            ok: true,
                            text: res.message || 'خرید دوره‌ای ثبت شد و در بخش خرید سریع فعال است.',
                          });
                          setSubTitle('');
                          setSubFormOpen(false);
                        } else {
                          setSubFeedback({
                            ok: false,
                            text: res.message || 'ثبت خرید دوره‌ای ناموفق بود.',
                          });
                        }
                      }}
                      className="space-y-2.5 rounded-2xl bg-[#FFFBF2] border border-[#F2DAA8] p-3"
                    >
                      <input
                        type="text"
                        value={subTitle}
                        onChange={(e) => setSubTitle(e.target.value)}
                        placeholder="عنوان اشتراک (مثلاً شیر و نان هفتگی)"
                        className="w-full h-9 rounded-xl bg-white border border-amber-200 px-3 text-xs focus:outline-none focus:border-[#0F7B33]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        {SUBSCRIPTION_CADENCE_OPTIONS.map((opt) => (
                          <button
                            key={opt.days}
                            type="button"
                            onClick={() => setSubCadence(opt.days)}
                            className={`h-8 rounded-lg text-[11px] font-bold border transition ${
                              subCadence === opt.days
                                ? 'bg-[#0F7B33] text-white border-[#0F7B33]'
                                : 'bg-white text-slate-700 border-amber-200 hover:border-[#0F7B33]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="submit"
                        className="w-full h-9 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26]"
                      >
                        فعال‌سازی خرید دوره‌ای
                      </button>
                    </form>
                  )}

                  {subFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-semibold ${
                        subFeedback.ok ? 'text-[#0F7B33]' : 'text-rose-600'
                      }`}
                    >
                      {subFeedback.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : step === 'checkout' ? (
        /* Step 2: Shipping Information */
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="space-y-4">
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
                  const hasCoords = isValidCoordinatePair(addr.lat, addr.lng);
                  return (
                    <div
                      key={addr.id}
                      className={`w-full rounded-2xl border p-3.5 transition ${
                        selected
                          ? hasCoords
                            ? 'border-[#0F7B33] bg-[#F5FBF6]'
                            : 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setSubmitError('');
                        }}
                        className="w-full text-right flex items-start justify-between gap-3"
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
                            {hasCoords ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0F7B33]">
                                <MapPin className="w-3 h-3" />
                                <span>دارای موقعیت نقشه</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-lg">
                                <AlertCircle className="w-3 h-3" />
                                <span>بدون لوکیشن نقشه</span>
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

                      {!hasCoords && (
                        <div className="mt-2.5 pt-2 border-t border-amber-200/70 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-amber-800">
                            برای ارسال سفارش توسط پیک، ثبت نقطه روی نقشه الزامی است.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFixingLocationAddr(addr);
                              setFixingCoords(null);
                              setFixingCoordsError('');
                              setSubmitError('');
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600 transition shrink-0"
                          >
                            ثبت موقعیت نقشه
                          </button>
                        </div>
                      )}
                    </div>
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
                </div>

                <div
                  className={`grid gap-2.5 ${
                    deliveryEval.methods.length >= 2 ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {deliveryEval.methods.map((method) => {
                    const selected = shippingMethod === method.id;
                    const isRecommended =
                      deliveryEval.recommendedShippingMethod === method.id;
                    const shortLabel =
                      method.id === 'express' ? 'ارسال سریع' : 'ارسال عادی';
                    const titleHint =
                      !method.available && method.disabledReason
                        ? method.disabledReason
                        : method.subtitle;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        data-testid={`shipping-method-${method.id}`}
                        disabled={!method.available}
                        aria-pressed={selected}
                        title={titleHint}
                        onClick={() => {
                          setShippingMethod(method.id);
                          setShippingStepError('');
                        }}
                        className={`relative rounded-2xl border px-3 py-3 flex items-center gap-2.5 text-right transition touch-manipulation ${
                          !method.available
                            ? 'border-slate-200 bg-slate-50 opacity-45 cursor-not-allowed'
                            : selected
                              ? 'border-[#0F7B33] bg-[#EFF7F1] ring-1 ring-[#0F7B33]/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        {selected && method.available && (
                          <span className="absolute top-2 left-2 w-4 h-4 rounded-full bg-[#0F7B33] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                        {isRecommended && method.available && !selected && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#E9F5EC] text-[#0F7B33] text-[9px] font-bold leading-none">
                            پیشنهادی
                          </span>
                        )}
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            selected && method.available
                              ? 'bg-white text-[#0F7B33]'
                              : 'bg-slate-50 text-slate-600'
                          }`}
                        >
                          {method.id === 'express' ? (
                            <Zap className="w-4.5 h-4.5" />
                          ) : (
                            <Truck className="w-4.5 h-4.5" />
                          )}
                        </span>
                        <span className="min-w-0 flex flex-col gap-0.5">
                          <span className="text-xs font-extrabold text-slate-900 leading-tight whitespace-nowrap">
                            {shortLabel}
                          </span>
                          <span className="text-[10px] font-bold text-[#0F7B33] tabular-nums leading-tight whitespace-nowrap">
                            {!method.available
                              ? 'غیرفعال'
                              : method.extraFee > 0
                                ? `+ ${formatToman(method.extraFee)}`
                                : 'تعرفه پایه'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {deliveryEval.hasColdChainItems && (
                  <div
                    data-testid="cold-items-shipping-notice"
                    className="rounded-xl bg-sky-50 border border-sky-200/80 px-3 py-2 flex items-start gap-2 text-[11px] font-semibold text-sky-800 leading-5"
                  >
                    <Snowflake className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
                    <span>
                      سفارش شما شامل <strong>کالای یخچالی</strong> است و با بسته‌بندی خنک، همراه با سایر اقلام در همان ارسال تحویل داده می‌شود.
                    </span>
                  </div>
                )}
                {deliveryEval.methods.some((m) => !m.available && m.disabledReason) && (
                  <p className="text-[11px] text-slate-500 leading-5">
                    {deliveryEval.methods
                      .filter((m) => !m.available && m.disabledReason)
                      .map((m) => m.disabledReason)
                      .slice(0, 1)
                      .join(' ')}
                  </p>
                )}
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
                        {(slot.deliveryDateLabel || slot.deliveryDateJalali) && (
                          <p className="text-[10px] font-bold opacity-85 mt-0.5 tabular-nums">
                            {slot.deliveryDateLabel ||
                              toPersianDigits(slot.deliveryDateJalali || '')}
                          </p>
                        )}
                        <p className="text-[11px] mt-0.5 tabular-nums">{slot.timeLabel}</p>
                        {slot.available && typeof slot.remainingCapacity === 'number' && (
                          <p className="text-[10px] text-[#0F7B33] font-semibold mt-1 tabular-nums">
                            ظرفیت: {toPersianDigits(slot.remainingCapacity)} سفارش
                          </p>
                        )}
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

            {/* Order Note with 1-Tap Courier Presets */}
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
              <div
                data-testid="checkout-note-presets"
                className="flex flex-wrap items-center gap-1.5 pt-0.5"
              >
                {ORDER_NOTE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setOrderNote((prev) => appendQuickOrderNote(prev, preset))}
                    className="px-2.5 py-1.5 rounded-xl bg-[#F4F9F5] border border-[#D4EAD9] text-[11px] font-semibold text-[#114222] hover:bg-[#E9F5EC] hover:border-[#0F7B33]/50 transition"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Send to Another Recipient */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <UserCheck className="w-4 h-4 text-[#0F7B33]" />
                  <span>ارسال برای شخص دیگر (تحویل‌گیرنده متفاوت)</span>
                </span>
                <input
                  type="checkbox"
                  data-testid="other-recipient-toggle"
                  checked={isOtherRecipient}
                  onChange={(e) => {
                    setIsOtherRecipient(e.target.checked);
                    if (!e.target.checked) {
                      setShippingStepError('');
                    }
                  }}
                  className="w-5 h-5 accent-[#0F7B33] rounded-md cursor-pointer"
                />
              </label>
              {isOtherRecipient && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
                  <div className="space-y-1">
                    <label
                      htmlFor="other-recipient-name"
                      className="text-[11px] font-bold text-slate-600"
                    >
                      نام و نام خانوادگی تحویل‌گیرنده
                    </label>
                    <input
                      id="other-recipient-name"
                      data-testid="other-recipient-name"
                      type="text"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="مثلاً: رضا محمدی"
                      className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="other-recipient-phone"
                      className="text-[11px] font-bold text-slate-600"
                    >
                      شماره موبایل تحویل‌گیرنده
                    </label>
                    <input
                      id="other-recipient-phone"
                      data-testid="other-recipient-phone"
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-xs sm:text-sm text-left focus:outline-none focus:border-[#0F7B33]"
                    />
                  </div>
                  <p className="sm:col-span-2 text-[11px] text-slate-500">
                    پیک هنگام تحویل با شماره تحویل‌گیرنده تماس می‌گیرد و پیامک‌های سفارش همچنان برای شما ارسال می‌شود.
                  </p>
                </div>
              )}
            </div>

            {/* Substitution Policy Selector */}
            <div
              data-testid="checkout-substitution-policy"
              className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <RefreshCw className="w-4 h-4 text-[#0F7B33]" />
                <span>اگر کالایی هنگام بسته‌بندی تمام شده بود چه کنیم؟</span>
              </div>
              <div className="space-y-2">
                {SUBSTITUTION_POLICY_OPTIONS.map((opt) => {
                  const active = substitutionPolicy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSubstitutionPolicy(opt.id)}
                      className={`w-full text-right rounded-2xl border p-3 flex items-center justify-between gap-3 transition ${
                        active
                          ? 'border-[#0F7B33] bg-[#F5FBF6]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-extrabold text-slate-900">{opt.title}</p>
                        <p className="text-[11px] text-slate-500 leading-4">{opt.subtitle}</p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-[#0F7B33]' : 'border-slate-300'
                        }`}
                      >
                        {active && <span className="w-2.5 h-2.5 rounded-full bg-[#0F7B33]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {shippingStepError && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-semibold flex items-start gap-2 leading-5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{shippingStepError}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="proceed-to-payment-btn"
            onClick={() => {
              if (!activeAddress) {
                setShippingStepError('لطفاً ابتدا یک آدرس تحویل انتخاب یا اضافه کنید.');
                return;
              }
              if (!isValidCoordinatePair(activeAddress.lat, activeAddress.lng)) {
                setShippingStepError('برای ادامه، موقعیت دقیق آدرس انتخاب‌شده را روی نقشه مشخص کنید.');
                setFixingLocationAddr(activeAddress);
                setFixingCoords(null);
                setFixingCoordsError('');
                return;
              }
              if (!activeSlot || !activeSlot.available) {
                setShippingStepError('لطفاً یک بازه زمانی تحویل فعال انتخاب کنید.');
                return;
              }
              const recipientCheck = validateOtherRecipient(
                isOtherRecipient,
                recipientName,
                recipientPhone
              );
              if (!recipientCheck.ok) {
                setShippingStepError(recipientCheck.error || 'اطلاعات تحویل‌گیرنده معتبر نیست.');
                return;
              }
              setShippingStepError('');
              setSubmitError('');
              setStep('payment');
              if (typeof window !== 'undefined') window.scrollTo(0, 0);
            }}
            className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:bg-[#0A5F26] touch-manipulation transition"
          >
            <span>ادامه به خلاصه سفارش و پرداخت</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      ) : (
        /* Step 3: Order Summary & Payment */
        <div className="max-w-xl mx-auto space-y-4">
          {/* Compact Shipping Recap */}
          {activeAddress && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-extrabold text-slate-900 truncate">
                  {activeAddress.label} ·{' '}
                  {shippingMethod === 'express' ? 'ارسال سریع' : 'ارسال عادی'}
                  {deliveryEval.hasColdChainItems ? ' (همراه با بسته‌بندی خنک)' : ''}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {activeAddress.city ? `${activeAddress.city}، ` : ''}
                  {activeAddress.addressLine}
                </p>
                {isOtherRecipient && recipientName.trim() && (
                  <p className="text-[11px] font-semibold text-slate-700 truncate">
                    تحویل‌گیرنده: {recipientName.trim()} ({recipientPhone.trim()})
                  </p>
                )}
                {activeSlot && (
                  <p className="text-[11px] font-semibold text-[#0F7B33] tabular-nums">
                    زمان تحویل: {activeSlot.dayLabel} ({activeSlot.timeLabel})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('checkout');
                  if (typeof window !== 'undefined') window.scrollTo(0, 0);
                }}
                className="px-3 h-8 rounded-xl bg-[#EFF7F1] border border-[#D4EAD9] text-[#0F7B33] text-[11px] font-bold shrink-0 hover:bg-[#E1F1E5] transition"
              >
                ویرایش
              </button>
            </div>
          )}

          <div className="space-y-4">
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
                {summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0 ? (
                  <div className="flex justify-between text-[#0F7B33]">
                    <span>تخفیف ترکیبی پکیج</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.bundleDiscountAmount)}
                    </span>
                  </div>
                ) : null}
                {(summary.couponDiscountAmount ?? 0) > 0 ? (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف کد</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.couponDiscountAmount || 0)}
                    </span>
                  </div>
                ) : summary.discountAmount > 0 && !(summary.bundleDiscountAmount && summary.bundleDiscountAmount > 0) ? (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(summary.discountAmount)}
                    </span>
                  </div>
                ) : null}
                {cashbackEval.eligible && (
                  <div className="flex justify-between text-[#0F7B33]">
                    <span>کش‌بک کیف پول (پس از تحویل)</span>
                    <span className="font-bold tabular-nums">
                      + {formatToman(cashbackEval.amount)}
                    </span>
                  </div>
                )}
                {estimatedLoyaltyEarn > 0 && (
                  <div className="flex justify-between text-emerald-700" data-testid="checkout-loyalty-earn-row">
                    <span>امتیاز باشگاه مشتریان (پس از تکمیل)</span>
                    <span className="font-bold tabular-nums">
                      + {formatNumericFa(estimatedLoyaltyEarn)} امتیاز
                    </span>
                  </div>
                )}
                {appliedLoyaltyDiscount > 0 && (
                  <div className="flex justify-between text-sky-700">
                    <span>تخفیف امتیاز باشگاه ({formatNumericFa(appliedLoyaltyPoints)} امتیاز)</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(appliedLoyaltyDiscount)}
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

            {/* Loyalty Club Points Redemption (strictly independent of wallet) */}
            {loyaltyConfig?.enabled && loyaltyPointsBalance > 0 && (
              <div
                className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
                data-testid="checkout-loyalty-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-slate-900">
                        استفاده از امتیاز باشگاه مشتریان
                      </p>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        موجودی امتیاز شما:{' '}
                        <strong className="text-sky-700">
                          {formatNumericFa(loyaltyPointsBalance)} امتیاز
                        </strong>{' '}
                        (جدا از کیف پول تومانی)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useLoyaltyPoints}
                    data-testid="checkout-loyalty-toggle"
                    disabled={localLoyaltyEval.maxPointsAllowed < (loyaltyConfig.minRedeemPoints || 1)}
                    onClick={() => {
                      const next = !useLoyaltyPoints;
                      setUseLoyaltyPoints(next);
                      if (next && loyaltyPointsInput <= 0) {
                        setLoyaltyPointsInput(localLoyaltyEval.maxPointsAllowed);
                      }
                    }}
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition shrink-0 disabled:opacity-40 ${
                      useLoyaltyPoints ? 'bg-sky-600 justify-start' : 'bg-slate-300 justify-end'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {localLoyaltyEval.maxPointsAllowed < (loyaltyConfig.minRedeemPoints || 1) ? (
                  <p className="text-[11px] text-slate-500">
                    حداقل امتیاز قابل استفاده در هر سفارش{' '}
                    {formatNumericFa(loyaltyConfig.minRedeemPoints)} امتیاز است.
                  </p>
                ) : useLoyaltyPoints ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={loyaltyConfig.minRedeemPoints}
                        max={localLoyaltyEval.maxPointsAllowed}
                        value={loyaltyPointsInput || ''}
                        onChange={(e) => {
                          const v = Math.floor(Number(e.target.value) || 0);
                          setLoyaltyPointsInput(Math.max(0, Math.min(localLoyaltyEval.maxPointsAllowed, v)));
                        }}
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-sky-500"
                        placeholder="تعداد امتیاز"
                      />
                      <button
                        type="button"
                        onClick={() => setLoyaltyPointsInput(localLoyaltyEval.maxPointsAllowed)}
                        className="px-3 py-2 rounded-xl bg-sky-50 text-sky-700 text-[11px] font-bold border border-sky-200 whitespace-nowrap"
                      >
                        حداکثر ({formatNumericFa(localLoyaltyEval.maxPointsAllowed)})
                      </button>
                    </div>
                    {localLoyaltyEval.ok && appliedLoyaltyDiscount > 0 ? (
                      <p className="text-[11px] font-bold text-sky-700 tabular-nums">
                        تخفیف اعمال‌شده: {formatToman(appliedLoyaltyDiscount)} (تأیید نهایی در سرور انجام می‌شود)
                      </p>
                    ) : (
                      <p className="text-[11px] text-rose-600">
                        {serverLoyaltyPreview?.message || localLoyaltyEval.message}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    امکان تبدیل تا {formatNumericFa(localLoyaltyEval.maxPointsAllowed)} امتیاز (معادل{' '}
                    {formatToman(localLoyaltyEval.maxDiscountToman)}) در این سفارش
                  </p>
                )}
              </div>
            )}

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
                          برای کسر خودکار از مبلغ سبد خرید فعال کنید (مابقی پرداخت آنلاین)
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
                    مبلغ پرداخت آنلاین: ۰ تومان
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {walletSplit.walletUsed > 0 && (
                    <p className="text-[11px] font-bold text-slate-600 pt-1">
                      روش پرداخت مبلغ باقی‌مانده ({formatToman(walletSplit.remainingPayable)}):
                    </p>
                  )}
                  <div
                    className={`grid gap-2 ${
                      availableGateways.length >= 3
                        ? 'grid-cols-3'
                        : availableGateways.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-1'
                    }`}
                  >
                    {availableGateways.map((gw) => {
                      const isDisabled = Boolean(
                        remoteConfig.pluginDetected && remotePayment && !gw.enabled
                      );
                      const selected =
                        !isDisabled &&
                        paymentMethod === 'online' &&
                        activeGatewayOption?.id === gw.id;
                      const shortName = getGatewayShortName(gw.id);
                      const accessibleTitle = isDisabled
                        ? `${gw.title} (غیرفعال)`
                        : gw.sandbox
                          ? `${gw.title} (آزمایشی)`
                          : gw.title;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          data-testid={`payment-gateway-${gw.id}`}
                          disabled={isDisabled}
                          aria-pressed={selected}
                          aria-label={accessibleTitle}
                          title={accessibleTitle}
                          onClick={() => {
                            if (isDisabled) return;
                            setPaymentMethod('online');
                            setSelectedGateway(gw.id);
                          }}
                          className={`relative rounded-2xl border px-2 py-2.5 min-h-[78px] flex flex-col items-center justify-center gap-1.5 transition touch-manipulation ${
                            isDisabled
                              ? 'border-slate-200 bg-slate-50 opacity-45 cursor-not-allowed'
                              : selected
                                ? 'border-[#0F7B33] bg-[#F3FAF5] ring-1 ring-[#0F7B33]/20'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          {selected && (
                            <span className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-[#0F7B33] text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" strokeWidth={3} />
                            </span>
                          )}
                          {gw.sandbox && !isDisabled && (
                            <span className="absolute top-1.5 right-1.5 px-1 py-0.5 rounded bg-amber-100 text-amber-800 text-[8px] font-bold leading-none">
                              تست
                            </span>
                          )}
                          <PaymentGatewayLogo id={gw.id} />
                          <span className="text-[11px] font-bold text-slate-900 leading-tight text-center whitespace-nowrap">
                            {shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-semibold flex items-start gap-2 leading-5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="button"
              data-testid="submit-order-btn"
              disabled={isSubmitting}
              onClick={handleSubmitOrder}
              className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:bg-[#0A5F26] touch-manipulation disabled:opacity-60 transition"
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

      {/* Mandatory Map Coordinates Modal for Existing Addresses */}
      {fixingLocationAddr && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تکمیل موقعیت تحویل روی نقشه"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-3.5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {fixingLocationAddr.label?.trim()
                    ? `ثبت موقعیت روی نقشه (${fixingLocationAddr.label.trim()})`
                    : 'ثبت موقعیت آدرس روی نقشه'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  برای مسیریابی دقیق پیک زبیلو، نقطه تحویل این آدرس را روی نقشه مشخص کنید.
                </p>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره ثبت موقعیت"
                onClick={() => setFixingLocationAddr(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 leading-5">
              {fixingLocationAddr.city ? `${fixingLocationAddr.city}، ` : ''}
              {fixingLocationAddr.addressLine}
            </div>

            <form onSubmit={handleSaveFixedLocation} className="space-y-3">
              <AddressMapPicker
                lat={fixingCoords?.lat}
                lng={fixingCoords?.lng}
                onChangeLocation={(coords) => {
                  setFixingCoords(coords);
                  setFixingCoordsError('');
                }}
              />

              {fixingCoordsError && (
                <p role="alert" className="text-xs text-rose-600 font-semibold">
                  {fixingCoordsError}
                </p>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] transition"
              >
                ذخیره موقعیت نقشه و ادامه خرید
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
