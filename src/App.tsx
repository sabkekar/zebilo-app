import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  ChevronLeft,
  ClipboardList,
  Home,
  LayoutGrid,
  Plus,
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
import { LoyaltyClubView } from './components/LoyaltyClubView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OnboardingAuthScreen } from './components/OnboardingAuthScreen';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { ProfileView } from './components/ProfileView';
import { AiAssistantView } from './components/AiAssistantView';
import { QuickBuyView } from './components/QuickBuyView';
import { SearchView } from './components/SearchView';
import { ZabiloAnimatedSplash } from './components/ZabiloAnimatedSplash';
import { ZabiloBasketBadgeIcon } from './components/ZabiloVisuals';
import { SEED_REMOTE_CONFIG } from './data/seedCatalog';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  applyWebInAppUpdate,
  checkForAppUpdate,
  dismissUpdateVersion,
  getDismissedUpdateVersion,
  getInstalledAppVersion,
  hasNativeStoreRedirect,
  openMyketStoreUpdate,
  type InAppUpdateProgress,
} from './lib/appUpdate';
import {
  applyPendingOtaNow,
  checkAndStageOtaInBackground,
  confirmNativeOtaReady,
  type OtaStatusEventDetail,
} from './lib/otaUpdate';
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
  buildReorderCartPlan,
  buildSavedListCartPlan,
  calculateCartSummary,
  createSavedShoppingList,
  createSubscriptionFromCart,
  deleteSavedShoppingList,
  deleteSubscription,
  evaluateAppUpdate,
  findNewlyRestockedWatchedProducts,
  formatToman,
  getActiveAddableOrder,
  getDueSubscriptions,
  markSubscriptionOrdered,
  mergeCatalogProducts,
  normalizeIranPhone,
  parseRecentSearchList,
  parseRestockWatchIds,
  parseSavedShoppingLists,
  parseSubscriptions,
  popNavigationStack,
  pushNavigationStack,
  recordRecentSearchQuery,
  removeRecentSearchQuery,
  resolveBannerAction,
  resolvePushDestination,
  shouldTriggerHorizontalSwipeBack,
  toggleRestockWatchId,
  toggleSubscriptionPause,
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
  type LoyaltySummaryResponse,
  type OrderStatus,
  type PushNotificationData,
  type PushNotificationItem,
  type RecurringSubscription,
  type ResolvedBundle,
  type SavedShoppingList,
  type SubscriptionCadenceDays,
  type ZabiloRemoteConfig,
} from './lib/storeLogic';
import {
  addItemsToActiveOrder,
  cancelPendingOrder,
  clearAllCrmNotificationsLocal,
  clearAllPushNotificationsLocal,
  deleteCrmNotificationLocal,
  deletePushNotificationLocal,
  fetchProductsByIds,
  fetchPushNotifications,
  fetchStoreProductsByFilter,
  getAiAssistantStatus,
  getAqayepardakhtPaymentStatus,
  getCachedPushNotifications,
  getCrmNotifications,
  getCustomerAddresses,
  getDismissedCrmNotificationIds,
  getLoyaltySummary,
  getPushConsent,
  getRemoteConfig,
  getSessionStatus,
  getStoreCatalog,
  getStoreOrders,
  getUserProfile,
  getWalletSummary,
  isNativeCapacitorRuntime,
  logoutSession,
  markCrmNotificationRead,
  markPushNotificationReadLocal,
  readCachedRemoteConfig,
  readCachedStoreCatalog,
  reportOutOfStockDemand,
  retryAqayepardakhtPayment,
  saveCustomerAddresses,
  sendCartHeartbeat,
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
  const applyAppChromeColor = useCallback((bgHex: string, lightBars: boolean) => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.backgroundColor = bgHex;
      if (document.body) {
        document.body.style.backgroundColor = bgHex;
      }
    }
    try {
      const uiBridge = (
        window as unknown as {
          ZabiloNativeUi?: { setSystemChrome?: (hex: string, light: boolean) => void };
        }
      ).ZabiloNativeUi;
      uiBridge?.setSystemChrome?.(bgHex, lightBars);
    } catch {
      // Ignore outside native bridge
    }
  }, []);
  const handleSplashExitStart = useCallback(() => {
    applyAppChromeColor('#F6FAF7', true);
  }, [applyAppChromeColor]);
  const handleSplashComplete = useCallback(() => {
    applyAppChromeColor('#F6FAF7', true);
    setShowSplash(false);
  }, [applyAppChromeColor]);

  useEffect(() => {
    if (skipSplash) {
      applyAppChromeColor('#F6FAF7', true);
    }
  }, [applyAppChromeColor, skipSplash]);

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

  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltySummaryResponse | null>(null);
  const [loyaltyPointsBalance, setLoyaltyPointsBalance] = useState<number>(0);

  const [routeStack, setRouteStack] = useState<ActiveRoute[]>(['home']);
  const route = routeStack[routeStack.length - 1] || 'home';
  const [selectedProduct, setSelectedProduct] = useState<AppProduct | null>(null);
  const [searchInitQuery, setSearchInitQuery] = useState('');
  const [searchInitCategory, setSearchInitCategory] = useState<string | undefined>(
    undefined
  );
  const [searchInitOnlyDiscounted, setSearchInitOnlyDiscounted] = useState(false);
  const [ordersFilter, setOrdersFilter] = useState<OrderStatus | 'all'>('all');

  const initialCachedCatalogRef = useRef<ReturnType<typeof readCachedStoreCatalog> | undefined>(
    undefined
  );
  if (initialCachedCatalogRef.current === undefined) {
    initialCachedCatalogRef.current =
      readCachedStoreCatalog(false) || readCachedStoreCatalog(true);
  }
  const initialCachedCatalog = initialCachedCatalogRef.current;
  const initialCachedRemoteConfigRef = useRef<ZabiloRemoteConfig | null>(null);
  if (initialCachedRemoteConfigRef.current === null) {
    initialCachedRemoteConfigRef.current = readCachedRemoteConfig();
  }
  const initialCachedRemoteConfig = initialCachedRemoteConfigRef.current;

  const [products, setProducts] = useState<AppProduct[]>(() => {
    const cachedProds = initialCachedCatalog?.products ?? [];
    const cachedBundleProds = initialCachedRemoteConfig?.bundleProducts ?? [];
    return cachedBundleProds.length > 0
      ? mergeCatalogProducts(cachedProds, cachedBundleProds)
      : cachedProds;
  });
  const [categories, setCategories] = useState<AppCategory[]>(
    () => initialCachedCatalog?.categories ?? []
  );
  const [remoteConfig, setRemoteConfig] = useState<ZabiloRemoteConfig>(
    () => initialCachedRemoteConfig || SEED_REMOTE_CONFIG
  );
  const bundleProductsRef = useRef<AppProduct[]>(
    initialCachedRemoteConfig?.bundleProducts ?? []
  );
  const staticCatalogUrlRef = useRef<string | undefined>(
    initialCachedRemoteConfig?.staticCatalogUrl
  );
  const [catalogSource, setCatalogSource] = useState<
    'wordpress' | 'unconfigured' | 'error'
  >(() => (initialCachedCatalog ? 'wordpress' : 'unconfigured'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [aiServerConfigured, setAiServerConfigured] = useState(false);
  const isAiAssistantAvailable = aiServerConfigured || Boolean(remoteConfig.aiAssistant?.enabled);

  useEffect(() => {
    let cancelled = false;
    void getAiAssistantStatus().then((st) => {
      if (!cancelled && st.configured) {
        setAiServerConfigured(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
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
  const [reorderBannerMessage, setReorderBannerMessage] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      return parseRecentSearchList(
        window.localStorage.getItem('zabilo_recent_searches_v1'),
        8
      );
    }
    return [];
  });
  const [savedLists, setSavedLists] = useState<SavedShoppingList[]>(() => {
    if (typeof window !== 'undefined') {
      return parseSavedShoppingLists(
        window.localStorage.getItem('zabilo_saved_lists_v1'),
        12
      );
    }
    return [];
  });
  const [subscriptions, setSubscriptions] = useState<RecurringSubscription[]>(() => {
    if (typeof window !== 'undefined') {
      return parseSubscriptions(window.localStorage.getItem('zabilo_subscriptions_v1'), 15);
    }
    return [];
  });
  const [restockWatchIds, setRestockWatchIds] = useState<number[]>(() => {
    if (typeof window !== 'undefined') {
      return parseRestockWatchIds(
        window.localStorage.getItem('zabilo_restock_watch_v1'),
        40
      );
    }
    return [];
  });
  const [restockBannerProducts, setRestockBannerProducts] = useState<AppProduct[]>([]);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pushNotifications, setPushNotifications] = useState<PushNotificationItem[]>(() =>
    getCachedPushNotifications()
  );
  const [crmNotifications, setCrmNotifications] = useState<PushNotificationItem[]>([]);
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
    hasNativeStoreRedirect()
  );
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckFeedback, setUpdateCheckFeedback] = useState('');
  const [otaReadyVersion, setOtaReadyVersion] = useState('');
  const [backExitNotice, setBackExitNotice] = useState(false);
  const [pendingPushTap, setPendingPushTap] = useState<PushNotificationData | null>(null);
  const [pendingPaymentReturnOid, setPendingPaymentReturnOid] = useState<number | null>(null);
  const productsRef = useRef<AppProduct[]>(products);
  const categoriesRef = useRef<AppCategory[]>(categories);
  const userPhoneRef = useRef<string>(userPhone);
  const routeStackRef = useRef<ActiveRoute[]>(routeStack);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);
  const isCheckingSessionRef = useRef<boolean>(isCheckingSession);
  const isSyncingRef = useRef<boolean>(isSyncing);
  const lastRootBackAtRef = useRef<number>(0);
  const restockWatchIdsRef = useRef<number[]>(restockWatchIds);

  useEffect(() => {
    restockWatchIdsRef.current = restockWatchIds;
  }, [restockWatchIds]);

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

  const hadCartItemsRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || !userPhone) return;
    const itemsCount = cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
    if (itemsCount === 0 && !hadCartItemsRef.current) return;
    if (itemsCount > 0) {
      hadCartItemsRef.current = true;
    } else {
      hadCartItemsRef.current = false;
    }
    const totalPrice = cartItems.reduce(
      (sum, item) => sum + (item.product?.price || 0) * (item.quantity || 0),
      0
    );
    const sampleItemName = cartItems[0]?.product?.name || '';
    const timer = window.setTimeout(() => {
      void sendCartHeartbeat({
        itemsCount,
        totalPrice,
        sampleItemName,
      });
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [cartItems, isAuthenticated, userPhone]);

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

    const ordersTask = (async () => {
      try {
        const loadedOrders = await getStoreOrders();
        if (Array.isArray(loadedOrders)) {
          setOrders(loadedOrders);
        }
      } catch {
        // Keep existing orders on transient network error
      }
    })();

    const configTask = (async () => {
      try {
        const loadedRemoteConfig = await getRemoteConfig();
        if (loadedRemoteConfig) {
          setRemoteConfig((prev) =>
            loadedRemoteConfig.pluginDetected || !prev.pluginDetected
              ? loadedRemoteConfig
              : prev
          );
          if (loadedRemoteConfig.pluginDetected) {
            staticCatalogUrlRef.current = loadedRemoteConfig.staticCatalogUrl;
          }
          const inlineBundleProds = Array.isArray(loadedRemoteConfig.bundleProducts)
            ? loadedRemoteConfig.bundleProducts
            : [];
          if (inlineBundleProds.length > 0) {
            bundleProductsRef.current = mergeCatalogProducts(
              bundleProductsRef.current,
              inlineBundleProds
            );
            setProducts((prev) => mergeCatalogProducts(prev, inlineBundleProds));
          }
          // Backwards-compatible fast fallback for older WP plugin versions without inline bundleProducts:
          // fetch only the few product IDs referenced by active bundles (~15KB, <1s) so bundles never
          // vanish while waiting on the full catalog download.
          const activeBundles = Array.isArray(loadedRemoteConfig.bundles)
            ? loadedRemoteConfig.bundles
            : [];
          const knownIds = new Set<number>();
          for (const bp of bundleProductsRef.current) {
            knownIds.add(bp.id);
            if (typeof bp.wpProductId === 'number' && bp.wpProductId > 0) {
              knownIds.add(bp.wpProductId);
            }
          }
          const missingBundleIds: number[] = [];
          for (const b of activeBundles) {
            if (!b || b.enabled === false) continue;
            for (const spec of b.items || []) {
              const pid = spec.wpProductId || spec.productId;
              if (pid > 0 && !knownIds.has(pid) && !missingBundleIds.includes(pid)) {
                missingBundleIds.push(pid);
              }
            }
          }
          if (missingBundleIds.length > 0) {
            fetchProductsByIds(missingBundleIds)
              .then((fetched) => {
                if (fetched.length > 0) {
                  bundleProductsRef.current = mergeCatalogProducts(
                    bundleProductsRef.current,
                    fetched
                  );
                  setProducts((prev) => mergeCatalogProducts(prev, fetched));
                }
              })
              .catch(() => {
                // Keep existing products if targeted bundle fetch fails transiently
              });
          }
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
        // Keep existing remote config on transient network error
      }
    })();

    const catalogTask = (async () => {
      try {
        // Give the lightweight /config (banners, bundles, inline bundle products, staticCatalogUrl)
        // a brief head start so the shared WordPress host isn't starved on cold start.
        if (!forceSync) {
          await Promise.race([
            configTask,
            new Promise((resolve) => window.setTimeout(resolve, 4500)),
          ]);
        }
        const catData = await getStoreCatalog(forceSync, {
          staticCatalogUrl: staticCatalogUrlRef.current,
          onPartial: (partial) => {
            if (Array.isArray(partial.categories) && partial.categories.length > 0) {
              setCategories((prev) =>
                prev.length === 0 || forceSync ? partial.categories : prev
              );
            }
            if (Array.isArray(partial.products) && partial.products.length > 0) {
              setProducts((prev) => {
                const next =
                  prev.length === 0
                    ? partial.products
                    : mergeCatalogProducts(prev, partial.products);
                return bundleProductsRef.current.length > 0
                  ? mergeCatalogProducts(next, bundleProductsRef.current)
                  : next;
              });
              setCatalogSource('wordpress');
            }
          },
        });

        const syncedProds = Array.isArray(catData.products) ? catData.products : [];
        const syncedCats = Array.isArray(catData.categories) ? catData.categories : [];

        if (syncedProds.length > 0) {
          setProducts((prev) => {
            const base =
              forceSync || prev.length === 0
                ? syncedProds
                : mergeCatalogProducts(prev, syncedProds);
            return bundleProductsRef.current.length > 0
              ? mergeCatalogProducts(base, bundleProductsRef.current)
              : base;
          });
        }
        if (syncedCats.length > 0) {
          setCategories(syncedCats);
        }
        if (catData.source === 'wordpress' && (syncedProds.length > 0 || syncedCats.length > 0)) {
          setCatalogSource('wordpress');
        } else {
          setCatalogSource((prev) => (prev === 'wordpress' ? prev : catData.source));
        }

        const restocked = findNewlyRestockedWatchedProducts(
          restockWatchIdsRef.current,
          syncedProds
        );
        if (restocked.length > 0) {
          const notifiedIds = new Set<number>();
          for (const rp of restocked) {
            notifiedIds.add(rp.id);
            if (typeof rp.wpProductId === 'number') {
              notifiedIds.add(rp.wpProductId);
            }
          }
          setRestockWatchIds((prev) => {
            const next = prev.filter((id) => !notifiedIds.has(id));
            restockWatchIdsRef.current = next;
            if (typeof window !== 'undefined') {
              try {
                window.localStorage.setItem('zabilo_restock_watch_v1', JSON.stringify(next));
              } catch {
                // Ignore quota error
              }
            }
            return next;
          });
          setRestockBannerProducts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...restocked.filter((p) => !seen.has(p.id))].slice(0, 4);
          });
        }
      } catch {
        // Keep existing products/categories on transient network error
      }
    })();

    try {
      await Promise.allSettled([catalogTask, ordersTask, configTask]);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndOrders(false);
  }, [loadCatalogAndOrders]);

  // Local-first OTA lifecycle: confirm active bundle immediately, check updates silently after initial paint
  useEffect(() => {
    confirmNativeOtaReady();
    const otaStatusHandler = (ev: Event) => {
      const detail = (ev as CustomEvent<OtaStatusEventDetail>).detail;
      if (detail?.status === 'ready' && detail.version) {
        setOtaReadyVersion(detail.version);
      }
    };
    window.addEventListener('zabilo-ota-status', otaStatusHandler);
    const otaTimer = window.setTimeout(() => {
      void checkAndStageOtaInBackground((detail) => {
        if (detail.status === 'ready' && detail.version) {
          setOtaReadyVersion(detail.version);
        }
      });
    }, 3500);
    return () => {
      window.removeEventListener('zabilo-ota-status', otaStatusHandler);
      window.clearTimeout(otaTimer);
    };
  }, []);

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

  const handleOpenMyketStore = useCallback((storeUrl?: string) => {
    const opened = openMyketStoreUpdate(storeUrl || updateEvaluation.storeUrl);
    if (opened) {
      setUpdateProgress({
        status: 'redirected',
        progress: 100,
        message: 'در حال انتقال به صفحه زبیلو در مایکت...',
      });
    } else {
      setUpdateProgress({
        status: 'error',
        progress: 0,
        message: 'باز کردن صفحه مایکت انجام نشد. لطفاً مستقیماً وارد اپلیکیشن مایکت شوید.',
      });
    }
  }, [updateEvaluation.storeUrl]);

  const handleStartInAppUpdate = useCallback(() => {
    const isNative =
      isNativeAndroidUpdate || hasNativeStoreRedirect() || isNativeCapacitorRuntime();
    if (isNative) {
      handleOpenMyketStore(updateEvaluation.storeUrl);
      return;
    }

    void applyWebInAppUpdate((next) => {
      setUpdateProgress(next);
    });
  }, [handleOpenMyketStore, isNativeAndroidUpdate, updateEvaluation.storeUrl]);

  const refreshPushInbox = useCallback(async () => {
    setPushLoading(true);
    try {
      const [pushRes, crmRes] = await Promise.allSettled([
        fetchPushNotifications(25),
        getCrmNotifications(40),
      ]);
      if (pushRes.status === 'fulfilled') {
        setPushNotifications(pushRes.value);
      }
      if (crmRes.status === 'fulfilled' && crmRes.value.ok && crmRes.value.enabled) {
        const dismissedCrm = new Set(getDismissedCrmNotificationIds());
        const mappedCrm: PushNotificationItem[] = (crmRes.value.items || [])
          .filter((c) => !dismissedCrm.has(c.id))
          .map((c) => ({
            id: -Math.abs(c.id),
            crmId: c.id,
            source: 'crm',
            title: c.title,
            body: c.body,
            image: c.imageUrl || undefined,
            created_at: c.createdAt,
            read: Boolean(c.isRead),
            data: {
              title: c.title,
              body: c.body,
              type: c.type || 'offer',
              url: c.targetUrl || undefined,
            },
          }));
        setCrmNotifications(mappedCrm);
      } else if (crmRes.status === 'fulfilled') {
        setCrmNotifications([]);
      }
    } finally {
      setPushLoading(false);
    }
  }, []);

  const mergedNotifications = useMemo(() => {
    const combined = [...crmNotifications, ...pushNotifications];
    return combined.sort((a, b) => {
      const ta = Date.parse(String(a.created_at || '').replace(' ', 'T')) || 0;
      const tb = Date.parse(String(b.created_at || '').replace(' ', 'T')) || 0;
      return tb - ta;
    });
  }, [crmNotifications, pushNotifications]);

  const unreadNotificationsCount = useMemo(
    () => mergedNotifications.filter((n) => !n.read).length,
    [mergedNotifications]
  );

  const pushRoute = useCallback((next: ActiveRoute) => {
    setRouteStack((prev) => {
      const updated = pushNavigationStack(prev, next);
      routeStackRef.current = updated;
      return updated;
    });
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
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

      const [prof, remoteAddresses, remoteOrders, remoteWallet, remoteLoyalty] = await Promise.all([
        getUserProfile().catch(() => ({ ok: false as const })),
        getCustomerAddresses().catch(() => null),
        getStoreOrders().catch(() => null),
        getWalletSummary().catch(() => null),
        getLoyaltySummary('').catch(() => null),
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

      if (remoteLoyalty && remoteLoyalty.ok) {
        setLoyaltySummary(remoteLoyalty);
        setLoyaltyPointsBalance(remoteLoyalty.account?.pointsBalance ?? 0);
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
        bundles: remoteConfig.bundles,
      }),
    [cartItems, appliedCoupon, remoteConfig.delivery, remoteConfig.bundles]
  );

  const [isCartBubbleCollapsed, setIsCartBubbleCollapsed] = useState(false);
  const isFloatingCartRoute =
    route === 'home' ||
    route === 'categories' ||
    route === 'search' ||
    route === 'orders' ||
    route === 'profile' ||
    route === 'loyalty';

  useEffect(() => {
    if (!isFloatingCartRoute || cartSummary.totalUnits <= 0 || typeof window === 'undefined') {
      setIsCartBubbleCollapsed(false);
      return;
    }
    let lastScrollY = window.scrollY;
    let expandTimer: number | null = null;
    const handleScroll = () => {
      const currentY = window.scrollY;
      // Only collapse on real vertical page scroll so horizontal shelf swipes stay unaffected
      if (Math.abs(currentY - lastScrollY) < 6) return;
      lastScrollY = currentY;
      setIsCartBubbleCollapsed(true);
      if (expandTimer !== null) {
        window.clearTimeout(expandTimer);
      }
      expandTimer = window.setTimeout(() => {
        setIsCartBubbleCollapsed(false);
        expandTimer = null;
      }, 650);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (expandTimer !== null) {
        window.clearTimeout(expandTimer);
      }
    };
  }, [isFloatingCartRoute, cartSummary.totalUnits]);

  const dueSubscriptions = useMemo(
    () => getDueSubscriptions(subscriptions),
    [subscriptions]
  );

  const activeAddableOrder = useMemo(
    () => getActiveAddableOrder(orders),
    [orders]
  );

  const handleUpdateCartQty = (product: AppProduct, delta: number) => {
    setCartItems((prev) => applyCartQuantityDelta(prev, product, delta));
  };

  const handleSetCartQty = (product: AppProduct, qty: number) => {
    setCartItems((prev) => applyCartQuantitySet(prev, product, qty));
  };

  const lastEligibleOrder = useMemo(
    () => orders.find((o) => o.status !== 'cancelled' && Array.isArray(o.items) && o.items.length > 0),
    [orders]
  );

  const handleReorderOrder = (order: AppOrder): { ok: boolean; message?: string } => {
    const plan = buildReorderCartPlan(order, products);
    if (plan.addableItems.length === 0) {
      return {
        ok: false,
        message: 'متأسفانه کالاهای این سفارش در حال حاضر ناموجود هستند.',
      };
    }

    setCartItems((prev) => {
      let next = prev;
      for (const entry of plan.addableItems) {
        next = applyCartQuantityDelta(next, entry.product, entry.quantity);
      }
      return next;
    });

    if (plan.unavailableNames.length > 0) {
      setReorderBannerMessage(
        `${toPersianDigits(plan.addedUnits)} قلم از سفارش #${toPersianDigits(order.orderNumber)} به سبد اضافه شد (${toPersianDigits(plan.unavailableNames.length)} مورد به دلیل ناموجودی اضافه نشد).`
      );
    } else {
      setReorderBannerMessage(
        `همه کالاهای موجود سفارش #${toPersianDigits(order.orderNumber)} (${toPersianDigits(plan.addedUnits)} قلم) به سبد خرید اضافه شد.`
      );
    }

    navigateTo('cart');
    return { ok: true };
  };

  const handleSaveCartAsList = (rawName: string): { ok: boolean; message?: string } => {
    const res = createSavedShoppingList(savedLists, rawName, cartItems, 12);
    if (!res.ok) {
      return { ok: false, message: res.message };
    }
    setSavedLists(res.lists);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('zabilo_saved_lists_v1', JSON.stringify(res.lists));
      } catch {
        // Ignore quota error
      }
    }
    return {
      ok: true,
      message: `لیست «${res.created.name}» ذخیره شد و از خرید سریع در دسترس است.`,
    };
  };

  const handleApplySavedList = (
    list: SavedShoppingList
  ): { ok: boolean; message?: string } => {
    const plan = buildSavedListCartPlan(list, products);
    if (plan.addableItems.length === 0) {
      return {
        ok: false,
        message: 'متأسفانه کالاهای موجود این لیست ذخیره در حال حاضر ناموجود هستند.',
      };
    }

    setCartItems((prev) => {
      let next = prev;
      for (const entry of plan.addableItems) {
        next = applyCartQuantityDelta(next, entry.product, entry.quantity);
      }
      return next;
    });

    if (plan.unavailableNames.length > 0) {
      setReorderBannerMessage(
        `${toPersianDigits(plan.addedUnits)} قلم از لیست «${list.name}» به سبد اضافه شد (${toPersianDigits(plan.unavailableNames.length)} مورد به دلیل ناموجودی اضافه نشد).`
      );
    } else {
      setReorderBannerMessage(
        `همه کالاهای موجود لیست «${list.name}» (${toPersianDigits(plan.addedUnits)} قلم) به سبد خرید اضافه شد.`
      );
    }

    navigateTo('cart');
    return { ok: true };
  };

  const handleDeleteSavedList = (listId: string) => {
    setSavedLists((prev) => {
      const next = deleteSavedShoppingList(prev, listId);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('zabilo_saved_lists_v1', JSON.stringify(next));
        } catch {
          // Ignore quota error
        }
      }
      return next;
    });
  };

  const persistSubscriptions = (next: RecurringSubscription[]) => {
    setSubscriptions(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('zabilo_subscriptions_v1', JSON.stringify(next));
      } catch {
        // Ignore quota error
      }
    }
  };

  const handleAddBundleToCart = (resolved: ResolvedBundle) => {
    const addable = resolved.matchedItems.filter(
      (entry) => entry.product.inStock && entry.product.price > 0 && entry.quantity > 0
    );
    if (addable.length === 0) return;

    setCartItems((prev) => {
      let next = prev;
      for (const entry of addable) {
        next = applyCartQuantityDelta(next, entry.product, entry.quantity);
      }
      return next;
    });

    setReorderBannerMessage(
      `پکیج «${resolved.bundle.title}» با ${toPersianDigits(resolved.bundle.discountPercent)}٪ تخفیف ترکیبی به سبد خرید اضافه شد.`
    );
    navigateTo('cart');
  };

  const handleCreateSubscriptionFromCart = (
    title: string,
    cadenceDays: SubscriptionCadenceDays
  ): { ok: boolean; message?: string } => {
    const res = createSubscriptionFromCart(subscriptions, title, cadenceDays, cartItems);
    if (!res.ok) {
      return { ok: false, message: res.message };
    }
    persistSubscriptions(res.subscriptions);
    return {
      ok: true,
      message: `خرید دوره‌ای «${res.created.title}» فعال شد و در بخش خرید سریع در دسترس است.`,
    };
  };

  const handleOrderSubscriptionNow = (
    sub: RecurringSubscription
  ): { ok: boolean; message?: string } => {
    const byId = new Map<number, AppProduct>();
    for (const p of products) {
      byId.set(p.id, p);
      if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
        byId.set(p.wpProductId, p);
      }
    }

    const addable: Array<{ product: AppProduct; quantity: number }> = [];
    const unavailableNames: string[] = [];

    for (const item of sub.items) {
      const matched =
        byId.get(item.productId) ||
        (item.wpProductId ? byId.get(item.wpProductId) : undefined) ||
        products.find((p) => p.name === item.name);
      if (!matched || !matched.inStock || matched.price <= 0) {
        unavailableNames.push(item.name);
        continue;
      }
      addable.push({ product: matched, quantity: Math.max(1, Math.min(99, item.quantity)) });
    }

    if (addable.length === 0) {
      return {
        ok: false,
        message: 'متأسفانه اقلام این خرید دوره‌ای در حال حاضر ناموجود هستند.',
      };
    }

    setCartItems((prev) => {
      let next = prev;
      for (const entry of addable) {
        next = applyCartQuantityDelta(next, entry.product, entry.quantity);
      }
      return next;
    });

    persistSubscriptions(markSubscriptionOrdered(subscriptions, sub.id));

    if (unavailableNames.length > 0) {
      setReorderBannerMessage(
        `اقلام موجود اشتراک «${sub.title}» به سبد اضافه شد (${toPersianDigits(unavailableNames.length)} مورد ناموجود بود).`
      );
    } else {
      setReorderBannerMessage(
        `همه اقلام اشتراک دوره‌ای «${sub.title}» به سبد خرید اضافه شد.`
      );
    }
    navigateTo('cart');
    return { ok: true };
  };

  const handleToggleSubscriptionPause = (subId: string) => {
    persistSubscriptions(toggleSubscriptionPause(subscriptions, subId));
  };

  const handleDeleteSubscription = (subId: string) => {
    persistSubscriptions(deleteSubscription(subscriptions, subId));
  };

  const handleAddCartToActiveOrder = async (
    order: AppOrder
  ): Promise<{ ok: boolean; message?: string }> => {
    const res = await addItemsToActiveOrder(String(order.wpOrderId || order.id), cartItems);
    if (!res.ok) {
      return { ok: false, message: res.message || 'خطا در افزودن کالا به سفارش فعال.' };
    }
    if (res.order) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id || (res.order?.wpOrderId && o.wpOrderId === res.order.wpOrderId)
            ? res.order!
            : o
        )
      );
    }
    setCartItems([]);
    setAppliedCoupon(null);
    setReorderBannerMessage(null);
    setOrdersFilter('all');
    navigateTo('orders');
    return { ok: true, message: res.message };
  };

  const handleBulkAddFavoritesToCart = (productsToAdd: AppProduct[]) => {
    if (!Array.isArray(productsToAdd) || productsToAdd.length === 0) return;
    setCartItems((prev) => {
      let next = prev;
      for (const prod of productsToAdd) {
        next = applyCartQuantityDelta(next, prod, 1);
      }
      return next;
    });
  };

  const handleToggleRestockWatch = (product: AppProduct) => {
    if (!product || product.inStock) return;
    const togglePreview = toggleRestockWatchId(restockWatchIdsRef.current, product.id, 40);
    setRestockWatchIds((prev) => {
      const res = toggleRestockWatchId(prev, product.id, 40);
      const next = res.watching
        ? res.nextIds
        : res.nextIds.filter((id) => id !== product.wpProductId);
      restockWatchIdsRef.current = next;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('zabilo_restock_watch_v1', JSON.stringify(next));
        } catch {
          // Ignore quota error
        }
      }
      return next;
    });
    if (togglePreview.watching) {
      void reportOutOfStockDemand({
        productId: product.id,
        wpProductId: product.wpProductId,
        productName: product.name,
        source: 'watch',
      });
    }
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

  const handleRecordRecentSearch = useCallback((rawQuery: string) => {
    setRecentSearches((prev) => {
      const next = recordRecentSearchQuery(prev, rawQuery, 8);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('zabilo_recent_searches_v1', JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const handleRemoveRecentSearch = useCallback((target: string) => {
    setRecentSearches((prev) => {
      const next = removeRecentSearchQuery(prev, target);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('zabilo_recent_searches_v1', JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const handleClearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('zabilo_recent_searches_v1');
    }
  }, []);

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
          window.scrollTo(0, 0);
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
            const restocked = findNewlyRestockedWatchedProducts(
              restockWatchIdsRef.current,
              res.products
            );
            if (restocked.length > 0) {
              const notifiedIds = new Set<number>();
              for (const rp of restocked) {
                notifiedIds.add(rp.id);
                if (typeof rp.wpProductId === 'number') notifiedIds.add(rp.wpProductId);
              }
              setRestockWatchIds((prev) => {
                const next = prev.filter((id) => !notifiedIds.has(id));
                restockWatchIdsRef.current = next;
                if (typeof window !== 'undefined') {
                  try {
                    window.localStorage.setItem('zabilo_restock_watch_v1', JSON.stringify(next));
                  } catch {
                    // Ignore quota error
                  }
                }
                return next;
              });
              setRestockBannerProducts((prev) => {
                const seen = new Set(prev.map((p) => p.id));
                return [...prev, ...restocked.filter((p) => !seen.has(p.id))].slice(0, 4);
              });
            }
          }
        }
      } finally {
        setIsLoadingFilterProducts(false);
      }
    },
    []
  );

  const handleOpenSearch = (
    query = '',
    categoryId?: string,
    options?: { onlyDiscounted?: boolean }
  ) => {
    setSearchInitQuery(query);
    setSearchInitCategory(categoryId);
    setSearchInitOnlyDiscounted(Boolean(options?.onlyDiscounted));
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
    if (!product.inStock) {
      void reportOutOfStockDemand({
        productId: product.id,
        wpProductId: product.wpProductId,
        productName: product.name,
        source: 'view',
      });
    }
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
      const decodeSafe = (val: string) => {
        try {
          return decodeURIComponent(val);
        } catch {
          return val;
        }
      };
      const targetRaw = action.categoryId.trim();
      const targetDecoded = decodeSafe(targetRaw);
      const matchedCat = categories.find((c) => {
        const slugRaw = String(c.slug || '');
        const slugDecoded = decodeSafe(slugRaw);
        return (
          c.id === targetRaw ||
          c.id === targetDecoded ||
          slugRaw === targetRaw ||
          slugRaw === targetDecoded ||
          slugDecoded === targetRaw ||
          slugDecoded === targetDecoded ||
          (c.wpCategoryId !== undefined &&
            (String(c.wpCategoryId) === targetRaw || String(c.wpCategoryId) === targetDecoded)) ||
          c.name === targetRaw ||
          c.name === targetDecoded
        );
      });
      handleOpenSearch('', matchedCat?.id || targetDecoded);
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
      onExitStart={handleSplashExitStart}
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
          onOpenMyketStore={handleOpenMyketStore}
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
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 touch-manipulation transition-colors duration-100 ${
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
        className={`max-w-6xl mx-auto px-4 sm:px-6 pb-32 md:pb-24 ${
          route === 'home'
            ? 'pt-0 md:pt-3'
            : 'pt-[calc(var(--zabilo-safe-top)+10px)] md:pt-4'
        }`}
      >
        {restockBannerProducts.length > 0 && (
          <div
            data-testid="restock-alert-banner"
            role="status"
            className="mb-3 rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#0F7B33] text-white flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#114222] truncate">
                  {restockBannerProducts.length === 1
                    ? `خبر خوب! «${restockBannerProducts[0].name}» دوباره موجود شد`
                    : `خبر خوب! ${toPersianDigits(restockBannerProducts.length)} کالای منتظر موجود شدند`}
                </p>
                <p className="text-[11px] text-slate-600 tabular-nums truncate">
                  {restockBannerProducts.length === 1
                    ? formatToman(restockBannerProducts[0].price)
                    : restockBannerProducts.map((p) => p.name).join(' · ')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {restockBannerProducts[0] && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = restockBannerProducts[0];
                      handleUpdateCartQty(target, 1);
                      setRestockBannerProducts((prev) => prev.filter((p) => p.id !== target.id));
                    }}
                    className="h-8 px-3 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#0A5F26] transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن به سبد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = restockBannerProducts[0];
                      setRestockBannerProducts((prev) => prev.filter((p) => p.id !== target.id));
                      handleOpenProduct(target);
                    }}
                    className="h-8 px-2.5 rounded-xl bg-white border border-[#CBE5D2] text-[#0F7B33] text-xs font-bold hover:bg-[#E7F5EB] transition"
                  >
                    مشاهده
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="بستن اعلان موجود شدن کالا"
                onClick={() => setRestockBannerProducts([])}
                className="w-8 h-8 rounded-xl bg-white/80 text-slate-500 flex items-center justify-center hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div
          className={route === 'home' ? '' : 'hidden'}
          aria-hidden={route !== 'home'}
        >
          <HomeView
            isActive={route === 'home'}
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
            unreadNotificationsCount={unreadNotificationsCount}
            onOpenBanner={handleOpenBanner}
            lastOrder={lastEligibleOrder}
            orders={orders}
            bundles={remoteConfig.bundles}
            personalBundleConfig={remoteConfig.personalBundle}
            dueSubscriptions={dueSubscriptions}
            onReorderOrder={handleReorderOrder}
            onAddBundle={handleAddBundleToCart}
            onOrderDueSubscription={handleOrderSubscriptionNow}
            onOpenQuickBuy={() => navigateTo('quick-buy')}
            onOpenAiAssistant={() => navigateTo('ai-assistant')}
            aiAssistantAvailable={isAiAssistantAvailable}
            recentSearches={recentSearches}
            onRecordRecentSearch={handleRecordRecentSearch}
            onRemoveRecentSearch={handleRemoveRecentSearch}
            onClearRecentSearches={handleClearRecentSearches}
          />
        </div>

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
            key={`${searchInitQuery}-${searchInitCategory ?? ''}-${searchInitOnlyDiscounted ? 'disc' : 'all'}`}
            products={products}
            categories={categories}
            initialQuery={searchInitQuery}
            initialCategoryId={searchInitCategory}
            initialOnlyDiscounted={searchInitOnlyDiscounted}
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
            recentSearches={recentSearches}
            onRecordRecentSearch={handleRecordRecentSearch}
            onRemoveRecentSearch={handleRemoveRecentSearch}
            onClearRecentSearches={handleClearRecentSearches}
          />
        )}

        {route === 'product-detail' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            allProducts={products}
            cartQuantities={cartQuantities}
            cartQty={cartQuantities[selectedProduct.id] || 0}
            cartSubtotal={cartSummary.subtotal}
            cartUnits={cartSummary.totalUnits}
            isFavorite={favoriteIds.has(selectedProduct.id)}
            isWatchingRestock={
              restockWatchIds.includes(selectedProduct.id) ||
              (typeof selectedProduct.wpProductId === 'number' &&
                restockWatchIds.includes(selectedProduct.wpProductId))
            }
            onToggleRestockWatch={handleToggleRestockWatch}
            onBack={() => {
              handleBackStep('ui');
            }}
            onOpenProduct={handleOpenProduct}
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
            orders={orders}
            savedLists={savedLists}
            subscriptions={subscriptions}
            cartQuantities={cartQuantities}
            cartSubtotal={cartSummary.subtotal}
            cartUnits={cartSummary.totalUnits}
            onBack={() => {
              handleBackStep('ui');
            }}
            onOpenProduct={handleOpenProduct}
            onUpdateCartQty={handleUpdateCartQty}
            onApplySavedList={handleApplySavedList}
            onDeleteSavedList={handleDeleteSavedList}
            onOrderSubscriptionNow={handleOrderSubscriptionNow}
            onToggleSubscriptionPause={handleToggleSubscriptionPause}
            onDeleteSubscription={handleDeleteSubscription}
            onQuickCheckout={() => navigateTo('checkout')}
            onOpenCart={() => navigateTo('cart')}
            onSearchRemoteProducts={async (rawQuery) => {
              const clean = rawQuery.trim();
              if (clean.length < 2) return [];
              const res = await fetchStoreProductsByFilter({ search: clean });
              if (res.ok && res.products.length > 0) {
                setProducts((prev) => mergeCatalogProducts(prev, res.products));
                return res.products;
              }
              return [];
            }}
            onOpenAiAssistant={() => navigateTo('ai-assistant')}
            aiAssistantAvailable={isAiAssistantAvailable}
          />
        )}

        {route === 'ai-assistant' && (
          <AiAssistantView
            products={products}
            cartUnits={cartSummary.totalUnits}
            userPhone={userPhone}
            aiDailyLimitHint={remoteConfig.aiAssistant?.dailyLimit}
            onBack={() => handleBackStep('ui')}
            onOpenCart={() => navigateTo('cart')}
            onOpenProduct={handleOpenProduct}
            onAddSuggestedItemsToCart={(suggestedItems) => {
              setCartItems((prev) => {
                let next = prev;
                for (const entry of suggestedItems) {
                  if (!entry.product || !entry.product.inStock) continue;
                  next = applyCartQuantityDelta(next, entry.product, Math.max(1, entry.quantity));
                }
                return next;
              });
              navigateTo('cart');
            }}
          />
        )}

        {(route === 'cart' || route === 'checkout') && (
          <CartCheckoutView
            key={route}
            items={cartItems}
            products={products}
            orders={orders}
            savedLists={savedLists}
            addresses={addresses}
            remoteConfig={remoteConfig}
            appliedCoupon={appliedCoupon}
            customerName={userName}
            customerPhone={userPhone}
            walletBalance={walletBalance}
            loyaltyPointsBalance={loyaltyPointsBalance}
            initialStep={route === 'checkout' ? 'checkout' : 'cart'}
            reorderBannerMessage={reorderBannerMessage}
            onDismissReorderBanner={() => setReorderBannerMessage(null)}
            onBack={() => {
              handleBackStep('ui');
            }}
            onUpdateQty={(productId, delta) => {
              const found = cartItems.find((i) => i.product.id === productId);
              if (found) handleUpdateCartQty(found.product, delta);
            }}
            onAddSuggestedProduct={(product) => handleUpdateCartQty(product, 1)}
            onOpenProduct={handleOpenProduct}
            onRemoveItem={(productId) =>
              setCartItems((prev) =>
                prev.filter((i) => i.product.id !== productId)
              )
            }
            onClearCart={() => {
              setCartItems([]);
              setAppliedCoupon(null);
              setReorderBannerMessage(null);
              if (isAuthenticated && userPhone) {
                void sendCartHeartbeat({ itemsCount: 0, totalPrice: 0 });
              }
            }}
            onApplyCoupon={setAppliedCoupon}
            onAddAddress={handleAddAddress}
            onUpdateAddress={handleUpdateAddress}
            onSaveCartAsList={handleSaveCartAsList}
            onAddSavedListToCart={handleApplySavedList}
            onRepeatOrder={handleReorderOrder}
            activeAddableOrder={activeAddableOrder}
            onAddCartToActiveOrder={handleAddCartToActiveOrder}
            onCreateSubscriptionFromCart={handleCreateSubscriptionFromCart}
            onOrderCreated={(order, newWalletBalance, newLoyaltyBalance) => {
              setOrders((prev) => [order, ...prev]);
              setReorderBannerMessage(null);
              if (isAuthenticated && userPhone) {
                void sendCartHeartbeat({ itemsCount: 0, totalPrice: 0 });
              }
              if (typeof newWalletBalance === 'number') {
                handleWalletBalanceSync(newWalletBalance);
              } else {
                void getWalletSummary().then((w) => handleWalletBalanceSync(w.balance));
              }
              if (typeof newLoyaltyBalance === 'number') {
                setLoyaltyPointsBalance(newLoyaltyBalance);
              } else {
                void getLoyaltySummary('').then((l) => {
                  if (l.ok) {
                    setLoyaltySummary(l);
                    setLoyaltyPointsBalance(l.account?.pointsBalance ?? 0);
                  }
                });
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
            supportPhone={remoteConfig.supportPhone}
            onOpenCart={() => navigateTo('cart')}
            onOpenSupport={() => navigateTo('profile')}
            onSyncOrderToWp={handleSyncOrderToWp}
            onPayPendingOrder={handlePayPendingOrder}
            onCheckOrderPaymentStatus={handleCheckOrderPaymentStatus}
            onCancelPendingOrder={handleCancelPendingOrder}
            onReorderOrder={handleReorderOrder}
            onAddMoreToOrder={() => navigateTo('home')}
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
            loyaltyPointsBalance={loyaltyPointsBalance}
            loyaltyEnabled={Boolean(remoteConfig.loyalty?.enabled || loyaltySummary?.config?.enabled)}
            profileCompletionRewardEnabled={Boolean(
              remoteConfig.loyalty?.profileCompletionEnabled ??
                loyaltySummary?.config?.profileCompletionEnabled
            )}
            profileCompletionRewardPoints={
              remoteConfig.loyalty?.profileCompletionPoints ??
              loyaltySummary?.config?.profileCompletionPoints ??
              50
            }
            orders={orders}
            favoritesCount={favoriteProducts.length}
            favoriteProducts={favoriteProducts}
            cartQuantities={cartQuantities}
            addresses={addresses}
            cartUnits={cartSummary.totalUnits}
            supportPhone={remoteConfig.supportPhone}
            unreadNotificationsCount={unreadNotificationsCount}
            walletOpenSignal={walletOpenSignal}
            installedAppVersion={installedAppVersion}
            availableUpdateVersion={
              updateEvaluation.hasUpdate ? updateEvaluation.latestVersion : undefined
            }
            isCheckingUpdate={isCheckingUpdate}
            updateCheckFeedback={updateCheckFeedback}
            onCheckForUpdate={() => void handleManualUpdateCheck()}
            onOpenCart={() => navigateTo('cart')}
            onOpenLoyaltyClub={() => navigateTo('loyalty')}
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
            onBulkAddFavoritesToCart={handleBulkAddFavoritesToCart}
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
            onProfileCompletionRewardAwarded={(pts) => {
              if (pts > 0) {
                setLoyaltyPointsBalance((prev) => prev + pts);
              }
              void getLoyaltySummary('').then((summary) => {
                if (summary) {
                  setLoyaltySummary(summary);
                  setLoyaltyPointsBalance(summary.account?.pointsBalance ?? 0);
                }
              });
            }}
            onExtendedProfileSynced={({ name, email }) => {
              if (name && name.trim()) {
                setUserName(name.trim());
                window.localStorage.setItem('zabilo_user_name', name.trim());
              }
              if (typeof email === 'string' && email.trim()) {
                setUserEmail(email.trim());
                window.localStorage.setItem('zabilo_user_email', email.trim());
              }
            }}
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
              setLoyaltySummary(null);
              setLoyaltyPointsBalance(0);
              setAddresses([]);
              setOrders([]);
              setCrmNotifications([]);
              setIsAuthenticated(false);
            }}
          />
        )}

        {route === 'loyalty' && (
          <LoyaltyClubView
            userName={userName}
            walletBalance={walletBalance}
            remoteLoyaltyConfig={remoteConfig.loyalty}
            initialSummary={loyaltySummary}
            onSummaryUpdated={(nextSummary) => {
              setLoyaltySummary(nextSummary);
              setLoyaltyPointsBalance(nextSummary.account?.pointsBalance ?? 0);
            }}
            onBack={() => handleBackStep('ui')}
            onOpenWallet={() => {
              navigateTo('profile');
              setWalletOpenSignal((prev) => prev + 1);
            }}
            products={products}
            cartQuantities={cartQuantities}
            onChangeCartQty={handleUpdateCartQty}
            onOpenProduct={handleOpenProduct}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (5 Thumb-Zone Tabs; hidden inside AI chat composer & Loyalty Club) */}
      {route !== 'ai-assistant' && route !== 'loyalty' && (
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
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-2xl touch-manipulation transition-colors duration-100 ${
                  active ? 'text-[#0F7B33] bg-[#EBF7EE]' : 'text-slate-500'
                }`}
              >
                <item.Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Smart Live Floating Cart Summary Bar (auto-collapses to basket icon on vertical scroll) */}
      {cartSummary.totalUnits > 0 && isFloatingCartRoute && (
        <div
          className={`fixed left-3 right-3 sm:right-6 sm:left-auto sm:w-[350px] md:bottom-5 z-30 pointer-events-none flex justify-start ${
            route === 'loyalty'
              ? 'bottom-[calc(1rem+var(--zabilo-safe-bottom))]'
              : 'bottom-[calc(4.75rem+var(--zabilo-safe-bottom))]'
          }`}
        >
          <button
            type="button"
            data-testid="floating-cart-bubble"
            data-collapsed={isCartBubbleCollapsed ? 'true' : 'false'}
            onClick={() => navigateTo('cart')}
            aria-label={`مشاهده سبد خرید (${toPersianDigits(cartSummary.totalUnits)} کالا)`}
            className={`pointer-events-auto h-14 bg-[#0F7B33] text-white shadow-xl shadow-emerald-950/25 flex items-center hover:bg-[#0A5F26] active:scale-[0.98] rounded-2xl transition-[width,padding,box-shadow,background-color,transform] duration-500 ${
              isCartBubbleCollapsed
                ? 'w-14 px-2.5 justify-center gap-0 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-lg shadow-emerald-950/30'
                : 'w-full px-3.5 justify-between gap-2.5 ease-[cubic-bezier(0.34,1.22,0.64,1)]'
            }`}
          >
            <div
              className={`flex items-center min-w-0 transition-all duration-500 ${
                isCartBubbleCollapsed ? 'gap-0' : 'flex-1 gap-2.5'
              }`}
            >
              <div
                className={`relative w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.34,1.25,0.64,1)] ${
                  isCartBubbleCollapsed ? 'scale-105' : 'scale-100'
                }`}
              >
                <svg viewBox="0 0 36 36" className="w-5 h-5" aria-hidden="true">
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
                </svg>
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#0F7B33] text-[10px] font-black flex items-center justify-center tabular-nums shadow-xs">
                  {toPersianDigits(cartSummary.totalUnits)}
                </span>
              </div>

              <div
                aria-hidden={isCartBubbleCollapsed}
                className={`text-right min-w-0 overflow-hidden whitespace-nowrap transition-all ease-out ${
                  isCartBubbleCollapsed
                    ? 'max-w-0 opacity-0 translate-x-2 duration-200 delay-0'
                    : 'flex-1 max-w-[240px] opacity-100 translate-x-0 duration-300 delay-100'
                }`}
              >
                <p className="text-xs font-extrabold truncate tabular-nums">
                  {toPersianDigits(cartSummary.totalUnits)} کالا · {formatToman(cartSummary.subtotal)}
                </p>
                <p className="text-[11px] text-emerald-100 truncate tabular-nums">
                  {cartSummary.remainingForFreeShipping === 0
                    ? 'ارسال رایگان فعال شد'
                    : `${formatToman(cartSummary.remainingForFreeShipping)} تا ارسال رایگان`}
                </p>
              </div>
            </div>

            <span
              aria-hidden={isCartBubbleCollapsed}
              className={`inline-flex items-center gap-1 rounded-xl bg-white text-[#0F7B33] text-xs font-extrabold shrink-0 overflow-hidden whitespace-nowrap transition-all ease-out ${
                isCartBubbleCollapsed
                  ? 'max-w-0 opacity-0 scale-90 px-0 py-0 duration-150 delay-0'
                  : 'max-w-[130px] opacity-100 scale-100 px-2.5 py-1.5 duration-300 delay-150'
              }`}
            >
              <span>مشاهده سبد</span>
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            </span>
          </button>
        </div>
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
        notifications={mergedNotifications}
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
          if (item.source === 'crm' && item.crmId) {
            const targetCrmId = item.crmId;
            setCrmNotifications((prev) =>
              prev.map((n) => (n.crmId === targetCrmId ? { ...n, read: true } : n))
            );
            void markCrmNotificationRead(targetCrmId);
            if (item.data?.url) {
              handleOpenPushDestination({
                ...item.data,
                title: item.title,
                body: item.body,
              });
            }
            return;
          }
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
        onDeleteNotification={(item) => {
          if (item.source === 'crm' && item.crmId) {
            const targetCrmId = item.crmId;
            deleteCrmNotificationLocal(targetCrmId);
            setCrmNotifications((prev) => prev.filter((n) => n.crmId !== targetCrmId));
            return;
          }
          setPushNotifications(deletePushNotificationLocal(item.id));
        }}
        onClearAllNotifications={() => {
          const crmIds = crmNotifications
            .map((n) => Number(n.crmId || 0))
            .filter((x) => x > 0);
          const pushIds = pushNotifications
            .map((n) => Number(n.id || 0))
            .filter((x) => x > 0);
          clearAllCrmNotificationsLocal(crmIds);
          setCrmNotifications([]);
          setPushNotifications(clearAllPushNotificationsLocal(pushIds));
        }}
      />

      {/* In-App Version Update Modal */}
      <AppUpdateModal
        open={updateModalOpen}
        evaluation={updateEvaluation}
        progress={updateProgress}
        isNativeAndroid={isNativeAndroidUpdate}
        onStartUpdate={handleStartInAppUpdate}
        onOpenMyketStore={handleOpenMyketStore}
        onDismiss={() => {
          if (!updateEvaluation.forceUpdate) {
            dismissUpdateVersion(updateEvaluation.latestVersion);
            setUpdateModalOpen(false);
          }
        }}
      />

      {otaReadyVersion && (
        <div
          role="status"
          aria-live="polite"
          data-testid="ota-ready-toast"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-24px)] max-w-[404px] rounded-2xl bg-slate-900/95 text-white shadow-xl border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2.5 backdrop-blur-sm"
        >
          <div className="min-w-0 text-right">
            <p className="text-[12px] font-bold truncate">
              نسخه جدید ({otaReadyVersion}) آماده است
            </p>
            <p className="text-[10px] text-slate-300 truncate">
              در ورود بعدی یا با یک لمس فعال می‌شود
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => applyPendingOtaNow()}
              className="rounded-xl bg-[#0F7B33] hover:bg-[#0c662a] text-white text-[11px] font-bold px-3 py-1.5 transition"
            >
              بروزرسانی
            </button>
            <button
              type="button"
              onClick={() => setOtaReadyVersion('')}
              aria-label="بستن اعلان بروزرسانی"
              className="rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] px-2.5 py-1.5 transition"
            >
              بعداً
            </button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
