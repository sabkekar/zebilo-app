import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ClipboardList,
  Home,
  LayoutGrid,
  Search,
  User,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { AppUpdateModal } from './components/AppUpdateModal';
import { CartCheckoutView } from './components/CartCheckoutView';
import { CategoriesView } from './components/CategoriesView';
import { HomeView } from './components/HomeView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OnboardingAuthScreen } from './components/OnboardingAuthScreen';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { ProfileView } from './components/ProfileView';
import { QuickBuyView } from './components/QuickBuyView';
import { SearchView } from './components/SearchView';
import { ZabiloAnimatedSplash } from './components/ZabiloAnimatedSplash';
import { ZabiloBasketBadgeIcon } from './components/ZabiloVisuals';
import { SEED_REMOTE_CONFIG } from './data/seedCatalog';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  applyWebInAppUpdate,
  cancelInAppApkDownload,
  checkForAppUpdate,
  dismissUpdateVersion,
  getDismissedUpdateVersion,
  getInstalledAppVersion,
  hasNativeApkInstaller,
  openAndroidInstallSettings,
  startNativeApkUpdate,
  type InAppUpdateProgress,
} from './lib/appUpdate';
import {
  initializePushNotifications,
  openExternalPushUrl,
  setCustomerPushConsent,
  syncPushRegistration,
  unregisterPushOnLogout,
} from './lib/pushNotifications';
import {
  APP_VERSION,
  applyCartQuantityDelta,
  applyCartQuantitySet,
  calculateCartSummary,
  evaluateAppUpdate,
  mergeCatalogProducts,
  normalizeIranPhone,
  popNavigationStack,
  pushNavigationStack,
  resolveBannerAction,
  resolvePushDestination,
  sanitizeSafeUpdateUrl,
  shouldTriggerHorizontalSwipeBack,
  toPersianDigits,
  type ActiveAppRoute,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type AppPromoBanner,
  type AppUpdateEvaluation,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type OrderStatus,
  type PushNotificationData,
  type PushNotificationItem,
  type ZabiloRemoteConfig,
} from './lib/storeLogic';
import {
  cancelPendingOrder,
  fetchPushNotifications,
  fetchStoreProductsByFilter,
  getAqayepardakhtPaymentStatus,
  getCachedPushNotifications,
  getCustomerAddresses,
  getPushConsent,
  getRemoteConfig,
  getSessionStatus,
  getStoreCatalog,
  getStoreOrders,
  getUserProfile,
  getWalletSummary,
  isNativeCapacitorRuntime,
  logoutSession,
  markPushNotificationReadLocal,
  retryAqayepardakhtPayment,
  saveCustomerAddresses,
  syncOrderToWp,
  trackPushNotificationOpen,
  updateUserProfile,
} from './lib/zabiloApi';

type ActiveRoute = ActiveAppRoute;

