import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Mic,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBasket,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import {
  buildHomeCategoryShelves,
  buildPersonalSmartBundle,
  buildReorderCartPlan,
  findConsumptionReorderReminders,
  formatToman,
  getLowStockBadgeLabel,
  getRootCategories,
  getTopDiscountedProducts,
  resolveBannerAction,
  resolveBundleProducts,
  searchCatalogProducts,
  sortProductsInStockFirst,
  toPersianDigits,
  type AppCategory,
  type AppOrder,
  type AppProduct,
  type AppPromoBanner,
  type PersonalBundleConfig,
  type PromoBundle,
  type RecurringSubscription,
  type ResolvedBundle,
} from '../lib/storeLogic';
import {
  CategoryVisual,
  ProductVisual,
  UserAvatarGraphic,
  ZabiloBasketBadgeIcon,
} from './ZabiloVisuals';

interface HomeViewProps {
  userName: string;
  userAvatar?: string;
  products: AppProduct[];
  categories: AppCategory[];
  banners: AppPromoBanner[];
  cartQuantities: Record<number, number>;
  favoriteIds: Set<number>;
  catalogSource: 'wordpress' | 'unconfigured' | 'error';
  isSyncing: boolean;
  onSyncCatalog: () => void;
  onOpenSearch: (
    initialQuery?: string,
    categoryId?: string,
    options?: { onlyDiscounted?: boolean }
  ) => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectCategoryFilter?: (categoryId: string) => void;
  onOpenProduct: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onToggleFavorite: (productId: number) => void;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount?: number;
  onOpenBanner?: (banner: AppPromoBanner) => void;
  lastOrder?: AppOrder;
  orders?: AppOrder[];
  bundles?: PromoBundle[];
  personalBundleConfig?: PersonalBundleConfig;
  dueSubscriptions?: RecurringSubscription[];
  onReorderOrder?: (order: AppOrder) => { ok: boolean; message?: string };
  onAddBundle?: (resolved: ResolvedBundle) => void;
  onOrderDueSubscription?: (sub: RecurringSubscription) => void;
  onOpenQuickBuy?: () => void;
  onOpenAiAssistant?: () => void;
  aiAssistantAvailable?: boolean;
  recentSearches?: string[];
  onRecordRecentSearch?: (query: string) => void;
  onRemoveRecentSearch?: (query: string) => void;
  onClearRecentSearches?: () => void;
  isActive?: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  userName,
  userAvatar,
  products,
  categories,
  banners,
  cartQuantities,
  favoriteIds,
  catalogSource,
  isSyncing,
  onSyncCatalog,
  onOpenSearch,
  onSelectCategory,
  onSelectCategoryFilter,
  onOpenProduct,
  onUpdateCartQty,
  onToggleFavorite,
  onOpenCart,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  onOpenBanner,
  lastOrder,
  orders = [],
  bundles = [],
  personalBundleConfig,
  dueSubscriptions = [],
  onReorderOrder,
  onAddBundle,
  onOrderDueSubscription,
  onOpenQuickBuy,
  onOpenAiAssistant,
  aiAssistantAvailable = false,
  recentSearches = [],
  onRecordRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  isActive = true,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingBanner, setIsDraggingBanner] = useState(false);
  const [failedBannerImgs, setFailedBannerImgs] = useState<Record<string, boolean>>({});
  const [visibleShelfCount, setVisibleShelfCount] = useState<number>(3);
  const [visibleGridCount, setVisibleGridCount] = useState<number>(12);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const searchContainerRef = useRef<HTMLFormElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const dragOffsetXRef = useRef(0);
  const isHorizontalDragRef = useRef<boolean | null>(null);
  const didSwipeRef = useRef(false);
  const shelfRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const scrollShelf = (key: string, direction: 'prev' | 'next') => {
    const el = shelfRefs.current[key];
    if (!el) return;
    // In RTL containers, positive scrollLeft moves toward start (right) and negative toward end (left)
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'next' ? -step : step,
      behavior: 'smooth',
    });
  };

  const { isListening, voiceError, startListening, stopListening, clearVoiceError } =
    useVoiceSearch((spokenText) => {
      setSearchInput(spokenText);
      onRecordRecentSearch?.(spokenText);
      setSearchFocused(false);
      onOpenSearch(spokenText);
    });

  const firstName = userName.split(' ')[0] || 'کاربر';

  // Only top-level parent categories appear in the main Home 2-row grid
  const visibleCategories = useMemo(
    () => getRootCategories(categories),
    [categories]
  );

  const visibleProducts = useMemo(
    () => sortProductsInStockFirst(products),
    [products]
  );

  const discountedProducts = useMemo(
    () => getTopDiscountedProducts(products, 12),
    [products]
  );

  const totalCartUnits = Object.values(cartQuantities).reduce((a, b) => a + b, 0);
  const activeBanners = banners;
  const lastOrderPlan = useMemo(
    () => (lastOrder && onReorderOrder ? buildReorderCartPlan(lastOrder, products) : null),
    [lastOrder, onReorderOrder, products]
  );
  const canRepeatLastOrder = Boolean(lastOrder && lastOrderPlan && lastOrderPlan.addableItems.length > 0);
  const resolvedBundles = useMemo(() => {
    const adminBundles = bundles
      .map((bundle) => resolveBundleProducts(bundle, products))
      .filter((resolved) => resolved.available);
    const personalEnabled = personalBundleConfig?.enabled !== false;
    const personalBundle = personalEnabled
      ? buildPersonalSmartBundle(orders, products, {
          discountPercent: personalBundleConfig?.discountPercent ?? 0,
          limit: 3,
        })
      : null;
    return personalBundle ? [...adminBundles, personalBundle] : adminBundles;
  }, [bundles, orders, personalBundleConfig, products]);
  const consumptionReminders = useMemo(
    () => findConsumptionReorderReminders(orders, products, { cartQuantities, limit: 4 }),
    [cartQuantities, orders, products]
  );
  const categoryShelves = useMemo(
    () =>
      buildHomeCategoryShelves(categories, products, orders, {
        maxShelves: 8,
        itemsPerShelf: 10,
      }),
    [categories, products, orders]
  );
  const hasMoreShelves =
    activeCategory === 'all' &&
    categoryShelves.length > 0 &&
    visibleShelfCount < categoryShelves.length;
  const hasMoreGridItems =
    (activeCategory !== 'all' || categoryShelves.length === 0) &&
    visibleGridCount < visibleProducts.length;
  const safeSlideIdx =
    activeBanners.length > 0
      ? ((slideIdx % activeBanners.length) + activeBanners.length) % activeBanners.length
      : 0;
  const currentSlide = activeBanners[safeSlideIdx];

  useEffect(() => {
    setVisibleGridCount(12);
  }, [activeCategory]);

  useEffect(() => {
    if (!isActive) {
      setSearchFocused(false);
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive || (!hasMoreShelves && !hasMoreGridItems)) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (hasMoreShelves) {
          setVisibleShelfCount((prev) => Math.min(prev + 2, categoryShelves.length));
        } else if (hasMoreGridItems) {
          setVisibleGridCount((prev) => Math.min(prev + 12, visibleProducts.length));
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isActive, hasMoreShelves, hasMoreGridItems, categoryShelves.length, visibleProducts.length]);

  useEffect(() => {
    if (!isActive || activeBanners.length <= 1 || isDraggingBanner) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeBanners.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isActive, activeBanners.length, isDraggingBanner]);

  const handleBannerTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (activeBanners.length <= 1 || e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
    dragOffsetXRef.current = 0;
    isHorizontalDragRef.current = null;
    didSwipeRef.current = false;
    setIsDraggingBanner(true);
    setDragOffsetX(0);
  };

  const handleBannerTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (
      activeBanners.length <= 1 ||
      touchStartXRef.current === null ||
      touchStartYRef.current === null ||
      e.touches.length !== 1
    ) {
      return;
    }
    const t = e.touches[0];
    const dx = t.clientX - touchStartXRef.current;
    const dy = t.clientY - touchStartYRef.current;

    if (isHorizontalDragRef.current === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      isHorizontalDragRef.current = Math.abs(dx) > Math.abs(dy);
    }

    if (isHorizontalDragRef.current) {
      if (Math.abs(dx) > 12) {
        didSwipeRef.current = true;
      }
      const clamped = Math.max(-160, Math.min(160, dx));
      dragOffsetXRef.current = clamped;
      setDragOffsetX(clamped);
    }
  };

  const handleBannerTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    let finalDx = dragOffsetXRef.current;
    let isHoriz = isHorizontalDragRef.current;
    if (
      touchStartXRef.current !== null &&
      touchStartYRef.current !== null &&
      e.changedTouches &&
      e.changedTouches.length > 0
    ) {
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStartXRef.current;
      const dy = t.clientY - touchStartYRef.current;
      if (isHoriz === null && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
        isHoriz = true;
      }
      if (isHoriz && Math.abs(dx) > Math.abs(finalDx)) {
        finalDx = dx;
      }
    }

    if (isHoriz && activeBanners.length > 1) {
      if (finalDx >= 36) {
        didSwipeRef.current = true;
        setSlideIdx((prev) => (prev + 1) % activeBanners.length);
      } else if (finalDx <= -36) {
        didSwipeRef.current = true;
        setSlideIdx((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    dragOffsetXRef.current = 0;
    isHorizontalDragRef.current = null;
    setDragOffsetX(0);
    setIsDraggingBanner(false);
    if (didSwipeRef.current) {
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 120);
    }
  };

  const instantMatches = useMemo(
    () =>
      searchInput.trim().length < 2
        ? []
        : searchCatalogProducts(products, searchInput, { limit: 6 }),
    [products, searchInput]
  );

  const cleanSearchTrimmed = searchInput.trim();
  const showInstantMatches = searchFocused && cleanSearchTrimmed.length >= 2;
  const showRecentDropdown =
    searchFocused && cleanSearchTrimmed.length === 0 && recentSearches.length > 0;
  const isSearchDropdownOpen = showInstantMatches || showRecentDropdown;

  useEffect(() => {
    if (!isSearchDropdownOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(ev.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    const handleCloseOverlay = (ev: Event) => {
      ev.preventDefault();
      setSearchFocused(false);
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchDropdownOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim();
    if (clean.length >= 2) {
      onRecordRecentSearch?.(clean);
    }
    setSearchFocused(false);
    onOpenSearch(clean);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Sticky Top Bar + Search Box (single-row non-sticky toolbar on desktop) */}
      <div className="sticky top-0 md:static z-30 -mx-4 sm:-mx-6 md:mx-0 px-4 sm:px-6 md:px-0 pt-[calc(var(--zabilo-safe-top)+8px)] md:pt-0 pb-2.5 md:pb-0 bg-[#F6FAF7]/95 md:bg-transparent backdrop-blur-md md:backdrop-blur-none border-b border-[#E3EDE6]/80 md:border-b-0 space-y-2.5">
        <div className="space-y-2.5 md:space-y-0 md:flex md:items-center md:justify-between md:gap-6">
        <header className="flex items-center justify-between gap-3 md:shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatarGraphic size="sm" avatar={userAvatar} />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate whitespace-nowrap">
                سلام {firstName}
              </h1>
              <p className="text-xs text-slate-500 whitespace-nowrap">امروز چی لازم داری؟</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 md:hidden">
            <button
              type="button"
              onClick={onSyncCatalog}
              aria-label="بروزرسانی محصولات فروشگاه"
              title="بروزرسانی محصولات"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-[#0F7B33] hover:border-[#0F7B33]/40 transition"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-[#0F7B33]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="اعلان‌ها"
              className="relative min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-[#0F7B33] transition"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F7B33] text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                  {toPersianDigits(unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount)}
                </span>
              )}
            </button>

            <div>
              <ZabiloBasketBadgeIcon
                count={totalCartUnits}
                onClick={onOpenCart}
                ariaLabel="مشاهده زنبیل خرید"
              />
            </div>
          </div>
        </header>

        {/* Search Bar + Instant Live Dropdown */}
        <form ref={searchContainerRef} onSubmit={handleSearchSubmit} className="relative md:flex-1 md:max-w-2xl">
          <label htmlFor="home-search-input" className="sr-only">
            جستجوی محصول
          </label>
          <input
            id="home-search-input"
            type="text"
            value={searchInput}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!searchFocused) setSearchFocused(true);
            }}
            placeholder="دنبال چه محصولی هستید؟"
            className={`w-full h-11 rounded-2xl bg-white border border-slate-200/90 shadow-xs pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7B33] ${
              searchInput ? 'pl-20' : 'pl-12'
            }`}
          />
          <button
            type="submit"
            aria-label="جستجو"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#0F7B33] hover:bg-[#EFF7F1]"
          >
            <Search className="w-5 h-5" />
          </button>
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchFocused(true);
                }}
                aria-label="پاک کردن متن جستجو"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => (isListening ? stopListening() : startListening())}
              aria-label={isListening ? 'توقف جستجوی صوتی' : 'جستجوی صوتی'}
              aria-pressed={isListening}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition ${
                isListening
                  ? 'bg-[#0F7B33] text-white animate-pulse'
                  : 'text-[#0F7B33] hover:bg-[#EFF7F1]'
              }`}
            >
              <Mic className="w-5 h-5" />
            </button>
          </div>

          {showInstantMatches && (
            <div
              role="region"
              aria-label="نتایج سریع جستجو"
              data-testid="home-instant-search-dropdown"
              className="absolute top-full left-0 right-0 mt-1.5 z-40 rounded-2xl bg-white border border-[#D4EAD9] shadow-xl shadow-emerald-950/10 max-h-[60vh] overflow-y-auto divide-y divide-slate-100"
            >
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FCF9]">
                <span className="text-xs font-bold text-[#0F7B33] tabular-nums">
                  {toPersianDigits(instantMatches.length)} نتیجه فوری
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onRecordRecentSearch?.(cleanSearchTrimmed);
                    setSearchFocused(false);
                    onOpenSearch(cleanSearchTrimmed);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7B33] hover:underline"
                >
                  <span>مشاهده همه نتایج</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {instantMatches.length === 0 ? (
                <div className="p-4 text-center space-y-2.5">
                  <p className="text-xs font-semibold text-slate-600">
                    محصولی با عبارت «{cleanSearchTrimmed}» پیدا نشد.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onRecordRecentSearch?.(cleanSearchTrimmed);
                      setSearchFocused(false);
                      onOpenSearch(cleanSearchTrimmed);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#EFF7F1] text-[#0F7B33] text-xs font-bold hover:bg-[#E1F1E5]"
                  >
                    جستجوی پیشرفته یا درخواست محصول
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {instantMatches.map((item) => {
                    const itemQty = cartQuantities[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[#FAFDFB] transition"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onRecordRecentSearch?.(cleanSearchTrimmed);
                            setSearchFocused(false);
                            onOpenProduct(item);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-right"
                        >
                          <div className="w-11 h-11 rounded-xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                            <ProductVisual
                              image={item.image}
                              visualKey={item.visualKey}
                              name={item.name}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                              {item.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] tabular-nums">
                              {item.inStock ? (
                                <span className="font-extrabold text-[#0F7B33]">
                                  {formatToman(item.price)}
                                </span>
                              ) : (
                                <span className="font-bold text-rose-600">ناموجود</span>
                              )}
                              {item.categoryName && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-500 truncate">{item.categoryName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        {itemQty === 0 ? (
                          <button
                            type="button"
                            disabled={!item.inStock}
                            onClick={() => {
                              if (!item.inStock) return;
                              onRecordRecentSearch?.(cleanSearchTrimmed);
                              onUpdateCartQty(item, 1);
                            }}
                            className="h-8 px-2.5 rounded-xl bg-[#0F7B33] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed shrink-0 transition"
                          >
                            {item.inStock && <Plus className="w-3.5 h-3.5" />}
                            <span>{item.inStock ? 'افزودن' : 'ناموجود'}</span>
                          </button>
                        ) : (
                          <div className="h-8 px-1 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!item.inStock}
                              onClick={() => onUpdateCartQty(item, 1)}
                              aria-label={`افزایش ${item.name}`}
                              className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-extrabold text-slate-900 tabular-nums min-w-[16px] text-center">
                              {toPersianDigits(itemQty)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(item, -1)}
                              aria-label={`کاهش ${item.name}`}
                              className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showRecentDropdown && (
            <div
              role="region"
              aria-label="جستجوهای اخیر"
              data-testid="home-recent-searches-dropdown"
              className="absolute top-full left-0 right-0 mt-1.5 z-40 rounded-2xl bg-white border border-[#D4EAD9] shadow-xl shadow-emerald-950/10 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="w-3.5 h-3.5 text-[#0F7B33]" />
                  <span>جستجوهای اخیر</span>
                </span>
                {onClearRecentSearches && (
                  <button
                    type="button"
                    onClick={onClearRecentSearches}
                    className="text-[11px] font-semibold text-slate-500 hover:text-rose-600"
                  >
                    پاک کردن همه
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-xl bg-[#F6FAF7] border border-[#D4EAD9] text-xs font-medium text-slate-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput(term);
                        onRecordRecentSearch?.(term);
                        setSearchFocused(false);
                        onOpenSearch(term);
                      }}
                      className="px-2.5 py-1.5 hover:text-[#0F7B33]"
                    >
                      {term}
                    </button>
                    {onRemoveRecentSearch && (
                      <button
                        type="button"
                        aria-label={`حذف جستجوی ${term}`}
                        onClick={() => onRemoveRecentSearch(term)}
                        className="pl-2 pr-1 py-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSyncCatalog}
            aria-label="بروزرسانی محصولات فروشگاه"
            title="بروزرسانی محصولات"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-[#0F7B33] hover:border-[#0F7B33]/40 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-[#0F7B33]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="اعلان‌ها"
            className="relative min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-[#0F7B33] transition"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F7B33] text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                {toPersianDigits(unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount)}
              </span>
            )}
          </button>
        </div>
        </div>

        {isListening && (
          <div
            role="status"
            className="rounded-xl bg-[#EBF7EE] border border-[#CBE5D2] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[#0F7B33]"
          >
            <div className="flex items-center gap-2">
              <Mic className="w-3.5 h-3.5 animate-pulse shrink-0" />
              <span>در حال شنیدن صدای شما...</span>
            </div>
            <button
              type="button"
              onClick={stopListening}
              className="text-[11px] px-2 py-0.5 rounded-lg bg-white border border-[#CBE5D2]"
            >
              توقف
            </button>
          </div>
        )}

        {voiceError && (
          <div
            role="alert"
            className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-800"
          >
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={clearVoiceError}
              aria-label="بستن پیام خطای صوتی"
              className="text-amber-600 hover:text-amber-900 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 2-Row Top-Level Category Grid (full balanced grid on desktop) */}
      <section aria-label="دسته‌بندی‌های سریع">
        <div
          data-testid="home-categories-grid"
          className="grid grid-rows-2 grid-flow-col auto-cols-[70px] sm:auto-cols-[76px] lg:grid-rows-none lg:grid-flow-row lg:grid-cols-8 xl:grid-cols-10 gap-x-1 gap-y-2.5 lg:gap-3 overflow-x-auto lg:overflow-visible no-scrollbar pb-1"
        >
          <button
            type="button"
            onClick={() => onOpenSearch('')}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center border bg-[#E9F5EC] border-[#0F7B33]/30 hover:border-[#0F7B33] transition">
              <ShoppingBasket className="w-7 h-7 text-[#0F7B33]" />
            </div>
            <span className="w-full px-1 py-0.5 rounded-lg text-[11px] font-semibold text-center leading-4 line-clamp-2 text-slate-800">
              همه
            </span>
          </button>

          {visibleCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              data-testid={`home-category-${cat.id}`}
              onClick={() => {
                onSelectCategoryFilter?.(cat.id);
                onSelectCategory(cat.id);
              }}
              className="flex flex-col items-center gap-1.5 group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center border overflow-hidden transition bg-white border-slate-200/80 group-hover:border-[#0F7B33]/60 group-active:scale-[0.97]">
                <CategoryVisual
                  visualKey={cat.visualKey}
                  image={cat.image}
                  name={cat.name}
                  size="sm"
                />
              </div>
              <span className="w-full px-1 py-0.5 rounded-lg text-[11px] font-semibold text-center leading-4 line-clamp-2 break-words text-slate-700 group-hover:text-[#0F7B33]">
                {cat.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Promotional Hero Section (2-column split on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
      {activeBanners.length > 0 && currentSlide && (
      <section
        aria-label={currentSlide.title}
        data-no-swipe-back="true"
        onTouchStart={handleBannerTouchStart}
        onTouchMove={handleBannerTouchMove}
        onTouchEnd={handleBannerTouchEnd}
        onTouchCancel={handleBannerTouchEnd}
        className="lg:col-span-8 relative rounded-2xl lg:rounded-3xl overflow-hidden min-h-[108px] sm:min-h-[126px] lg:min-h-[268px] xl:min-h-[296px] border border-[#D9EDE0] shadow-xs touch-pan-y select-none group"
      >
        <div
          className={`flex w-full h-full ${
            isDraggingBanner ? '' : 'transition-transform duration-300 ease-out'
          }`}
          style={{
            transform: `translate3d(calc(${safeSlideIdx * 100}% + ${dragOffsetX}px), 0, 0)`,
          }}
        >
          {activeBanners.map((slide, idx) => {
            const slideKey = slide.id || String(idx);
            const action = resolveBannerAction(slide);
            const imgSrc =
              !failedBannerImgs[slideKey] && slide.imageUrl
                ? slide.imageUrl
                : '/src/assets/images/hero_veggie_basket_1796286039427.jpg';
            return (
              <div
                key={slideKey}
                className="relative w-full shrink-0 min-h-[108px] sm:min-h-[126px] lg:min-h-[268px] xl:min-h-[296px]"
              >
                <img
                  src={imgSrc}
                  alt={slide.title}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedBannerImgs((prev) => ({ ...prev, [slideKey]: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-l from-[#092914]/92 via-[#0C351A]/72 to-[#0C351A]/20" />

                <div className="relative z-10 px-4 py-2.5 sm:px-5 sm:py-3 lg:px-8 lg:py-8 flex flex-col justify-between lg:justify-center min-h-[108px] sm:min-h-[126px] lg:min-h-[268px] xl:min-h-[296px] h-full gap-2 lg:gap-4">
                  <div className="max-w-md lg:max-w-lg space-y-0.5 lg:space-y-2">
                    <h2 className="text-sm sm:text-lg lg:text-2xl xl:text-3xl font-extrabold text-white leading-snug line-clamp-1 lg:line-clamp-2">
                      {slide.title}
                    </h2>
                    <p className="text-xs sm:text-base lg:text-xl font-black text-[#86EFAC] leading-snug line-clamp-1">
                      {slide.highlight}
                    </p>
                    {slide.subtitle && (
                      <p className="text-[11px] sm:text-xs lg:text-sm text-white/90 leading-4 lg:leading-6 line-clamp-1 lg:line-clamp-2">
                        {slide.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0 lg:pt-1">
                    {action.kind === 'url' ? (
                      <a
                        href={action.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (didSwipeRef.current) e.preventDefault();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 lg:px-5 py-1.5 lg:py-2.5 rounded-xl bg-white text-[#0F7B33] text-xs lg:text-sm font-extrabold shadow-sm hover:bg-[#ECFDF5] transition"
                      >
                        <span>{slide.ctaText || 'مشاهده'}</span>
                        <ArrowLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (didSwipeRef.current) return;
                          if (onOpenBanner) {
                            onOpenBanner(slide);
                          } else if (slide.targetCategoryId) {
                            onSelectCategory(slide.targetCategoryId);
                          } else {
                            onOpenSearch('');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 lg:px-5 py-1.5 lg:py-2.5 rounded-xl bg-white text-[#0F7B33] text-xs lg:text-sm font-extrabold shadow-sm hover:bg-[#ECFDF5] transition"
                      >
                        <span>{slide.ctaText || 'مشاهده'}</span>
                        <ArrowLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {activeBanners.length > 1 && (
          <>
            <button
              type="button"
              aria-label="اسلاید قبلی"
              onClick={() => setSlideIdx((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)}
              className="hidden lg:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#0F7B33] shadow-sm items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="اسلاید بعدی"
              onClick={() => setSlideIdx((prev) => (prev + 1) % activeBanners.length)}
              className="hidden lg:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#0F7B33] shadow-sm items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="absolute bottom-3 left-4 sm:left-5 lg:bottom-4 lg:left-6 z-20 flex items-center gap-1.5">
              {activeBanners.map((s, idx) => (
                <button
                  key={s.id || idx}
                  type="button"
                  aria-label={`اسلاید ${toPersianDigits(idx + 1)}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === safeSlideIdx ? 'w-5 bg-white' : 'w-2 bg-white/45'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </section>
      )}

      {/* Desktop Companion Quick-Action Panel */}
      <aside
        className={`hidden lg:flex flex-col justify-between gap-3 ${
          activeBanners.length > 0 && currentSlide ? 'lg:col-span-4' : 'lg:col-span-12'
        }`}
      >
        {aiAssistantAvailable && onOpenAiAssistant ? (
          <div className="flex-1 rounded-3xl bg-white border border-[#CFE6D5] p-5 flex flex-col justify-between gap-3 shadow-2xs">
            <div className="space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                دستیار خرید هوشمند زبیلو
              </h3>
              <p className="text-xs text-slate-600 leading-6">
                بودجه و نیازت رو بگو تا سبد خریدت رو خودکار از کالاهای موجود بچینیم.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAiAssistant}
              className="w-full h-10 px-4 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] transition"
            >
              <span>شروع خرید هوشمند</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex-1 rounded-3xl bg-white border border-[#D9EDE0] p-5 flex flex-col justify-between gap-3 shadow-2xs">
            <div className="space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center">
                <ShoppingBasket className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                خرید سریع و آسان
              </h3>
              <p className="text-xs text-slate-600 leading-6">
                همه اقلام روزمره منزل را با تحویل منظم درب منزل سفارش دهید.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenQuickBuy ? onOpenQuickBuy() : onOpenSearch(''))}
              className="w-full h-10 px-4 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] transition"
            >
              <span>ورود به خرید سریع</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}

        {canRepeatLastOrder && lastOrder && lastOrderPlan && onReorderOrder ? (
          <div className="rounded-3xl bg-[#EFF7F1] border border-[#CBE5D2] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#114222] truncate">
                تکرار سفارش #{toPersianDigits(lastOrder.orderNumber)}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums truncate">
                {toPersianDigits(lastOrderPlan.addedUnits)} قلم آماده افزودن به سبد
              </p>
            </div>
            <button
              type="button"
              onClick={() => onReorderOrder(lastOrder)}
              className="h-9 px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] shrink-0 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>خرید مجدد</span>
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-[#EFF7F1] border border-[#CBE5D2] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#114222] truncate">
                تخفیف‌های ویژه امروز
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                مشاهده کالاهای پرتخفیف و پیشنهادی
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSearch('', undefined, { onlyDiscounted: true })}
              className="h-9 px-3.5 rounded-xl bg-white border border-[#CBE5D2] text-[#0F7B33] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#E1F1E5] shrink-0 transition"
            >
              <span>مشاهده</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </aside>
      </div>

      {/* Zebilo AI Shopping Assistant Entry Card (mobile/tablet; shown inside desktop hero panel) */}
      {aiAssistantAvailable && onOpenAiAssistant && (
        <section
          aria-label="دستیار خرید هوشمند"
          data-testid="home-ai-assistant-card"
          className="lg:hidden rounded-3xl bg-gradient-to-l from-[#EFF7F1] via-white to-[#F4FAF5] border border-[#CFE6D5] p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-2xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#0F7B33] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-[#114222] truncate">
                دستیار خرید هوشمند زبیلو
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                بودجه و نیازت رو بگو، سبدت رو خودکار از کالاهای موجود بچینم!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="h-10 px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] active:scale-[0.98] transition shrink-0"
          >
            <span>شروع</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* One-Tap Repeat Last Order Shortcut (mobile/tablet; shown inside desktop hero panel) */}
      {canRepeatLastOrder && lastOrder && lastOrderPlan && onReorderOrder && (
        <section
          aria-label="تکرار سریع آخرین سفارش"
          className="lg:hidden rounded-3xl bg-white border border-[#D4EAD9] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center -space-x-2 space-x-reverse shrink-0">
              {lastOrderPlan.addableItems.slice(0, 3).map(({ product }) => (
                <div
                  key={product.id}
                  className="w-11 h-11 rounded-xl bg-[#FAFDFB] border border-[#D4EAD9] overflow-hidden flex items-center justify-center"
                >
                  <ProductVisual
                    image={product.image}
                    visualKey={product.visualKey}
                    name={product.name}
                  />
                </div>
              ))}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                تکرار آخرین سفارش (#{toPersianDigits(lastOrder.orderNumber)})
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {toPersianDigits(lastOrderPlan.addedUnits)} قلم کالای موجود آماده افزودن به سبد
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onReorderOrder(lastOrder)}
            className="h-10 px-4 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] active:scale-[0.98] transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>خرید مجدد یکجا</span>
          </button>
        </section>
      )}

      {/* Due Recurring Subscription Reminder */}
      {dueSubscriptions.length > 0 && onOrderDueSubscription && (
        <section
          aria-label="یادآور خرید دوره‌ای"
          data-testid="home-due-subscriptions"
          className="rounded-3xl bg-[#FFF8EB] border border-[#F5DCB0] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-amber-950 truncate">
                زمان سفارش دوره‌ای «{dueSubscriptions[0].title}» رسیده است
              </p>
              <p className="text-[11px] text-amber-800/90 mt-0.5 tabular-nums truncate">
                {toPersianDigits(dueSubscriptions[0].items.length)} قلم کالا · هر{' '}
                {toPersianDigits(dueSubscriptions[0].cadenceDays)} روز یک‌بار
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOrderDueSubscription(dueSubscriptions[0])}
              className="h-9 px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] transition"
            >
              افزودن به سبد
            </button>
            {onOpenQuickBuy && (
              <button
                type="button"
                onClick={onOpenQuickBuy}
                className="h-9 px-3 rounded-xl bg-white border border-[#E9D1A1] text-amber-900 text-xs font-bold hover:bg-amber-50 transition"
              >
                مدیریت
              </button>
            )}
          </div>
        </section>
      )}

      {/* Ready-Made Promo Bundles Carousel */}
      {resolvedBundles.length > 0 && onAddBundle && (
        <section
          aria-label="زنبیلت رو سریع پر کن"
          data-testid="home-promo-bundles"
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#0F7B33]" />
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                زنبیلت رو سریع پر کن
              </h2>
            </div>
            {resolvedBundles.some((r) => r.bundle.discountPercent > 0) && (
              <span className="text-[11px] font-bold text-[#0F7B33]">
                تخفیف ترکیبی خودکار
              </span>
            )}
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-4 lg:overflow-visible no-scrollbar pb-1">
            {resolvedBundles.map((resolved) => (
              <article
                key={resolved.bundle.id}
                className="w-[272px] sm:w-[292px] lg:w-auto shrink-0 rounded-3xl bg-white border border-[#D4EAD9] p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-[#0F7B33]/40 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 line-clamp-1">
                        {resolved.bundle.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                        {resolved.bundle.subtitle}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 tabular-nums ${
                        resolved.bundle.discountPercent > 0
                          ? 'bg-[#FFE8E6] text-[#D9382E]'
                          : 'bg-[#E9F5EC] text-[#0F7B33]'
                      }`}
                    >
                      {resolved.bundle.discountPercent > 0
                        ? `${toPersianDigits(resolved.bundle.discountPercent)}٪ تخفیف`
                        : resolved.bundle.badge || 'پیشنهاد هوشمند'}
                    </span>
                  </div>
                  {resolved.replacedCount && resolved.replacedCount > 0 ? (
                    <p className="text-[10px] font-semibold text-[#0F7B33]">
                      شامل جایگزین موجود از همان دسته‌بندی
                    </p>
                  ) : null}

                  <div className="flex items-center gap-1.5">
                    {resolved.matchedItems.slice(0, 4).map(({ product, quantity }) => (
                      <div
                        key={product.id}
                        title={`${product.name} (×${quantity})`}
                        className="relative w-12 h-12 rounded-xl bg-[#FAFDFB] border border-slate-100 p-0.5 flex items-center justify-center overflow-hidden"
                      >
                        <ProductVisual
                          image={product.thumbnail || product.image}
                          visualKey={product.visualKey}
                          name={product.name}
                        />
                        {quantity > 1 && (
                          <span className="absolute bottom-0 left-0 px-1 rounded-tr-md bg-[#0F7B33] text-white text-[9px] font-bold tabular-nums">
                            ×{toPersianDigits(quantity)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="min-w-0">
                    {resolved.discountAmount > 0 && (
                      <p className="text-[10px] text-slate-400 line-through tabular-nums">
                        {formatToman(resolved.originalTotal)}
                      </p>
                    )}
                    <p className="text-sm font-black text-[#0F7B33] tabular-nums">
                      {formatToman(resolved.finalPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid={`add-bundle-${resolved.bundle.id}`}
                    onClick={() => onAddBundle(resolved)}
                    className="h-9 px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#0A5F26] active:scale-[0.98] transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن پکیج</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Smart Consumption-Cycle Reorder Reminders */}
      {consumptionReminders.length > 0 && (
        <section
          aria-label="یادآور هوشمند مصرف روزانه"
          data-testid="home-consumption-reminders"
          className="space-y-3"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0F7B33]" />
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              احتمالاً دوباره نیاز دارید
            </h2>
          </div>

          <div className="flex items-stretch gap-2.5 overflow-x-auto lg:grid lg:grid-cols-4 lg:gap-3.5 lg:overflow-visible no-scrollbar pb-1">
            {consumptionReminders.map((reminder) => (
              <div
                key={reminder.product.id}
                className="w-[186px] lg:w-auto shrink-0 rounded-2xl bg-white border border-slate-200/80 p-3 flex flex-col justify-between gap-2.5 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => onOpenProduct(reminder.product)}
                  className="text-right space-y-1.5"
                >
                  <div className="w-full h-24 rounded-xl bg-[#FAFDFB] overflow-hidden flex items-center justify-center">
                    <ProductVisual
                      image={reminder.product.thumbnail || reminder.product.image}
                      visualKey={reminder.product.visualKey}
                      name={reminder.product.name}
                    />
                  </div>
                  <p className="text-xs font-extrabold text-slate-900 leading-[18px] line-clamp-2 min-h-[36px]">
                    {reminder.product.name}
                  </p>
                  <p className="text-[10px] font-semibold text-amber-700 leading-4 line-clamp-2">
                    {reminder.reasonText}
                  </p>
                </button>
                <div className="flex items-center justify-between gap-1.5 pt-1">
                  <span className="text-xs font-black text-[#0F7B33] tabular-nums">
                    {formatToman(reminder.product.price)}
                  </span>
                  <button
                    type="button"
                    aria-label={`افزودن سریع ${reminder.product.name}`}
                    onClick={() => onUpdateCartQty(reminder.product, 1)}
                    className="w-8 h-8 rounded-lg bg-[#EBF7EE] text-[#0F7B33] flex items-center justify-center hover:bg-[#0F7B33] hover:text-white transition shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Popular Horizontal Category Shelves / Filtered Products Section */}
      {(() => {
        const renderProductCard = (product: AppProduct, isHorizontalCard: boolean) => {
          const qty = cartQuantities[product.id] || 0;
          const isFav = favoriteIds.has(product.id);
          return (
            <article
              key={product.id}
              className={`bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col justify-between shadow-2xs hover:shadow-md transition-shadow ${
                isHorizontalCard ? 'w-[164px] sm:w-[184px] lg:w-[214px] shrink-0 snap-start' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  {product.inStock && product.discountPercent ? (
                    <span className="px-2 py-0.5 rounded-lg bg-[#FFE8E6] text-[#D9382E] text-[11px] font-bold tabular-nums">
                      {toPersianDigits(product.discountPercent)}٪
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-label={`افزودن ${product.name} به علاقه‌مندی‌ها`}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 transition"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        isFav ? 'fill-rose-500 text-rose-500' : ''
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="w-full aspect-square rounded-xl bg-white overflow-hidden flex items-center justify-center mb-2 focus-visible:outline-2 focus-visible:outline-[#0F7B33]"
                >
                  <ProductVisual
                    image={product.thumbnail || product.image}
                    visualKey={product.visualKey}
                    name={product.name}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="w-full text-right"
                >
                  <h3 className="text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2 min-h-[38px]">
                    {product.name}
                  </h3>
                  {product.subtitle && (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {product.subtitle}
                    </p>
                  )}
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                <div className="flex items-end justify-between gap-1">
                  <div>
                    {product.inStock ? (
                      <>
                        <p className="text-sm font-extrabold text-[#0F7B33] tabular-nums">
                          {formatToman(product.price)}
                        </p>
                        {product.originalPrice && (
                          <p className="text-[11px] text-slate-400 line-through tabular-nums">
                            {formatToman(product.originalPrice)}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm font-extrabold text-rose-600">
                        ناموجود
                      </p>
                    )}
                  </div>

                  <div className="text-left">
                    {product.inStock && (() => {
                      const lowStockLabel = getLowStockBadgeLabel(product);
                      return lowStockLabel ? (
                        <span
                          data-testid="low-stock-badge"
                          className="block text-[10px] font-bold text-amber-700"
                        >
                          {lowStockLabel}
                        </span>
                      ) : (
                        <span className="block text-[11px] font-semibold text-[#0F7B33]">
                          موجود
                        </span>
                      );
                    })()}
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                      {toPersianDigits(product.rating)}
                      <Star
                        className={`w-3 h-3 ${
                          product.rating > 0
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </span>
                  </div>
                </div>

                {qty === 0 ? (
                  <button
                    type="button"
                    disabled={!product.inStock}
                    onClick={() => onUpdateCartQty(product, 1)}
                    className="w-full h-8 rounded-xl bg-[#0F7B33] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition"
                  >
                    <ShoppingBasket className="w-3.5 h-3.5" />
                    <span>{product.inStock ? 'افزودن به زبیلو' : 'ناموجود'}</span>
                  </button>
                ) : (
                  <div className="w-full h-8 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] px-1 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!product.inStock}
                      onClick={() => onUpdateCartQty(product, 1)}
                      aria-label={`افزایش تعداد ${product.name}`}
                      className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center shadow-2xs hover:bg-[#0F7B33] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                      {toPersianDigits(qty)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateCartQty(product, -1)}
                      aria-label={`کاهش تعداد ${product.name}`}
                      className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center shadow-2xs hover:bg-rose-50 hover:text-rose-600 transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        };

        if (visibleProducts.length === 0) {
          return (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {activeCategory === 'all'
                    ? 'محصولات پیشنهادی'
                    : `محصولات ${categories.find((c) => c.id === activeCategory)?.name ?? ''}`}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onOpenSearch('', activeCategory === 'all' ? undefined : activeCategory)
                  }
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0F7B33] hover:text-[#0A5F26]"
                >
                  <span>مشاهده همه</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-3">
                <p className="text-sm font-bold text-slate-800">
                  {isSyncing
                    ? 'در حال دریافت محصولات فروشگاه زبیلو...'
                    : catalogSource === 'wordpress'
                      ? 'محصولی در این دسته‌بندی یافت نشد.'
                      : 'امکان دریافت محصولات وجود نداشت. لطفاً اینترنت خود را بررسی کنید.'}
                </p>
                {!isSyncing && catalogSource !== 'wordpress' && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onSyncCatalog}
                      className="px-4 py-2 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26]"
                    >
                      تلاش مجدد برای دریافت محصولات
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (activeCategory === 'all' && categoryShelves.length > 0) {
          const displayedShelves = categoryShelves.slice(0, visibleShelfCount);
          return (
            <div className="space-y-6">
              {discountedProducts.length > 0 && (
                <section
                  data-testid="home-discounted-shelf"
                  aria-label="پرتخفیف‌ترین‌ها"
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                        پرتخفیف‌ترین‌ها
                      </h2>
                      <span className="text-[11px] font-semibold text-rose-600 shrink-0 tabular-nums">
                        {toPersianDigits(discountedProducts.length)} کالا
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="hidden lg:flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="محصولات قبلی"
                          onClick={() => scrollShelf('discounted', 'prev')}
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-[#0F7B33] hover:text-[#0F7B33] flex items-center justify-center transition"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="محصولات بعدی"
                          onClick={() => scrollShelf('discounted', 'next')}
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-[#0F7B33] hover:text-[#0F7B33] flex items-center justify-center transition"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSearch('', undefined, { onlyDiscounted: true })}
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0F7B33] hover:text-[#0A5F26] shrink-0"
                      >
                        <span>مشاهده همه</span>
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={(el) => {
                      shelfRefs.current['discounted'] = el;
                    }}
                    className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory"
                  >
                    {discountedProducts.map((product) => renderProductCard(product, true))}

                    <button
                      type="button"
                      onClick={() => onOpenSearch('', undefined, { onlyDiscounted: true })}
                      className="w-[132px] lg:w-[164px] shrink-0 snap-start rounded-2xl border border-dashed border-rose-200 bg-rose-50/70 hover:bg-rose-50 transition flex flex-col items-center justify-center gap-2 p-4 text-rose-600"
                    >
                      <span className="w-10 h-10 rounded-full bg-white border border-rose-200 flex items-center justify-center">
                        <ArrowLeft className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-extrabold text-center leading-5">
                        همه تخفیف‌ها
                      </span>
                    </button>
                  </div>
                </section>
              )}

              {displayedShelves.map((shelf) => (
                <section
                  key={shelf.category.id}
                  data-testid={`home-category-shelf-${shelf.category.id}`}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                        {shelf.category.name}
                      </h2>
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0 tabular-nums">
                        {toPersianDigits(shelf.totalCount)} کالا
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="hidden lg:flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`قبلی ${shelf.category.name}`}
                          onClick={() => scrollShelf(shelf.category.id, 'prev')}
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-[#0F7B33] hover:text-[#0F7B33] flex items-center justify-center transition"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`بعدی ${shelf.category.name}`}
                          onClick={() => scrollShelf(shelf.category.id, 'next')}
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-[#0F7B33] hover:text-[#0F7B33] flex items-center justify-center transition"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSearch('', shelf.category.id)}
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0F7B33] hover:text-[#0A5F26] shrink-0"
                      >
                        <span>مشاهده همه</span>
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={(el) => {
                      shelfRefs.current[shelf.category.id] = el;
                    }}
                    className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory"
                  >
                    {shelf.products.map((product) => renderProductCard(product, true))}

                    <button
                      type="button"
                      onClick={() => onOpenSearch('', shelf.category.id)}
                      className="w-[132px] lg:w-[164px] shrink-0 snap-start rounded-2xl border border-dashed border-[#A8D6B4] bg-[#F4FBF6] hover:bg-[#E8F6EC] transition flex flex-col items-center justify-center gap-2 p-4 text-[#0F7B33]"
                    >
                      <span className="w-10 h-10 rounded-full bg-white shadow-2xs flex items-center justify-center">
                        <ArrowLeft className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-extrabold text-center leading-5">
                        مشاهده همه
                        <br />
                        {shelf.category.name}
                      </span>
                    </button>
                  </div>
                </section>
              ))}

              <div ref={loadMoreSentinelRef} data-testid="home-lazy-sentinel" className="h-1" />

              {hasMoreShelves && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleShelfCount((prev) =>
                        Math.min(prev + 2, categoryShelves.length)
                      )
                    }
                    className="h-10 px-5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-bold text-[#0F7B33] hover:bg-[#EFF7F1] hover:border-[#CBE5D2] transition"
                  >
                    نمایش دسته‌بندی‌های بیشتر
                  </button>
                </div>
              )}
            </div>
          );
        }

        const displayedGridProducts = visibleProducts.slice(0, visibleGridCount);
        return (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {activeCategory === 'all'
                  ? 'محصولات پیشنهادی'
                  : `محصولات ${categories.find((c) => c.id === activeCategory)?.name ?? ''}`}
              </h2>
              <button
                type="button"
                onClick={() =>
                  onOpenSearch('', activeCategory === 'all' ? undefined : activeCategory)
                }
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0F7B33] hover:text-[#0A5F26]"
              >
                <span>مشاهده همه</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {displayedGridProducts.map((product) => renderProductCard(product, false))}
            </div>

            <div ref={loadMoreSentinelRef} data-testid="home-lazy-sentinel" className="h-1" />

            {hasMoreGridItems && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleGridCount((prev) =>
                      Math.min(prev + 12, visibleProducts.length)
                    )
                  }
                  className="h-10 px-5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-bold text-[#0F7B33] hover:bg-[#EFF7F1] hover:border-[#CBE5D2] transition"
                >
                  نمایش محصولات بیشتر
                </button>
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
};
