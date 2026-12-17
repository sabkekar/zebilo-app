import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Heart,
  Mic,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBasket,
  Star,
  X,
} from 'lucide-react';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import {
  formatToman,
  productMatchesCategory,
  resolveBannerAction,
  toPersianDigits,
  type AppCategory,
  type AppProduct,
  type AppPromoBanner,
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
  onOpenSearch: (initialQuery?: string, categoryId?: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectCategoryFilter?: (categoryId: string) => void;
  onOpenProduct: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onToggleFavorite: (productId: number) => void;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount?: number;
  onOpenBanner?: (banner: AppPromoBanner) => void;
}

const FALLBACK_BANNER: AppPromoBanner = {
  id: 'default',
  title: 'فروشگاه اینترنتی زبیلو',
  highlight: 'خرید آنلاین سریع',
  subtitle: 'محصولات منتخب فروشگاه با ارسال مستقیم',
  ctaText: 'مشاهده محصولات',
  imageUrl: '/src/assets/images/hero_veggie_basket_1796286039427.jpg',
  targetCategoryId: '',
};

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
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingBanner, setIsDraggingBanner] = useState(false);
  const [failedBannerImgs, setFailedBannerImgs] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const dragOffsetXRef = useRef(0);
  const isHorizontalDragRef = useRef<boolean | null>(null);
  const didSwipeRef = useRef(false);

  const { isListening, voiceError, startListening, stopListening, clearVoiceError } =
    useVoiceSearch((spokenText) => {
      setSearchInput(spokenText);
      onOpenSearch(spokenText);
    });

  const firstName = userName.split(' ')[0] || 'کاربر';

  const activeCategoryObj =
    activeCategory === 'all'
      ? undefined
      : categories.find((c) => c.id === activeCategory);

  const visibleProducts =
    activeCategory === 'all'
      ? products
      : products.filter((p) =>
          productMatchesCategory(p, activeCategoryObj || activeCategory)
        );

  const totalCartUnits = Object.values(cartQuantities).reduce((a, b) => a + b, 0);
  const activeBanners = banners.length > 0 ? banners : [FALLBACK_BANNER];
  const safeSlideIdx = ((slideIdx % activeBanners.length) + activeBanners.length) % activeBanners.length;
  const currentSlide = activeBanners[safeSlideIdx];

  useEffect(() => {
    if (activeBanners.length <= 1 || isDraggingBanner) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeBanners.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeBanners.length, isDraggingBanner]);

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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenSearch(searchInput.trim());
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Sticky Top Bar + Search Box with Status Bar Safe Area */}
      <div className="sticky top-0 md:top-16 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-[calc(var(--zabilo-safe-top)+8px)] pb-2.5 bg-[#F6FAF7]/95 backdrop-blur-md border-b border-[#E3EDE6]/80 space-y-2.5">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatarGraphic size="sm" avatar={userAvatar} />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                سلام {firstName}
              </h1>
              <p className="text-xs text-slate-500">امروز چی لازم داری؟</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

            <div className="md:hidden">
              <ZabiloBasketBadgeIcon
                count={totalCartUnits}
                onClick={onOpenCart}
                ariaLabel="مشاهده زنبیل خرید"
              />
            </div>
          </div>
        </header>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="relative">
          <label htmlFor="home-search-input" className="sr-only">
            جستجوی محصول
          </label>
          <input
            id="home-search-input"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="دنبال چه محصولی هستید؟"
            className="w-full h-11 rounded-2xl bg-white border border-slate-200/90 shadow-xs pr-12 pl-12 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
          />
          <button
            type="submit"
            aria-label="جستجو"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#0F7B33] hover:bg-[#EFF7F1]"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => (isListening ? stopListening() : startListening())}
            aria-label={isListening ? 'توقف جستجوی صوتی' : 'جستجوی صوتی'}
            aria-pressed={isListening}
            className={`absolute left-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center transition ${
              isListening
                ? 'bg-[#0F7B33] text-white animate-pulse'
                : 'text-[#0F7B33] hover:bg-[#EFF7F1]'
            }`}
          >
            <Mic className="w-5 h-5" />
          </button>
        </form>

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

      {/* Horizontal Category Strip */}
      <section aria-label="دسته‌بندی‌های سریع">
        <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[82px]"
          >
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center border transition ${
                activeCategory === 'all'
                  ? 'bg-[#E9F5EC] border-[#0F7B33]'
                  : 'bg-white border-slate-200/80 hover:border-[#0F7B33]/40'
              }`}
            >
              <ShoppingBasket className="w-7 h-7 text-[#0F7B33]" />
            </div>
            <span
              className={`w-full px-1 py-0.5 rounded-lg text-[11px] font-semibold text-center leading-4 line-clamp-2 ${
                activeCategory === 'all'
                  ? 'bg-[#0F7B33] text-white'
                  : 'text-slate-700'
              }`}
            >
              همه
            </span>
          </button>

          {categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  const nextCat = isActive ? 'all' : cat.id;
                  setActiveCategory(nextCat);
                  if (nextCat !== 'all') {
                    onSelectCategoryFilter?.(nextCat);
                  }
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[82px]"
              >
                <div
                  className={`w-16 h-16 rounded-2xl flex items-center justify-center border overflow-hidden transition ${
                    isActive
                      ? 'bg-[#E9F5EC] border-[#0F7B33] ring-2 ring-[#0F7B33]/25'
                      : 'bg-white border-slate-200/80 hover:border-[#0F7B33]/40'
                  }`}
                >
                  <CategoryVisual
                    visualKey={cat.visualKey}
                    image={cat.image}
                    name={cat.name}
                    size="sm"
                  />
                </div>
                <span
                  className={`w-full px-1 py-0.5 rounded-lg text-[11px] font-semibold text-center leading-4 line-clamp-2 break-words ${
                    isActive ? 'bg-[#0F7B33] text-white' : 'text-slate-700'
                  }`}
                >
                  {cat.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full-Bleed Promotional Hero Banner Carousel (Touch-Swipeable) */}
      <section
        aria-label={currentSlide.title}
        data-no-swipe-back="true"
        onTouchStart={handleBannerTouchStart}
        onTouchMove={handleBannerTouchMove}
        onTouchEnd={handleBannerTouchEnd}
        onTouchCancel={handleBannerTouchEnd}
        className="relative rounded-3xl overflow-hidden min-h-[188px] sm:min-h-[216px] border border-[#D9EDE0] shadow-xs touch-pan-y select-none"
      >
        <div
          className={`flex w-full ${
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
                className="relative w-full shrink-0 min-h-[188px] sm:min-h-[216px]"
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
                <div className="absolute inset-0 bg-gradient-to-l from-[#092914]/90 via-[#0C351A]/70 to-[#0C351A]/25" />

                <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between min-h-[188px] sm:min-h-[216px] gap-4">
                  <div className="max-w-md space-y-2">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
                      {slide.title}
                    </h2>
                    <p className="text-lg sm:text-xl font-black text-[#86EFAC]">
                      {slide.highlight}
                    </p>
                    {slide.subtitle && (
                      <p className="text-xs sm:text-sm text-white/90 leading-5">
                        {slide.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    {action.kind === 'url' ? (
                      <a
                        href={action.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (didSwipeRef.current) e.preventDefault();
                        }}
                        className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-white text-[#0F7B33] text-xs sm:text-sm font-extrabold shadow-sm hover:bg-[#ECFDF5] transition"
                      >
                        <span>{slide.ctaText || 'مشاهده'}</span>
                        <ArrowLeft className="w-4 h-4" />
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
                        className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-white text-[#0F7B33] text-xs sm:text-sm font-extrabold shadow-sm hover:bg-[#ECFDF5] transition"
                      >
                        <span>{slide.ctaText || 'مشاهده'}</span>
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {activeBanners.length > 1 && (
          <div className="absolute bottom-6 left-5 sm:left-7 z-20 flex items-center gap-1.5">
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
        )}
      </section>

      {/* Recommended / Filtered Products Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            {activeCategory === 'all'
              ? 'محصولات پیشنهادی'
              : `محصولات ${categories.find((c) => c.id === activeCategory)?.name ?? ''}`}
          </h2>
          <button
            type="button"
            onClick={() => onOpenSearch('', activeCategory === 'all' ? undefined : activeCategory)}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0F7B33] hover:text-[#0A5F26]"
          >
            <span>مشاهده همه</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        {visibleProducts.length === 0 ? (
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
        ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {visibleProducts.map((product) => {
            const qty = cartQuantities[product.id] || 0;
            const isFav = favoriteIds.has(product.id);
            return (
              <article
                key={product.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col justify-between shadow-2xs hover:shadow-md transition-shadow"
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
                      image={product.image}
                      visualKey={product.visualKey}
                      name={product.name}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="w-full text-right"
                  >
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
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
                      {product.inStock && (
                        <span className="block text-[11px] font-semibold text-[#0F7B33]">
                          موجود
                        </span>
                      )}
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
          })}
        </div>
        )}
      </section>
    </div>
  );
};
