import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Home,
  LayoutGrid,
  Search,
  ShoppingBasket,
  User,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { CartCheckoutView } from './components/CartCheckoutView';
import { CategoriesView } from './components/CategoriesView';
import { HomeView } from './components/HomeView';
import { OnboardingAuthScreen } from './components/OnboardingAuthScreen';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { ProfileView } from './components/ProfileView';
import { QuickBuyView } from './components/QuickBuyView';
import { SearchView } from './components/SearchView';
import { ZabiloBasketBadgeIcon, ZabiloLogo } from './components/ZabiloVisuals';
import { SEED_REMOTE_CONFIG } from './data/seedCatalog';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  calculateCartSummary,
  normalizeIranPhone,
  resolveBannerAction,
  toPersianDigits,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type AppPromoBanner,
  type CartItem,
  type CouponInfo,
  type DeliveryAddress,
  type OrderStatus,
  type ZabiloRemoteConfig,
} from './lib/storeLogic';
import {
  getCustomerAddresses,
  getRemoteConfig,
  getSessionStatus,
  getStoreCatalog,
  getStoreOrders,
  getUserProfile,
  getWalletSummary,
  logoutSession,
  saveCustomerAddresses,
  syncOrderToWp,
  updateUserProfile,
} from './lib/zabiloApi';

type ActiveRoute =
  | 'home'
  | 'categories'
  | 'search'
  | 'quick-buy'
  | 'cart'
  | 'checkout'
  | 'orders'
  | 'profile'
  | 'product-detail';

export default function App() {
  const isOnline = useOnlineStatus();

  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(isAutostart);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(!isAutostart);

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

  const [route, setRoute] = useState<ActiveRoute>('home');
  const [previousRoute, setPreviousRoute] = useState<ActiveRoute>('home');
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
    try {
      const [catData, loadedOrders, loadedRemoteConfig] = await Promise.all([
        getStoreCatalog(forceSync),
        getStoreOrders(),
        getRemoteConfig(),
      ]);

      setProducts(Array.isArray(catData.products) ? catData.products : []);
      setCategories(Array.isArray(catData.categories) ? catData.categories : []);
      setCatalogSource(catData.source);

      if (Array.isArray(loadedOrders)) {
        setOrders(loadedOrders);
      }
      if (loadedRemoteConfig) {
        setRemoteConfig(loadedRemoteConfig);
      }
    } catch {
      // Keep existing state on transient network error
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndOrders(false);
  }, [loadCatalogAndOrders]);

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
    setCartItems((prev) => {
      const idx = prev.findIndex((x) => x.product.id === product.id);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { product, quantity: delta }];
      }
      const nextQty = prev[idx].quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((x) => x.product.id !== product.id);
      }
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity: nextQty };
      return copy;
    });
  };

  const handleSetCartQty = (product: AppProduct, qty: number) => {
    setCartItems((prev) => {
      if (qty <= 0) return prev.filter((x) => x.product.id !== product.id);
      const idx = prev.findIndex((x) => x.product.id === product.id);
      if (idx === -1) return [...prev, { product, quantity: qty }];
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity: qty };
      return copy;
    });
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

  const navigateTo = (next: ActiveRoute) => {
    setPreviousRoute(route);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSearch = (query = '', categoryId?: string) => {
    setSearchInitQuery(query);
    setSearchInitCategory(categoryId);
    navigateTo('search');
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

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-5 px-6 pt-[calc(var(--zabilo-safe-top)+16px)]">
        <ZabiloLogo />
        <p className="text-xs font-semibold text-slate-500">در حال بارگذاری فروشگاه زبیلو...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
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
            onOpenProduct={handleOpenProduct}
            onUpdateCartQty={handleUpdateCartQty}
            onToggleFavorite={handleToggleFavorite}
            onOpenCart={() => navigateTo('cart')}
            onOpenNotifications={() => setNotificationsOpen(true)}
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
            onBack={() => navigateTo('home')}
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
            onBack={() => navigateTo('home')}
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
            onBack={() =>
              navigateTo(
                previousRoute === 'product-detail' ? 'home' : previousRoute
              )
            }
            onUpdateCartQty={handleUpdateCartQty}
            onSetCartQty={handleSetCartQty}
            onToggleFavorite={handleToggleFavorite}
            onOpenCart={() => navigateTo('cart')}
          />
        )}

        {route === 'quick-buy' && (
          <QuickBuyView
            products={products}
            cartQuantities={cartQuantities}
            cartSubtotal={cartSummary.subtotal}
            cartUnits={cartSummary.totalUnits}
            onBack={() => navigateTo('home')}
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
            onBack={() => navigateTo('home')}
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
            onOrderCreated={(order, newWalletBalance) => {
              setOrders((prev) => [order, ...prev]);
              if (typeof newWalletBalance === 'number') {
                handleWalletBalanceSync(newWalletBalance);
              } else {
                void getWalletSummary().then((w) => handleWalletBalanceSync(w.balance));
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
            onOpenCart={() => navigateTo('cart')}
            onOpenOrdersWithFilter={(status) => {
              setOrdersFilter(status);
              navigateTo('orders');
            }}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onOpenProduct={handleOpenProduct}
            onToggleFavorite={handleToggleFavorite}
            onUpdateCartQty={handleUpdateCartQty}
            onAddAddress={handleAddAddress}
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

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-[calc(4.75rem+var(--zabilo-safe-bottom))] right-4 z-50 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-bold shadow-lg flex items-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>اینترنت گوشی قطع است — نمایش اطلاعات ذخیره‌شده</span>
        </div>
      )}

      {/* Notifications Drawer */}
      {notificationsOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-base font-extrabold text-slate-900">اعلان‌های زبیلو</h2>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl bg-slate-50 p-3 space-y-1">
                <p className="font-bold text-slate-900">وضعیت اتصال به فروشگاه</p>
                <p className="text-slate-600">
                  {catalogSource === 'wordpress'
                    ? 'کاتالوگ، بنرها و سفارش‌ها به‌صورت خودکار و ایمن با فروشگاه زبیلو همگام هستند.'
                    : 'در حال برقراری ارتباط با فروشگاه زبیلو؛ لطفاً اینترنت خود را بررسی کنید.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