export default function App() {
  const isOnline = useOnlineStatus();

  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';
  const skipSplash =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('nosplash') === '1';

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(isAutostart);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(!isAutostart);
  const [showSplash, setShowSplash] = useState<boolean>(() => !skipSplash);
  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const [userName, setUserName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('zabilo_user_name') || 'کاربر زبیلو';
    }
    return 'کاربر زبیلو';
  });

  const [userPhone, setUserPhone] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('zabilo_user_phone') || '';
    }
    return '';
  });

  const [userEmail, setUserEmail] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('zabilo_user_email') || '';
    }
    return '';
  });

  const [userAvatar, setUserAvatar] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('zabilo_user_avatar') || '';
    }
    return '';
  });

  const [walletBalance, setWalletBalance] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = Number(window.localStorage.getItem('zabilo_user_wallet') || '0');
      return Number.isFinite(saved) && saved >= 0 ? saved : 0;
    }
    return 0;
  });

  const [routeStack, setRouteStack] = useState<ActiveRoute[]>(['home']);
  const route = routeStack[routeStack.length - 1] || 'home';
  const [selectedProduct, setSelectedProduct] = useState<AppProduct | null>(null);
  const [searchInitQuery, setSearchInitQuery] = useState('');
  const [searchInitCategory, setSearchInitCategory] = useState<string | undefined>(
    undefined
  );
  const [ordersFilter, setOrdersFilter] = useState<OrderStatus | 'all'>('all');

  const [products, setProducts] = useState<AppProduct[]>([]);
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [remoteConfig, setRemoteConfig] =
    useState<ZabiloRemoteConfig>(SEED_REMOTE_CONFIG);
  const [catalogSource, setCatalogSource] = useState<
    'wordpress' | 'unconfigured' | 'error'
  >('unconfigured');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoadingFilterProducts, setIsLoadingFilterProducts] = useState(false);
  const loadedFilterKeysRef = useRef<Set<string>>(new Set());

  const [orders, setOrders] = useState<AppOrder[]>([]);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedPhone = window.localStorage.getItem('zabilo_user_phone') || '';
        const phoneKey = storedPhone
          ? `zabilo_addresses_${normalizeIranPhone(storedPhone)}`
          : 'zabilo_addresses_v1';
        const raw =
          window.localStorage.getItem(phoneKey) ||
          window.localStorage.getItem('zabilo_addresses_v1');
        if (raw) return JSON.parse(raw) as DeliveryAddress[];
      } catch {
        // Ignore parse error
      }
    }
    return [];
  });
  const [appliedCoupon, setAppliedCoupon] = useState<CouponInfo | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('zabilo_favorites_v1');
        if (raw) return new Set(JSON.parse(raw) as number[]);
      } catch {
        // Ignore parse error
      }
    }
    return new Set();
  });

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('zabilo_cart_v1');
        if (raw) return JSON.parse(raw) as CartItem[];
      } catch {
        // Ignore parse error
      }
    }
    return [];
  });

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pushNotifications, setPushNotifications] = useState<PushNotificationItem[]>(() =>
    getCachedPushNotifications()
  );
  const [pushLoading, setPushLoading] = useState(false);
  const [pushConsent, setPushConsentState] = useState<boolean>(() => getPushConsent());
  const [pushConsentMessage, setPushConsentMessage] = useState('');
  const [foregroundPushToast, setForegroundPushToast] = useState<PushNotificationItem | null>(
    null
  );
  const [walletOpenSignal, setWalletOpenSignal] = useState(0);
  const [installedAppVersion] = useState<string>(() => getInstalledAppVersion());
  const [updateEvaluation, setUpdateEvaluation] = useState<AppUpdateEvaluation>(() =>
    evaluateAppUpdate(getInstalledAppVersion(), SEED_REMOTE_CONFIG.appUpdate)
  );
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<InAppUpdateProgress>({
    status: 'idle',
    progress: 0,
  });
  const [isNativeAndroidUpdate, setIsNativeAndroidUpdate] = useState(() =>
    hasNativeApkInstaller()
  );
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckFeedback, setUpdateCheckFeedback] = useState('');
  const [backExitNotice, setBackExitNotice] = useState(false);
  const [pendingPushTap, setPendingPushTap] = useState<PushNotificationData | null>(null);
  const [pendingPaymentReturnOid, setPendingPaymentReturnOid] = useState<number | null>(null);
  const nativeUpdateUnsubscribeRef = useRef<(() => void) | null>(null);
  const productsRef = useRef<AppProduct[]>(products);
  const categoriesRef = useRef<AppCategory[]>(categories);
  const userPhoneRef = useRef<string>(userPhone);
  const routeStackRef = useRef<ActiveRoute[]>(routeStack);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);
  const isCheckingSessionRef = useRef<boolean>(isCheckingSession);
  const isSyncingRef = useRef<boolean>(isSyncing);
  const lastRootBackAtRef = useRef<number>(0);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  useEffect(() => {
    userPhoneRef.current = userPhone;
  }, [userPhone]);

  useEffect(() => {
    routeStackRef.current = routeStack;
  }, [routeStack]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    isCheckingSessionRef.current = isCheckingSession;
  }, [isCheckingSession]);

  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('zabilo_cart_v1', JSON.stringify(cartItems));
      } catch {
        // Ignore quota error
      }
    }
  }, [cartItems]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const phoneKey = userPhone
          ? `zabilo_addresses_${normalizeIranPhone(userPhone)}`
          : 'zabilo_addresses_v1';
        window.localStorage.setItem(phoneKey, JSON.stringify(addresses));
      } catch {
        // Ignore quota error
      }
    }
  }, [addresses, userPhone]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'zabilo_favorites_v1',
          JSON.stringify([...favoriteIds])
        );
      } catch {
        // Ignore quota error
      }
    }
  }, [favoriteIds]);

  const loadCatalogAndOrders = useCallback(async (forceSync = false) => {
    setIsSyncing(true);
    if (forceSync) {
      loadedFilterKeysRef.current.clear();
    }
    try {
      const [catData, loadedOrders, loadedRemoteConfig] = await Promise.all([
        getStoreCatalog(forceSync),
        getStoreOrders(),
        getRemoteConfig(),
      ]);

      const syncedProds = Array.isArray(catData.products) ? catData.products : [];
      setProducts((prev) =>
        forceSync || prev.length === 0 ? syncedProds : mergeCatalogProducts(prev, syncedProds)
      );
      setCategories(Array.isArray(catData.categories) ? catData.categories : []);
      setCatalogSource(catData.source);

      if (Array.isArray(loadedOrders)) {
        setOrders(loadedOrders);
      }
      if (loadedRemoteConfig) {
        setRemoteConfig(loadedRemoteConfig);
        const checked = await checkForAppUpdate(loadedRemoteConfig.appUpdate);
        setUpdateEvaluation(checked.evaluation);
        setIsNativeAndroidUpdate(checked.isNativeAndroid);
        if (checked.evaluation.forceUpdate) {
          setUpdateProgress({ status: 'idle', progress: 0 });
          setUpdateModalOpen(true);
        } else if (
          checked.evaluation.hasUpdate &&
          getDismissedUpdateVersion() !== checked.evaluation.latestVersion
        ) {
          setUpdateProgress({ status: 'idle', progress: 0 });
          setUpdateModalOpen(true);
        }
      }
    } catch {
      // Keep existing state on transient network error
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndOrders(false);
    return () => {
      nativeUpdateUnsubscribeRef.current?.();
      nativeUpdateUnsubscribeRef.current = null;
    };
  }, [loadCatalogAndOrders]);

  const handleManualUpdateCheck = useCallback(async () => {
    setIsCheckingUpdate(true);
    setUpdateCheckFeedback('');
    try {
      const checked = await checkForAppUpdate();
      setUpdateEvaluation(checked.evaluation);
      setIsNativeAndroidUpdate(checked.isNativeAndroid);
      if (checked.evaluation.hasUpdate) {
        setUpdateProgress({ status: 'idle', progress: 0 });
        setUpdateModalOpen(true);
      } else {
        setUpdateCheckFeedback(
          `شما از آخرین نسخه زبیلو (${toPersianDigits(checked.evaluation.currentVersion || APP_VERSION)}) استفاده می‌کنید.`
        );
      }
    } catch {
      setUpdateCheckFeedback('بررسی نسخه جدید انجام نشد. لطفاً اتصال اینترنت را بررسی کنید.');
    } finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  const handleStartInAppUpdate = useCallback(() => {
    const isNative =
      isNativeAndroidUpdate || hasNativeApkInstaller() || isNativeCapacitorRuntime();
    if (isNative) {
      if (!updateEvaluation.apkUrl) {
        setUpdateProgress({
          status: 'error',
          progress: 0,
          message:
            'لینک مستقیم فایل نسخه جدید (HTTPS .apk) در تنظیمات نسخه پیشخوان وردپرس ثبت نشده است.',
        });
        return;
      }
      if (!hasNativeApkInstaller()) {
        const safeUrl = sanitizeSafeUpdateUrl(updateEvaluation.apkUrl);
        if (safeUrl) {
          openExternalPushUrl(safeUrl);
          return;
        }
        setUpdateProgress({
          status: 'error',
          progress: 0,
          message: 'نصب خودکار در این نسخه در دسترس نیست. لطفاً فایل APK را مستقیم دانلود کنید.',
        });
        return;
      }
      nativeUpdateUnsubscribeRef.current?.();
      nativeUpdateUnsubscribeRef.current = startNativeApkUpdate(
        updateEvaluation.apkUrl,
        (next) => {
          setUpdateProgress(next);
        }
      );
      return;
    }

    void applyWebInAppUpdate((next) => {
      setUpdateProgress(next);
    });
  }, [isNativeAndroidUpdate, updateEvaluation.apkUrl]);

  const handleDownloadApkDirect = useCallback((rawApkUrl: string) => {
    const safeUrl = sanitizeSafeUpdateUrl(rawApkUrl);
    if (!safeUrl || typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = safeUrl;
    link.rel = 'noopener noreferrer';
    link.download = `zabilo-${updateEvaluation.latestVersion}.apk`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [updateEvaluation.latestVersion]);

  const refreshPushInbox = useCallback(async () => {
    setPushLoading(true);
    try {
      const items = await fetchPushNotifications(25);
      setPushNotifications(items);
    } finally {
      setPushLoading(false);
    }
  }, []);

  const pushRoute = useCallback((next: ActiveRoute) => {
    setRouteStack((prev) => {
      const updated = pushNavigationStack(prev, next);
      routeStackRef.current = updated;
      return updated;
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleOpenPushDestination = useCallback((payload: PushNotificationData) => {
    const dest = resolvePushDestination(payload);
    setNotificationsOpen(false);
    setForegroundPushToast(null);

    if (dest.kind === 'product') {
      const matched = productsRef.current.find(
        (p) => p.wpProductId === dest.productId || p.id === dest.productId
      );
      if (matched) {
        setSelectedProduct(matched);
        pushRoute('product-detail');
        return;
      }
      setSearchInitQuery('');
      setSearchInitCategory(undefined);
      pushRoute('search');
      return;
    }

    if (dest.kind === 'category') {
      const matchedCat = categoriesRef.current.find(
        (c) =>
          c.id === dest.categoryId ||
          c.slug === dest.categoryId ||
          (c.wpCategoryId !== undefined && String(c.wpCategoryId) === dest.categoryId)
      );
      const targetCatId = matchedCat?.id || dest.categoryId;
      setSearchInitQuery('');
      setSearchInitCategory(targetCatId);
      pushRoute('search');
      void ensureProductsForFilter({ categoryId: targetCatId });
      return;
    }

    if (dest.kind === 'order') {
      setOrdersFilter('all');
      pushRoute('orders');
      void loadCatalogAndOrders(true);
      return;
    }

    if (dest.kind === 'wallet') {
      setWalletOpenSignal((prev) => prev + 1);
      pushRoute('profile');
      return;
    }

    if (dest.kind === 'url') {
      openExternalPushUrl(dest.url);
      return;
    }

    pushRoute('home');
  }, [loadCatalogAndOrders, pushRoute]);

  useEffect(() => {
    let cleanup = () => {};
    void initializePushNotifications({
      getPhone: () => userPhoneRef.current,
      onForegroundNotification: (item) => {
        setPushNotifications(getCachedPushNotifications());
        setForegroundPushToast(item);
      },
      onNotificationTap: (payload) => {
        setPushNotifications(getCachedPushNotifications());
        const dest = resolvePushDestination(payload);
        if (
          isCheckingSessionRef.current ||
          !isAuthenticatedRef.current ||
          ((dest.kind === 'product' || dest.kind === 'category') &&
            productsRef.current.length === 0 &&
            isSyncingRef.current)
        ) {
          setPendingPushTap(payload);
          return;
        }
        handleOpenPushDestination(payload);
      },
    }).then((fn) => {
      cleanup = fn;
    });
    void refreshPushInbox();
    return () => cleanup();
  }, [handleOpenPushDestination, refreshPushInbox]);

  useEffect(() => {
    if (!pendingPushTap) return;
    if (isCheckingSession || !isAuthenticated) return;
    const dest = resolvePushDestination(pendingPushTap);
    if (
      (dest.kind === 'product' || dest.kind === 'category') &&
      products.length === 0 &&
      isSyncing
    ) {
      return;
    }
    const payload = pendingPushTap;
    setPendingPushTap(null);
    handleOpenPushDestination(payload);
  }, [
    pendingPushTap,
    isCheckingSession,
    isAuthenticated,
    products.length,
    isSyncing,
    handleOpenPushDestination,
  ]);

  useEffect(() => {
    if (!foregroundPushToast) return;
    const timer = window.setTimeout(() => {
      setForegroundPushToast(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [foregroundPushToast]);

  useEffect(() => {
    if (isAuthenticated && userPhone) {
      void syncPushRegistration(userPhone);
    }
  }, [isAuthenticated, userPhone]);

  useEffect(() => {
    let active = true;
    const syncProfile = async () => {
      if (!isAuthenticated) {
        try {
          const sess = await getSessionStatus().catch(() => ({
            authenticated: false as const,
          }));
          if (!active) return;
          if (!sess.authenticated) {
            setIsCheckingSession(false);
            return;
          }
          if (sess.customer?.name) {
            setUserName(sess.customer.name);
            window.localStorage.setItem('zabilo_user_name', sess.customer.name);
          }
          if (sess.customer?.phone) {
            setUserPhone(sess.customer.phone);
            window.localStorage.setItem('zabilo_user_phone', sess.customer.phone);
          }
          if (typeof sess.customer?.email === 'string') {
            setUserEmail(sess.customer.email);
            window.localStorage.setItem('zabilo_user_email', sess.customer.email);
          }
          if (typeof sess.customer?.avatar === 'string') {
            setUserAvatar(sess.customer.avatar);
            window.localStorage.setItem('zabilo_user_avatar', sess.customer.avatar);
          }
          if (typeof sess.customer?.walletBalance === 'number') {
            setWalletBalance(sess.customer.walletBalance);
            window.localStorage.setItem(
              'zabilo_user_wallet',
              String(sess.customer.walletBalance)
            );
          }
          if (Array.isArray(sess.customer?.addresses)) {
            setAddresses(sess.customer.addresses);
          }
          setIsAuthenticated(true);
        } finally {
          if (active) {
            setIsCheckingSession(false);
          }
        }
        return;
      }

      setIsCheckingSession(false);

      const [prof, remoteAddresses, remoteOrders, remoteWallet] = await Promise.all([
        getUserProfile().catch(() => ({ ok: false as const })),
        getCustomerAddresses().catch(() => null),
        getStoreOrders().catch(() => null),
        getWalletSummary().catch(() => null),
      ]);
      if (!active) return;

      if (prof.ok && prof.customer) {
        if (prof.customer.name) {
          setUserName(prof.customer.name);
          window.localStorage.setItem('zabilo_user_name', prof.customer.name);
        }
        if (prof.customer.phone) {
          setUserPhone(prof.customer.phone);
          window.localStorage.setItem('zabilo_user_phone', prof.customer.phone);
        }
        if (typeof prof.customer.email === 'string') {
          setUserEmail(prof.customer.email);
          window.localStorage.setItem('zabilo_user_email', prof.customer.email);
        }
        if (typeof prof.customer.avatar === 'string') {
          setUserAvatar(prof.customer.avatar);
          window.localStorage.setItem('zabilo_user_avatar', prof.customer.avatar);
        }
        if (typeof prof.customer.walletBalance === 'number') {
          setWalletBalance(prof.customer.walletBalance);
          window.localStorage.setItem(
            'zabilo_user_wallet',
            String(prof.customer.walletBalance)
          );
        }
      }

      if (remoteWallet && typeof remoteWallet.balance === 'number') {
        setWalletBalance(remoteWallet.balance);
        window.localStorage.setItem('zabilo_user_wallet', String(remoteWallet.balance));
      }

      if (Array.isArray(remoteAddresses) && (remoteAddresses.length > 0 || prof.ok)) {
        setAddresses(remoteAddresses);
      } else if (prof.ok && Array.isArray(prof.customer?.addresses)) {
        setAddresses(prof.customer.addresses);
      }

      if (Array.isArray(remoteOrders)) {
        setOrders(remoteOrders);
      }
    };
    void syncProfile();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const cartQuantities = useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of cartItems) {
      map[item.product.id] = item.quantity;
    }
    return map;
  }, [cartItems]);

  const cartSummary = useMemo(
    () =>
      calculateCartSummary(cartItems, appliedCoupon, 0, {
        freeShippingThreshold: remoteConfig.delivery.freeShippingThreshold,
        standardDeliveryFee: remoteConfig.delivery.standardDeliveryFee,
      }),
    [cartItems, appliedCoupon, remoteConfig.delivery]
  );

  const handleUpdateCartQty = (product: AppProduct, delta: number) => {
    setCartItems((prev) => applyCartQuantityDelta(prev, product, delta));
  };

  const handleSetCartQty = (product: AppProduct, qty: number) => {
    setCartItems((prev) => applyCartQuantitySet(prev, product, qty));
  };

  const handleToggleFavorite = (productId: number) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const navigateTo = pushRoute;

  const handleBackStep = useCallback(
    (source: 'system' | 'swipe' | 'ui' = 'ui'): 'handled' | 'confirm_exit' | 'exit' => {
      if (updateModalOpen && !updateEvaluation.forceUpdate) {
        setUpdateModalOpen(false);
        return 'handled';
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        return 'handled';
      }

      if (typeof window !== 'undefined') {
        const closeEv = new CustomEvent('zabilo-close-overlay', { cancelable: true });
        window.dispatchEvent(closeEv);
        if (closeEv.defaultPrevented) {
          return 'handled';
        }
      }

      const popped = popNavigationStack(routeStackRef.current);
      if (!popped.atRoot) {
        routeStackRef.current = popped.nextStack;
        setRouteStack(popped.nextStack);
        setBackExitNotice(false);
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return 'handled';
      }

      if (source !== 'system') {
        return 'handled';
      }

      const now = Date.now();
      if (now - lastRootBackAtRef.current < 2000) {
        lastRootBackAtRef.current = 0;
        setBackExitNotice(false);
        return 'exit';
      }

      lastRootBackAtRef.current = now;
      setBackExitNotice(true);
      return 'confirm_exit';
    },
    [notificationsOpen, updateEvaluation.forceUpdate, updateModalOpen]
  );

  useEffect(() => {
    if (!backExitNotice) return;
    const timer = window.setTimeout(() => setBackExitNotice(false), 2000);
    return () => window.clearTimeout(timer);
  }, [backExitNotice]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      __zabiloHandleSystemBack?: () => 'handled' | 'confirm_exit' | 'exit';
    };
    win.__zabiloHandleSystemBack = () => {
      if (!isAuthenticated) {
        const closeEv = new CustomEvent('zabilo-close-overlay', { cancelable: true });
        window.dispatchEvent(closeEv);
        return closeEv.defaultPrevented ? 'handled' : 'exit';
      }
      return handleBackStep('system');
    };
    return () => {
      delete win.__zabiloHandleSystemBack;
    };
  }, [handleBackStep, isAuthenticated]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    try {
      const currentState = window.history.state as { zabiloGuard?: boolean } | null;
      if (!currentState?.zabiloGuard) {
        window.history.pushState({ zabiloGuard: true }, '');
      }
    } catch {
      // Ignore restricted history environments
    }

    const onPopState = () => {
      const outcome = handleBackStep('system');
      if (outcome !== 'exit') {
        try {
          window.history.pushState({ zabiloGuard: true }, '');
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleBackStep, isAuthenticated]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    let startX: number | null = null;
    let startY: number | null = null;
    let startTime = 0;

    const shouldSkipSwipeTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (target.closest('input, textarea, select, [data-no-swipe-back], .leaflet-container')) {
        return true;
      }
      let cur: Element | null = target;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const style = window.getComputedStyle(cur);
        const overflowX = style.overflowX;
        if (
          (overflowX === 'auto' || overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 6
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || shouldSkipSwipeTarget(e.target)) {
        startX = null;
        startY = null;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (startX === null || startY === null || e.changedTouches.length === 0) {
        return;
      }
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const deltaX = endX - startX;
      const deltaY = endY - startY;
      const elapsedMs = Date.now() - startTime;
      startX = null;
      startY = null;

      if (shouldTriggerHorizontalSwipeBack({ deltaX, deltaY, elapsedMs })) {
        handleBackStep('swipe');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [handleBackStep, isAuthenticated]);

  const ensureProductsForFilter = useCallback(
    async (params: { categoryId?: string; search?: string }) => {
      const cleanCatId = (params.categoryId || '').trim();
      const cleanSearch = (params.search || '').trim();
      if (!cleanCatId && cleanSearch.length < 2) return;

      const matchedCat = cleanCatId
        ? categoriesRef.current.find(
            (c) =>
              c.id === cleanCatId ||
              c.slug === cleanCatId ||
              (c.wpCategoryId !== undefined && String(c.wpCategoryId) === cleanCatId) ||
              c.name === cleanCatId
          )
        : undefined;

      const catCacheKey = matchedCat
        ? String(matchedCat.wpCategoryId || matchedCat.id || matchedCat.slug || cleanCatId)
        : cleanCatId;
      const cacheKey = `cat:${catCacheKey}|q:${cleanSearch.toLowerCase()}`;
      if (loadedFilterKeysRef.current.has(cacheKey)) return;

      setIsLoadingFilterProducts(true);
      try {
        const res = await fetchStoreProductsByFilter({
          categoryId: matchedCat?.id || cleanCatId || undefined,
          slug: matchedCat?.slug,
          wpCategoryId: matchedCat?.wpCategoryId,
          categoryName: matchedCat?.name,
          search: cleanSearch || undefined,
        });
        if (res.ok) {
          loadedFilterKeysRef.current.add(cacheKey);
          if (res.products.length > 0) {
            setProducts((prev) => mergeCatalogProducts(prev, res.products));
          }
        }
      } finally {
        setIsLoadingFilterProducts(false);
      }
    },
    []
  );

  const handleOpenSearch = (query = '', categoryId?: string) => {
    setSearchInitQuery(query);
    setSearchInitCategory(categoryId);
    navigateTo('search');
    if (categoryId || query.trim().length >= 2) {
      void ensureProductsForFilter({ categoryId, search: query });
    }
  };

  const handleOpenCategory = (categoryId: string, categoryName?: string) => {
    const matchedCat = categories.find(
      (c) =>
        c.id === categoryId ||
        c.slug === categoryId ||
        (c.wpCategoryId !== undefined && String(c.wpCategoryId) === categoryId) ||
        (categoryName ? c.name === categoryName : false)
    );
    handleOpenSearch('', matchedCat?.id || categoryId);
  };

  const handleOpenProduct = (product: AppProduct) => {
    setSelectedProduct(product);
    navigateTo('product-detail');
  };

  const handleOpenBanner = (banner: AppPromoBanner) => {
    const action = resolveBannerAction(banner);
    if (action.kind === 'product') {
      const target = products.find(
        (p) => p.wpProductId === action.productId || p.id === action.productId
      );
      if (target) {
        handleOpenProduct(target);
        return;
      }
      handleOpenSearch('');
      return;
    }
    if (action.kind === 'category') {
      handleOpenSearch('', action.categoryId);
      return;
    }
    handleOpenSearch('');
  };

  const favoriteProducts = useMemo(
    () => products.filter((p) => favoriteIds.has(p.id)),
    [products, favoriteIds]
  );

  const handleAddAddress = (addr: DeliveryAddress) => {
    setAddresses((prev) => {
      const next = addr.isDefault
        ? [...prev.map((a) => ({ ...a, isDefault: false })), addr]
        : [...prev, addr];
      void saveCustomerAddresses(next);
      return next;
    });
  };

  const handleUpdateAddress = (updated: DeliveryAddress) => {
    setAddresses((prev) => {
      const next = prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a));
      void saveCustomerAddresses(next);
      return next;
    });
  };

  const handleWalletBalanceSync = useCallback((bal: number) => {
    setWalletBalance(bal);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('zabilo_user_wallet', String(bal));
    }
  }, []);

  const handleSyncOrderToWp = async (orderId: string) => {
    const data = await syncOrderToWp(orderId);
    if (data.order) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order! : o))
      );
    }
  };

  const applyPaymentReturnCheck = useCallback(
    async (wpOrderId: number, switchToOrders = true) => {
      if (!wpOrderId || wpOrderId <= 0) return;
      const res = await getAqayepardakhtPaymentStatus(wpOrderId);
      if (res.order) {
        setOrders((prev) => {
          const exists = prev.some(
            (o) => o.wpOrderId === res.order!.wpOrderId || o.id === res.order!.id
          );
          return exists
            ? prev.map((o) =>
                o.wpOrderId === res.order!.wpOrderId || o.id === res.order!.id ? res.order! : o
              )
            : [res.order!, ...prev];
        });
      }
      if (typeof res.walletBalance === 'number') {
        handleWalletBalanceSync(res.walletBalance);
      }
      if (switchToOrders) {
        setOrdersFilter('all');
        navigateTo('orders');
      }
    },
    [handleWalletBalanceSync, navigateTo]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('zabilo_payment') === 'result') {
        const oidNum = Number(params.get('oid') || 0);
        if (oidNum > 0) {
          setPendingPaymentReturnOid(oidNum);
        }
        params.delete('zabilo_payment');
        params.delete('status');
        params.delete('oid');
        params.delete('tracking');
        const nextQuery = params.toString();
        const nextUrl =
          window.location.pathname +
          (nextQuery ? `?${nextQuery}` : '') +
          window.location.hash;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
      const nativeRetJson = window.ZabiloNativePush?.consumePendingPaymentReturn?.();
      if (nativeRetJson && nativeRetJson.trim()) {
        const parsed = JSON.parse(nativeRetJson) as { oid?: string | number };
        const oidNum = Number(parsed?.oid || 0);
        if (oidNum > 0) {
          setPendingPaymentReturnOid(oidNum);
        }
      }
    } catch {
      // Ignore malformed payment return query
    }

    const onPaymentReturn = (ev: Event) => {
      const detail = (ev as CustomEvent<{ oid?: string | number }>).detail;
      const oidNum = Number(detail?.oid || 0);
      if (oidNum <= 0) return;
      if (isAuthenticatedRef.current && !isCheckingSessionRef.current) {
        const activeRoute = routeStackRef.current[routeStackRef.current.length - 1];
        void applyPaymentReturnCheck(
          oidNum,
          activeRoute !== 'checkout' && activeRoute !== 'cart'
        );
      } else {
        setPendingPaymentReturnOid(oidNum);
      }
    };

    window.addEventListener('zabilo-payment-return', onPaymentReturn);
    return () => window.removeEventListener('zabilo-payment-return', onPaymentReturn);
  }, [applyPaymentReturnCheck]);

  useEffect(() => {
    if (!pendingPaymentReturnOid || isCheckingSession || !isAuthenticated) return;
    const targetOid = pendingPaymentReturnOid;
    setPendingPaymentReturnOid(null);
    void applyPaymentReturnCheck(targetOid, true);
  }, [applyPaymentReturnCheck, isAuthenticated, isCheckingSession, pendingPaymentReturnOid]);

  const handlePayPendingOrder = async (order: AppOrder) => {
    if (!order.wpOrderId) {
      return { ok: false, message: 'این سفارش هنوز در فروشگاه ثبت نهایی نشده است.' };
    }
    const res = await retryAqayepardakhtPayment(order.wpOrderId);
    if (!res.ok || !res.payment?.paymentUrl) {
      return { ok: false, message: res.message || 'خطا در دریافت لینک پرداخت آنلاین.' };
    }
    if (res.order) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id || o.wpOrderId === res.order!.wpOrderId ? res.order! : o
        )
      );
    }
    openExternalPushUrl(res.payment.paymentUrl);
    return {
      ok: true,
      message: 'صفحه پرداخت آقای پرداخت باز شد. پس از پرداخت، وضعیت را بررسی کنید.',
    };
  };

  const handleCheckOrderPaymentStatus = async (order: AppOrder) => {
    if (!order.wpOrderId) {
      return { ok: false, message: 'شناسه سفارش ووکامرس یافت نشد.' };
    }
    const res = await getAqayepardakhtPaymentStatus(order.wpOrderId);
    if (res.order) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id || o.wpOrderId === res.order!.wpOrderId ? res.order! : o
        )
      );
    }
    if (typeof res.walletBalance === 'number') {
      handleWalletBalanceSync(res.walletBalance);
    }
    if (res.paid) {
      return { ok: true, message: 'پرداخت با موفقیت تایید شد و سفارش وارد مرحله آماده‌سازی شد.' };
    }
    return {
      ok: false,
      message: res.message || 'پرداخت هنوز تایید نشده است.',
    };
  };

  const handleCancelPendingOrder = async (order: AppOrder) => {
    const res = await cancelPendingOrder({
      orderId: order.id,
      wpOrderId: order.wpOrderId,
    });
    if (!res.ok) {
      return { ok: false, message: res.message || 'امکان لغو سفارش وجود نداشت.' };
    }
    const updatedOrder: AppOrder = res.order || { ...order, status: 'cancelled' };
    setOrders((prev) =>
      prev.map((o) =>
        o.id === order.id || (order.wpOrderId && o.wpOrderId === order.wpOrderId)
          ? updatedOrder
          : o
      )
    );
    if (typeof res.walletBalance === 'number') {
      handleWalletBalanceSync(res.walletBalance);
    }
    return { ok: true, message: 'سفارش لغو شد.' };
  };

  const splashNode = showSplash ? (
    <ZabiloAnimatedSplash
      readyToExit={!isCheckingSession}
      onComplete={handleSplashComplete}
    />
  ) : null;

  if (isCheckingSession) {
    return (
      <>
        {splashNode}
        <div
          aria-busy="true"
          aria-label="در حال آماده‌سازی زبیلو"
          className="min-h-screen bg-[#189708]"
        />
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        {splashNode}
        <OnboardingAuthScreen
          onAuthenticated={({
            name,
            phone,
            email,
            avatar,
            walletBalance: authWallet,
            addresses: authAddresses,
          }) => {
            const cleanEmail = email || '';
            const cleanAvatar = avatar || '';
            const nextWallet = typeof authWallet === 'number' ? authWallet : 0;
            const normPhone = normalizeIranPhone(phone);
            setUserName(name);
            setUserPhone(phone);
            setUserEmail(cleanEmail);
            setUserAvatar(cleanAvatar);
            setWalletBalance(nextWallet);
            if (Array.isArray(authAddresses)) {
              setAddresses(authAddresses);
              try {
                window.localStorage.setItem(
                  `zabilo_addresses_${normPhone}`,
                  JSON.stringify(authAddresses)
                );
              } catch {
                // Ignore quota error
              }
            }
            setIsAuthenticated(true);
            window.localStorage.setItem('zabilo_user_name', name);
            window.localStorage.setItem('zabilo_user_phone', phone);
            window.localStorage.setItem('zabilo_user_email', cleanEmail);
            window.localStorage.setItem('zabilo_user_avatar', cleanAvatar);
            window.localStorage.setItem('zabilo_user_wallet', String(nextWallet));
            void loadCatalogAndOrders(true);
          }}
        />
        <AppUpdateModal
          open={updateModalOpen && updateEvaluation.forceUpdate}
          evaluation={updateEvaluation}
          progress={updateProgress}
          isNativeAndroid={isNativeAndroidUpdate}
          onStartUpdate={handleStartInAppUpdate}
          onCancelDownload={() => {
            cancelInAppApkDownload();
            setUpdateProgress({ status: 'cancelled', progress: 0, message: 'دانلود متوقف شد.' });
          }}
          onOpenInstallPermission={openAndroidInstallSettings}
          onDownloadApkExternal={handleDownloadApkDirect}
          onDismiss={() => setUpdateModalOpen(false)}
        />
      </>
    );
  }

  const navItems: Array<{
    id: ActiveRoute;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'خانه', Icon: Home },
    { id: 'categories', label: 'دسته‌بندی', Icon: LayoutGrid },
    { id: 'quick-buy', label: 'خرید سریع', Icon: Zap },
    { id: 'orders', label: 'سفارش‌ها', Icon: ClipboardList },
    { id: 'profile', label: 'پروفایل', Icon: User },
  ];

  return (
    <>
      {splashNode}
      <div className="min-h-screen bg-[#F6FAF7] text-[#1A241E]">
      {/* Desktop Top Navigation Bar */}
      <header className="hidden md:block sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E3EDE6]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-xl font-black text-[#0F7B33] whitespace-nowrap shrink-0"
          >
            زبیلو
          </button>

          <nav
            aria-label="منوی اصلی دسکتاپ"
            className="flex items-center gap-6 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition ${
                    active
                      ? 'border-[#0F7B33] text-[#0F7B33]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleOpenSearch('')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 inline-flex items-center gap-1 transition ${
                route === 'search'
                  ? 'border-[#0F7B33] text-[#0F7B33]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>جستجو</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ZabiloBasketBadgeIcon
              count={cartSummary.totalUnits}
              onClick={() => navigateTo('cart')}
            />
          </div>
        </div>
      </header>

      {/* Main Responsive Viewport Container */}
      <main
        className={`max-w-6xl mx-auto px-4 sm:px-6 pb-24 md:pb-10 ${
          route === 'home'
            ? 'pt-0 md:pt-3'
            : 'pt-[calc(var(--zabilo-safe-top)+10px)] md:pt-4'
        }`}
      >
        {route === 'home' && (
          <HomeView
            userName={userName}
            userAvatar={userAvatar}
            products={products}
            categories={categories}
            banners={remoteConfig.banners}
            cartQuantities={cartQuantities}
            favoriteIds={favoriteIds}
            catalogSource={catalogSource}
            isSyncing={isSyncing}
            onSyncCatalog={() => void loadCatalogAndOrders(true)}
            onOpenSearch={handleOpenSearch}
            onSelectCategory={(catId) => handleOpenSearch('', catId)}
            onSelectCategoryFilter={(catId) => void ensureProductsForFilter({ categoryId: catId })}
            onOpenProduct={handleOpenProduct}
            onUpdateCartQty={handleUpdateCartQty}
            onToggleFavorite={handleToggleFavorite}
            onOpenCart={() => navigateTo('cart')}
            onOpenNotifications={() => {
              setNotificationsOpen(true);
              void refreshPushInbox();
            }}
            unreadNotificationsCount={pushNotifications.filter((n) => !n.read).length}
            onOpenBanner={handleOpenBanner}
          />
        )}

        {route === 'categories' && (
          <CategoriesView
            categories={categories}
            cartUnits={cartSummary.totalUnits}
            expressBannerTitle={remoteConfig.expressBannerTitle}
            expressBannerSubtitle={remoteConfig.expressBannerSubtitle}
            freeShippingThreshold={remoteConfig.delivery.freeShippingThreshold}
            onBack={() => {
              handleBackStep('ui');
            }}
            onSelectCategory={(catId) => handleOpenSearch('', catId)}
            onOpenSearch={(q) => handleOpenSearch(q)}
            onOpenCart={() => navigateTo('cart')}
          />
        )}

        {route === 'search' && (
          <SearchView
            key={`${searchInitQuery}-${searchInitCategory ?? ''}`}
            products={products}
            categories={categories}
            initialQuery={searchInitQuery}
            initialCategoryId={searchInitCategory}
            userPhone={userPhone}
            cartQuantities={cartQuantities}
            favoriteIds={favoriteIds}
            cartUnits={cartSummary.totalUnits}
            isLoadingMore={isLoadingFilterProducts}
            onEnsureProductsForFilter={(params) => void ensureProductsForFilter(params)}
            onBack={() => {
              handleBackStep('ui');
            }}
            onOpenProduct={handleOpenProduct}
            onUpdateCartQty={handleUpdateCartQty}
            onToggleFavorite={handleToggleFavorite}
            onOpenCart={() => navigateTo('cart')}
          />
        )}

        {route === 'product-detail' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            cartQty={cartQuantities[selectedProduct.id] || 0}
            cartSubtotal={cartSummary.subtotal}
            cartUnits={cartSummary.totalUnits}
            isFavorite={favoriteIds.has(selectedProduct.id)}
            onBack={() => {
              handleBackStep('ui');
            }}
            onUpdateCartQty={handleUpdateCartQty}
            onSetCartQty={handleSetCartQty}
            onToggleFavorite={handleToggleFavorite}
            onOpenCart={() => navigateTo('cart')}
            onOpenCategory={handleOpenCategory}
            onProductRatingUpdated={(productId, rating, reviewCount) => {
              setSelectedProduct((prev) =>
                prev && prev.id === productId ? { ...prev, rating, reviewCount } : prev
              );
              setProducts((prev) =>
                prev.map((p) => (p.id === productId ? { ...p, rating, reviewCount } : p))
              );
            }}
          />
        )}

        {route === 'quick-buy' && (
          <QuickBuyView
            products={products}
            cartQuantities={cartQuantities}
            cartSubtotal={cartSummary.subtotal}
            cartUnits={cartSummary.totalUnits}
            onBack={() => {
              handleBackStep('ui');
            }}
            onOpenProduct={handleOpenProduct}
            onUpdateCartQty={handleUpdateCartQty}
            onQuickCheckout={() => navigateTo('checkout')}
            onOpenCart={() => navigateTo('cart')}
          />
        )}

        {(route === 'cart' || route === 'checkout') && (
          <CartCheckoutView
            key={route}
            items={cartItems}
            addresses={addresses}
            remoteConfig={remoteConfig}
            appliedCoupon={appliedCoupon}
            customerName={userName}
            customerPhone={userPhone}
            walletBalance={walletBalance}
            initialStep={route === 'checkout' ? 'checkout' : 'cart'}
            onBack={() => {
              handleBackStep('ui');
            }}
            onUpdateQty={(productId, delta) => {
              const found = cartItems.find((i) => i.product.id === productId);
              if (found) handleUpdateCartQty(found.product, delta);
            }}
            onRemoveItem={(productId) =>
              setCartItems((prev) =>
                prev.filter((i) => i.product.id !== productId)
              )
            }
            onClearCart={() => {
              setCartItems([]);
              setAppliedCoupon(null);
            }}
            onApplyCoupon={setAppliedCoupon}
            onAddAddress={handleAddAddress}
            onUpdateAddress={handleUpdateAddress}
            onOrderCreated={(order, newWalletBalance) => {
              setOrders((prev) => [order, ...prev]);
              if (typeof newWalletBalance === 'number') {
                handleWalletBalanceSync(newWalletBalance);
              } else {
                void getWalletSummary().then((w) => handleWalletBalanceSync(w.balance));
              }
            }}
            onOrderUpdated={(updatedOrder, newWalletBalance) => {
              setOrders((prev) =>
                prev.map((o) =>
                  o.id === updatedOrder.id ||
                  (updatedOrder.wpOrderId && o.wpOrderId === updatedOrder.wpOrderId)
                    ? updatedOrder
                    : o
                )
              );
              if (typeof newWalletBalance === 'number') {
                handleWalletBalanceSync(newWalletBalance);
              }
            }}
            onAddMoreProducts={() => navigateTo('home')}
            onGoToOrders={() => {
              setOrdersFilter('all');
              navigateTo('orders');
            }}
          />
        )}

        {route === 'orders' && (
          <OrdersView
            key={ordersFilter}
            orders={orders}
            cartUnits={cartSummary.totalUnits}
            initialFilter={ordersFilter}
            onOpenCart={() => navigateTo('cart')}
            onSyncOrderToWp={handleSyncOrderToWp}
            onPayPendingOrder={handlePayPendingOrder}
            onCheckOrderPaymentStatus={handleCheckOrderPaymentStatus}
            onCancelPendingOrder={handleCancelPendingOrder}
            onRefreshOrders={() => void loadCatalogAndOrders(true)}
          />
        )}

        {route === 'profile' && (
          <ProfileView
            userName={userName}
            userPhone={userPhone}
            userEmail={userEmail}
            userAvatar={userAvatar}
            walletBalance={walletBalance}
            orders={orders}
            favoritesCount={favoriteIds.size}
            favoriteProducts={favoriteProducts}
            cartQuantities={cartQuantities}
            addresses={addresses}
            cartUnits={cartSummary.totalUnits}
            supportPhone={remoteConfig.supportPhone}
            unreadNotificationsCount={pushNotifications.filter((n) => !n.read).length}
            walletOpenSignal={walletOpenSignal}
            installedAppVersion={installedAppVersion}
            availableUpdateVersion={
              updateEvaluation.hasUpdate ? updateEvaluation.latestVersion : undefined
            }
            isCheckingUpdate={isCheckingUpdate}
            updateCheckFeedback={updateCheckFeedback}
            onCheckForUpdate={() => void handleManualUpdateCheck()}
            onOpenCart={() => navigateTo('cart')}
            onOpenOrdersWithFilter={(status) => {
              setOrdersFilter(status);
              navigateTo('orders');
            }}
            onOpenNotifications={() => {
              setNotificationsOpen(true);
              void refreshPushInbox();
            }}
            onOpenProduct={handleOpenProduct}
            onToggleFavorite={handleToggleFavorite}
            onUpdateCartQty={handleUpdateCartQty}
            onAddAddress={handleAddAddress}
            onUpdateAddress={handleUpdateAddress}
            onDeleteAddress={(addrId) => {
              setAddresses((prev) => {
                const next = prev.filter((a) => a.id !== addrId);
                void saveCustomerAddresses(next);
                return next;
              });
            }}
            onSetDefaultAddress={(addrId) => {
              setAddresses((prev) => {
                const next = prev.map((a) => ({
                  ...a,
                  isDefault: a.id === addrId,
                }));
                void saveCustomerAddresses(next);
                return next;
              });
            }}
            onWalletBalanceSync={handleWalletBalanceSync}
            onUpdateProfile={async ({ name, email, avatar }) => {
              const res = await updateUserProfile({ name, email, avatar });
              if (!res.ok) {
                return { ok: false, message: res.message };
              }
              const nextName = res.customer?.name || name;
              const nextEmail = res.customer?.email ?? email ?? '';
              const nextAvatar = res.customer?.avatar ?? avatar ?? '';
              setUserName(nextName);
              setUserEmail(nextEmail);
              setUserAvatar(nextAvatar);
              window.localStorage.setItem('zabilo_user_name', nextName);
              window.localStorage.setItem('zabilo_user_email', nextEmail);
              window.localStorage.setItem('zabilo_user_avatar', nextAvatar);
              return { ok: true };
            }}
            onLogout={() => {
              const prevPhone = userPhone;
              void unregisterPushOnLogout();
              void logoutSession();
              window.localStorage.removeItem('zabilo_user_name');
              window.localStorage.removeItem('zabilo_user_phone');
              window.localStorage.removeItem('zabilo_user_email');
              window.localStorage.removeItem('zabilo_user_avatar');
              window.localStorage.removeItem('zabilo_user_wallet');
              window.localStorage.removeItem('zabilo_addresses_v1');
              if (prevPhone) {
                window.localStorage.removeItem(
                  `zabilo_addresses_${normalizeIranPhone(prevPhone)}`
                );
              }
              setUserName('کاربر زبیلو');
              setUserPhone('');
              setUserEmail('');
              setUserAvatar('');
              setWalletBalance(0);
              setAddresses([]);
              setOrders([]);
              setIsAuthenticated(false);
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (5 Thumb-Zone Tabs) */}
      <nav
        aria-label="ناوبری پایین موبایل"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 pt-1.5 pb-[calc(var(--zabilo-safe-bottom)+6px)] grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-2xl transition ${
                active ? 'text-[#0F7B33] bg-[#EBF7EE]' : 'text-slate-500'
              }`}
            >
              <item.Icon className="w-5 h-5" />
              <span className="text-[10px] font-bold">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Floating Cart Bubble above Bottom Bar (left side, non-checkout views) */}
      {cartSummary.totalUnits > 0 &&
        (route === 'home' ||
          route === 'categories' ||
          route === 'search' ||
          route === 'orders' ||
          route === 'profile') && (
          <button
            type="button"
            data-testid="floating-cart-bubble"
            onClick={() => navigateTo('cart')}
            aria-label={`مشاهده سبد خرید (${toPersianDigits(cartSummary.totalUnits)} کالا)`}
            className="md:hidden fixed bottom-[calc(4.85rem+var(--zabilo-safe-bottom))] left-4 z-30 w-14 h-14 rounded-full bg-[#1C7C33] text-white shadow-lg shadow-emerald-950/25 flex items-center justify-center hover:bg-[#0F7B33] active:scale-95 transition"
          >
            <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
              <path
                d="M11 15 C11 8.5, 25 8.5, 25 15"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <rect x="4" y="14" width="28" height="3.2" rx="1.6" fill="#FFFFFF" />
              <path
                d="M6.5 17.5 H29.5 L27 28.5 C26.6 30.2 25.2 31.2 23.5 31.2 H12.5 C10.8 31.2 9.4 30.2 9 28.5 L6.5 17.5 Z"
                fill="#FFFFFF"
              />
              <path
                d="M13 21 V27 M18 21 V27 M23 21 V27"
                stroke="#1C7C33"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute -top-1 -right-1 min-w-[24px] h-[24px] px-1 rounded-full bg-[#389E48] text-white text-xs font-extrabold flex items-center justify-center tabular-nums shadow-sm">
              {toPersianDigits(cartSummary.totalUnits)}
            </span>
          </button>
        )}

      {/* Double-Back Exit Toast */}
      {backExitNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.2rem+var(--zabilo-safe-bottom))] left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900/90 text-white px-4 py-2 text-xs font-bold shadow-lg whitespace-nowrap"
        >
          برای خروج از زبیلو دوباره دکمه بازگشت را بزنید
        </div>
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-[calc(4.75rem+var(--zabilo-safe-bottom))] right-4 z-50 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-bold shadow-lg flex items-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>اینترنت گوشی قطع است — نمایش اطلاعات ذخیره‌شده</span>
        </div>
      )}

      {/* Foreground Push Notification Toast */}
      {foregroundPushToast && (
        <div className="fixed top-[calc(var(--zabilo-safe-top)+12px)] left-4 right-4 z-50 flex justify-center pointer-events-none">
          <div
            role="alert"
            className="pointer-events-auto w-full max-w-md bg-white border border-[#CBE5D2] rounded-2xl p-3.5 shadow-xl shadow-emerald-950/15 flex items-start gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EBF7EE] text-[#0F7B33] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={() => {
                void trackPushNotificationOpen(foregroundPushToast.id);
                setPushNotifications(getCachedPushNotifications());
                handleOpenPushDestination({
                  ...foregroundPushToast.data,
                  notification_id:
                    foregroundPushToast.data?.notification_id || foregroundPushToast.id,
                  title: foregroundPushToast.title,
                  body: foregroundPushToast.body,
                });
              }}
              className="flex-1 text-right min-w-0"
            >
              <p className="text-xs font-extrabold text-slate-900 truncate">
                {foregroundPushToast.title}
              </p>
              {foregroundPushToast.body && (
                <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-4">
                  {foregroundPushToast.body}
                </p>
              )}
            </button>
            <button
              type="button"
              onClick={() => setForegroundPushToast(null)}
              aria-label="بستن اعلان"
              className="text-slate-400 hover:text-slate-700 p-1 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      <NotificationsDrawer
        open={notificationsOpen}
        notifications={pushNotifications}
        isLoading={pushLoading}
        consentEnabled={pushConsent}
        consentMessage={pushConsentMessage}
        onClose={() => {
          setNotificationsOpen(false);
          setPushConsentMessage('');
        }}
        onRefresh={() => void refreshPushInbox()}
        onToggleConsent={async (nextEnabled) => {
          const res = await setCustomerPushConsent(nextEnabled, userPhone);
          setPushConsentState(res.enabled);
          setPushConsentMessage(res.message || '');
        }}
        onSelectNotification={(item) => {
          markPushNotificationReadLocal(item.id);
          void trackPushNotificationOpen(item.data?.notification_id || item.id);
          setPushNotifications(getCachedPushNotifications());
          handleOpenPushDestination({
            ...item.data,
            notification_id: item.data?.notification_id || item.id,
            title: item.title,
            body: item.body,
          });
        }}
      />

      {/* In-App Version Update Modal */}
      <AppUpdateModal
        open={updateModalOpen}
        evaluation={updateEvaluation}
        progress={updateProgress}
        isNativeAndroid={isNativeAndroidUpdate}
        onStartUpdate={handleStartInAppUpdate}
        onCancelDownload={() => {
          cancelInAppApkDownload();
          setUpdateProgress({ status: 'cancelled', progress: 0, message: 'دانلود متوقف شد.' });
        }}
        onOpenInstallPermission={openAndroidInstallSettings}
        onDownloadApkExternal={handleDownloadApkDirect}
        onDismiss={() => {
          if (!updateEvaluation.forceUpdate) {
            dismissUpdateVersion(updateEvaluation.latestVersion);
            setUpdateModalOpen(false);
          }
        }}
      />
    </div>
    </>
  );
}
