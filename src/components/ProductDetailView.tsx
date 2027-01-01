import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Headphones,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBasket,
  Star,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  calculateUnitPriceLabel,
  computeProductReviewSummary,
  formatToman,
  getLowStockBadgeLabel,
  getProductDisplaySpecs,
  getRelatedInStockProducts,
  mergeProductReviews,
  toPersianDigits,
  type AppProduct,
  type ProductReview,
} from '../lib/storeLogic';
import { getProductReviews, submitProductReview } from '../lib/zabiloApi';
import { ProductReviewsSection } from './ProductReviewsSection';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface ProductDetailViewProps {
  product: AppProduct;
  allProducts?: AppProduct[];
  cartQuantities?: Record<number, number>;
  cartQty: number;
  cartSubtotal: number;
  cartUnits: number;
  isFavorite: boolean;
  onBack: () => void;
  onOpenProduct?: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onSetCartQty: (product: AppProduct, qty: number) => void;
  onToggleFavorite: (productId: number) => void;
  onOpenCart: () => void;
  onOpenCategory?: (categoryId: string, categoryName?: string) => void;
  onProductRatingUpdated?: (productId: number, rating: number, reviewCount: number) => void;
  isWatchingRestock?: boolean;
  onToggleRestockWatch?: (product: AppProduct) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  allProducts = [],
  cartQuantities = {},
  cartQty,
  cartSubtotal,
  cartUnits,
  isFavorite,
  onBack,
  onOpenProduct,
  onUpdateCartQty,
  onSetCartQty,
  onToggleFavorite,
  onOpenCart,
  onOpenCategory,
  onProductRatingUpdated,
  isWatchingRestock = false,
  onToggleRestockWatch,
}) => {
  const [pendingQty, setPendingQty] = useState(Math.max(1, cartQty || 1));
  const [descOpen, setDescOpen] = useState(true);
  const [specsOpen, setSpecsOpen] = useState(true);
  const [shareNote, setShareNote] = useState('');
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState('');
  const [reviewsReloadToken, setReviewsReloadToken] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const displaySpecs = useMemo(() => getProductDisplaySpecs(product), [product]);
  const relatedProducts = useMemo(
    () => getRelatedInStockProducts(product, allProducts, 6),
    [product, allProducts]
  );
  const reviewSummary = useMemo(
    () => computeProductReviewSummary(reviews, product.rating, product.reviewCount),
    [reviews, product.rating, product.reviewCount]
  );

  const galleryImages = useMemo(() => {
    const list = [
      ...(Array.isArray(product.images) ? product.images : []),
      ...(product.image ? [product.image] : []),
    ].filter((src): src is string => Boolean(src));
    return Array.from(new Set(list));
  }, [product.images, product.image]);

  useEffect(() => {
    setActiveSlideIdx(0);
  }, [product.id]);

  const targetReviewProductId = product.wpProductId || product.id;

  useEffect(() => {
    let active = true;
    setReviewsLoading(true);
    setReviewsError('');
    getProductReviews(targetReviewProductId)
      .then((res) => {
        if (!active) return;
        setReviews(res.reviews);
        if (!res.ok && res.reviews.length === 0 && res.message) {
          setReviewsError(res.message);
        }
      })
      .catch(() => {
        if (!active) return;
        setReviewsError('خطا در دریافت نظرات محصول.');
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetReviewProductId, reviewsReloadToken]);

  const handleSubmitReview = async (payload: { rating: number; comment: string }) => {
    const res = await submitProductReview({
      productId: targetReviewProductId,
      rating: payload.rating,
      comment: payload.comment,
    });
    if (res.ok && res.review) {
      const nextList = mergeProductReviews(reviews, [res.review]);
      setReviews(nextList);
      const nextSummary =
        res.summary ||
        computeProductReviewSummary(nextList, product.rating, product.reviewCount);
      onProductRatingUpdated?.(
        product.id,
        nextSummary.averageRating,
        nextSummary.reviewCount
      );
    }
    return res;
  };

  const scrollToReviews = () => {
    const el = document.getElementById('product-reviews-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    const handleCloseOverlay = (ev: Event) => {
      if (shareSheetOpen) {
        ev.preventDefault();
        setShareSheetOpen(false);
      }
    };
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    return () => window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
  }, [shareSheetOpen]);

  const safeSlideIdx =
    galleryImages.length > 0 ? activeSlideIdx % galleryImages.length : 0;
  const activeImage = galleryImages[safeSlideIdx] || product.image;

  const goPrevSlide = () => {
    if (galleryImages.length <= 1) return;
    setActiveSlideIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length);
  };

  const goNextSlide = () => {
    if (galleryImages.length <= 1) return;
    setActiveSlideIdx((i) => (i + 1) % galleryImages.length);
  };

  const shareUrl = product.wpProductId
    ? `https://zebilo.ir/?p=${product.wpProductId}`
    : 'https://zebilo.ir';
  const priceDisplayText = product.inStock ? formatToman(product.price) : 'ناموجود';
  const shareSummary = `${product.name} — ${priceDisplayText} در فروشگاه زبیلو\n${shareUrl}`;

  const copyShareDetails = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareSummary);
        copied = true;
      }
    } catch {
      // Fallback below
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareSummary;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedFlag(true);
      setShareNote('مشخصات محصول کپی شد');
      window.setTimeout(() => {
        setCopiedFlag(false);
        setShareNote('');
      }, 2200);
    }
  };

  const handleShare = async () => {
    const nativeBridge = (
      window as unknown as {
        ZabiloNativeSms?: {
          shareText?: (title: string, text: string, url: string) => boolean;
        };
      }
    ).ZabiloNativeSms;

    if (nativeBridge?.shareText) {
      try {
        const ok = nativeBridge.shareText(
          product.name,
          `${product.name} — ${priceDisplayText} در زبیلو`,
          shareUrl
        );
        if (ok) return;
      } catch {
        // Fall through to Web Share / Share sheet
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: product.name,
          text: `${product.name} — ${priceDisplayText} در زبیلو`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fall through to in-app Share sheet
      }
    }

    setCopiedFlag(false);
    setShareSheetOpen(true);
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-[#0F7B33]"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
          جزئیات محصول
        </h1>

        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Gallery Card */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white rounded-3xl border border-slate-200/80 p-5 relative">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-label="علاقه‌مندی"
                className="w-10 h-10 rounded-full bg-[#F6FAF7] border border-slate-200/70 flex items-center justify-center text-slate-600 hover:text-rose-500"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isFavorite ? 'fill-rose-500 text-rose-500' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label="اشتراک‌گذاری محصول"
                className="w-10 h-10 rounded-full bg-[#F6FAF7] border border-slate-200/70 flex items-center justify-center text-slate-600 hover:text-[#0F7B33]"
              >
                <Share2 className="w-5 h-5" />
              </button>
            </div>
            {shareNote && (
              <span className="text-xs font-semibold text-[#0F7B33]">{shareNote}</span>
            )}
          </div>

          <div
            data-no-swipe-back="true"
            className="relative w-full max-w-[300px] mx-auto"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || galleryImages.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = endX - touchStartX.current;
              if (Math.abs(diff) > 36) {
                if (diff > 0) goNextSlide();
                else goPrevSlide();
              }
              touchStartX.current = null;
            }}
          >
            <div className="w-full max-w-[280px] mx-auto aspect-square rounded-full bg-white border-[6px] border-[#E7F5EB] ring-1 ring-[#D7ECE0] flex items-center justify-center p-6 overflow-hidden">
              <ProductVisual
                image={activeImage}
                visualKey={product.visualKey}
                name={product.name}
                className="w-full h-full transition-opacity duration-200"
              />
            </div>

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrevSlide}
                  aria-label="تصویر قبلی محصول"
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-slate-200 shadow-xs text-[#0F7B33] flex items-center justify-center hover:bg-[#EFF7F1] transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextSlide}
                  aria-label="تصویر بعدی محصول"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-slate-200 shadow-xs text-[#0F7B33] flex items-center justify-center hover:bg-[#EFF7F1] transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="space-y-2.5 mt-4">
              <div className="flex items-center justify-center gap-1.5">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    aria-label={`نمایش تصویر ${toPersianDigits(idx + 1)}`}
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === safeSlideIdx
                        ? 'w-5 bg-[#0F7B33]'
                        : 'w-2 bg-slate-200 hover:bg-slate-300'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-center gap-2 overflow-x-auto no-scrollbar pt-1">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`thumb-${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    aria-label={`تصویر بندانگشتی ${toPersianDigits(idx + 1)}`}
                    className={`w-12 h-12 rounded-xl border p-1 bg-white shrink-0 overflow-hidden transition ${
                      idx === safeSlideIdx
                        ? 'border-[#0F7B33] ring-2 ring-[#0F7B33]/20'
                        : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} - ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Purchase & Info Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                {product.categoryName?.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCategory?.(product.categoryId, product.categoryName)
                    }
                    aria-label={`دسته‌بندی ${product.categoryName}`}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0F7B33] hover:text-[#0A5F26] mb-1.5 transition group"
                  >
                    <span>{product.categoryName}</span>
                    <ChevronLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                  </button>
                )}
                <h2 className="text-xl font-extrabold text-slate-900">
                  {product.name}
                </h2>
                {product.subtitle && (
                  <p className="text-sm text-slate-500 mt-0.5">{product.subtitle}</p>
                )}
              </div>
              {product.inStock && product.discountPercent && (
                <span className="px-3 py-1 rounded-xl bg-[#FFE8E6] text-[#D9382E] text-xs font-bold tabular-nums shrink-0">
                  {toPersianDigits(product.discountPercent)}٪ تخفیف
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {product.inStock ? (
                  <>
                    <p className="text-xl font-black text-[#0F7B33] tabular-nums">
                      {formatToman(product.price)}
                    </p>
                    {product.originalPrice && (
                      <p className="text-xs text-slate-400 line-through tabular-nums">
                        {formatToman(product.originalPrice)}
                      </p>
                    )}
                    {(() => {
                      const unitPriceLabel = calculateUnitPriceLabel(product);
                      return unitPriceLabel ? (
                        <p
                          data-testid="product-unit-price"
                          className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums"
                        >
                          {unitPriceLabel}
                        </p>
                      ) : null;
                    })()}
                  </>
                ) : (
                  <p className="text-xl font-black text-rose-600">ناموجود</p>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                <button
                  type="button"
                  onClick={scrollToReviews}
                  className="inline-flex items-center gap-1.5 hover:text-[#0F7B33] transition"
                >
                  <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                    <Star
                      className={`w-4 h-4 ${
                        reviewSummary.averageRating > 0
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                    {toPersianDigits(reviewSummary.averageRating)}
                  </span>
                  <span>({toPersianDigits(reviewSummary.reviewCount)} نظر)</span>
                </button>
                <span className="text-slate-300">|</span>
                <span>{toPersianDigits(product.salesCount)} فروش</span>
              </div>
            </div>

            {/* Stepper + Add to Cart */}
            <div className="flex items-center gap-3 pt-2">
              <div className="h-12 px-2 rounded-2xl bg-[#F4F9F5] border border-[#D4EAD9] flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  disabled={!product.inStock}
                  onClick={() => {
                    if (!product.inStock) return;
                    const next = pendingQty + 1;
                    setPendingQty(next);
                    if (cartQty > 0) onUpdateCartQty(product, 1);
                  }}
                  aria-label="افزایش تعداد"
                  className="w-9 h-9 rounded-xl bg-white text-[#0F7B33] flex items-center justify-center shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <span className="text-base font-extrabold text-slate-900 min-w-[20px] text-center tabular-nums">
                  {toPersianDigits(cartQty > 0 ? cartQty : pendingQty)}
                </span>
                <button
                  type="button"
                  disabled={!product.inStock && cartQty === 0}
                  onClick={() => {
                    if (cartQty > 0) {
                      onUpdateCartQty(product, -1);
                    } else if (product.inStock) {
                      setPendingQty((q) => Math.max(1, q - 1));
                    }
                  }}
                  aria-label="کاهش تعداد"
                  className="w-9 h-9 rounded-xl bg-white text-[#0F7B33] flex items-center justify-center shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!product.inStock}
                onClick={() => {
                  if (!product.inStock) return;
                  onSetCartQty(product, cartQty > 0 ? cartQty : pendingQty);
                }}
                className={`flex-1 h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition ${
                  product.inStock
                    ? 'bg-[#0F7B33] text-white hover:bg-[#0A5F26]'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <ShoppingBasket className="w-5 h-5" />
                <span>
                  {!product.inStock
                    ? 'ناموجود در انبار'
                    : cartQty > 0
                      ? 'موجود در زنبیل شما'
                      : 'افزودن به زبیلو'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {!product.inStock && onToggleRestockWatch ? (
                <button
                  type="button"
                  data-testid="restock-watch-toggle"
                  onClick={() => onToggleRestockWatch(product)}
                  aria-pressed={isWatchingRestock}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    isWatchingRestock
                      ? 'bg-[#EFF7F1] border-[#CBE5D2] text-[#0F7B33]'
                      : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  {isWatchingRestock ? (
                    <>
                      <BellRing className="w-4 h-4 shrink-0" />
                      <span>در لیست اطلاع‌رسانی موجودی</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4 shrink-0" />
                      <span>موجود شد خبرم کن</span>
                    </>
                  )}
                </button>
              ) : (
                <span />
              )}

              {(() => {
                const lowStockLabel = getLowStockBadgeLabel(product);
                return (
                  <div
                    data-testid={lowStockLabel ? 'low-stock-badge' : undefined}
                    className={`flex items-center gap-1.5 text-xs font-bold ${
                      !product.inStock
                        ? 'text-rose-600'
                        : lowStockLabel
                          ? 'text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl'
                          : 'text-[#0F7B33]'
                    }`}
                  >
                    {product.inStock ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>
                      {!product.inStock
                        ? 'ناموجود'
                        : lowStockLabel || 'موجود در انبار'}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Trust Badges */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 grid grid-cols-4 gap-2 text-center">
            {[
              { icon: Truck, title: 'ارسال سریع', sub: 'در کمتر از ۲ ساعت' },
              { icon: BadgeCheck, title: 'ضمانت کیفیت', sub: 'تازگی و اصالت' },
              { icon: ShieldCheck, title: 'پرداخت امن', sub: 'درگاه معتبر' },
              { icon: Headphones, title: 'پشتیبانی ۲۴/۷', sub: 'همیشه کنار شما' },
            ].map((badge) => (
              <div key={badge.title} className="space-y-1">
                <badge.icon className="w-5 h-5 text-[#0F7B33] mx-auto" />
                <p className="text-[11px] font-bold text-slate-900">{badge.title}</p>
                <p className="text-[10px] text-slate-500 hidden sm:block">
                  {badge.sub}
                </p>
              </div>
            ))}
          </div>

          {/* Description Accordion */}
          {product.description && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <button
                type="button"
                onClick={() => setDescOpen((v) => !v)}
                className="w-full flex items-center justify-between text-sm font-extrabold text-slate-900"
              >
                <span>توضیحات محصول</span>
                {descOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#0F7B33]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#0F7B33]" />
                )}
              </button>
              {descOpen && (
                <p className="text-xs sm:text-sm text-slate-600 leading-6 mt-2.5">
                  {product.description}
                </p>
              )}
            </div>
          )}

          {/* Specifications Accordion (Dynamic WooCommerce Attributes) */}
          {displaySpecs.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <button
                type="button"
                onClick={() => setSpecsOpen((v) => !v)}
                className="w-full flex items-center justify-between text-sm font-extrabold text-slate-900"
              >
                <span>مشخصات محصول</span>
                {specsOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#0F7B33]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#0F7B33]" />
                )}
              </button>
              {specsOpen && (
                <div
                  className={`grid grid-cols-1 ${
                    displaySpecs.length > 1 ? 'sm:grid-cols-2' : ''
                  } gap-3 mt-3 text-xs`}
                >
                  {displaySpecs.map((spec, idx) => (
                    <div
                      key={`${spec.name}-${idx}`}
                      className="flex items-center justify-between gap-3 bg-[#F7FBF8] rounded-xl px-3 py-2"
                    >
                      <span className="text-slate-500 shrink-0">{spec.name}</span>
                      <span className="font-bold text-slate-800 text-left">
                        {spec.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Related / In-Stock Alternatives Strip */}
      {relatedProducts.length > 0 && (
        <section
          aria-label={!product.inStock ? 'جایگزین‌های موجود پیشنهادی' : 'محصولات مشابه در این دسته‌بندی'}
          data-testid="product-related-alternatives"
          className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {!product.inStock
                  ? 'جایگزین‌های موجود پیشنهادی'
                  : 'محصولات مشابه در این دسته‌بندی'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {!product.inStock
                  ? 'محصولات موجود و آماده ارسال که می‌توانید سریع جایگزین کنید'
                  : 'افزودن سریع کالاهای مرتبط با یک لمس'}
              </p>
            </div>
            {product.categoryName?.trim() && onOpenCategory && (
              <button
                type="button"
                onClick={() => onOpenCategory(product.categoryId, product.categoryName)}
                className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0F7B33] hover:underline shrink-0"
              >
                <span>مشاهده دسته</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
            {relatedProducts.map((rel) => {
              const relQty = cartQuantities[rel.id] || 0;
              return (
                <div
                  key={rel.id}
                  className="w-40 shrink-0 rounded-2xl bg-[#FAFDFB] border border-slate-200/80 p-2.5 flex flex-col justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct?.(rel)}
                    className="text-right space-y-1.5"
                  >
                    <div className="w-full h-24 rounded-xl bg-white border border-slate-100 overflow-hidden flex items-center justify-center p-1.5">
                      <ProductVisual
                        image={rel.image}
                        visualKey={rel.visualKey}
                        name={rel.name}
                      />
                    </div>
                    <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-4 min-h-[32px]">
                      {rel.name}
                    </p>
                    <p className="text-xs font-extrabold text-[#0F7B33] tabular-nums">
                      {formatToman(rel.price)}
                    </p>
                  </button>

                  {relQty === 0 ? (
                    <button
                      type="button"
                      disabled={!rel.inStock}
                      onClick={() => onUpdateCartQty(rel, 1)}
                      className="w-full h-8 rounded-xl bg-[#0F7B33] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>افزودن</span>
                    </button>
                  ) : (
                    <div className="w-full h-8 px-1 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(rel, 1)}
                        aria-label={`افزایش ${rel.name}`}
                        className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                        {toPersianDigits(relQty)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(rel, -1)}
                        aria-label={`کاهش ${rel.name}`}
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
        </section>
      )}

      {/* Product Reviews & Rating Section */}
      <ProductReviewsSection
        productId={targetReviewProductId}
        productName={product.name}
        reviews={reviews}
        summary={reviewSummary}
        isLoading={reviewsLoading}
        loadError={reviewsError}
        onRetryLoad={() => setReviewsReloadToken((t) => t + 1)}
        onSubmitReview={handleSubmitReview}
      />

      {/* Sticky Bottom Summary */}
      <div className="fixed bottom-16 md:bottom-4 left-0 right-0 z-30 px-4 lg:px-8 pointer-events-none">
        <div className="max-w-7xl mx-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3 lg:px-5 shadow-lg flex items-center justify-between gap-3 pointer-events-auto">
          <div>
            <p className="text-[11px] text-slate-500">
              جمع سبد خرید ({toPersianDigits(cartUnits)} قلم کالا)
            </p>
            <p className="text-base font-black text-[#0F7B33] tabular-nums">
              {formatToman(cartSubtotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCart}
            className="px-5 h-11 rounded-xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26]"
          >
            <span>مشاهده سبد خرید</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Share Product Sheet */}
      {shareSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اشتراک‌گذاری محصول"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                اشتراک‌گذاری محصول
              </h2>
              <button
                type="button"
                aria-label="بستن پنجره اشتراک‌گذاری"
                onClick={() => setShareSheetOpen(false)}
                className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#F6FAF7] border border-[#E3EDE6] p-3.5 space-y-1">
              <p className="text-sm font-extrabold text-slate-900">{product.name}</p>
              <p
                className={`text-xs font-bold tabular-nums ${
                  product.inStock ? 'text-[#0F7B33]' : 'text-rose-600'
                }`}
              >
                {priceDisplayText}
              </p>
              <p dir="ltr" className="text-[11px] text-slate-500 truncate text-right">
                {shareUrl}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void copyShareDetails()}
              className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#0A5F26] transition"
            >
              {copiedFlag ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>
                {copiedFlag ? 'مشخصات محصول کپی شد' : 'کپی لینک و مشخصات محصول'}
              </span>
            </button>

            <div className="grid grid-cols-3 gap-2 text-center">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareSummary)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl bg-[#EBF7EE] text-[#0F7B33] py-3 px-2 flex flex-col items-center gap-1.5 text-xs font-bold hover:bg-[#DCEFE2] transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>واتساپ</span>
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(`${product.name} — ${priceDisplayText}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl bg-sky-50 text-sky-700 py-3 px-2 flex flex-col items-center gap-1.5 text-xs font-bold hover:bg-sky-100 transition"
              >
                <Send className="w-5 h-5" />
                <span>تلگرام</span>
              </a>
              <a
                href={`sms:?body=${encodeURIComponent(shareSummary)}`}
                className="rounded-2xl bg-slate-100 text-slate-700 py-3 px-2 flex flex-col items-center gap-1.5 text-xs font-bold hover:bg-slate-200 transition"
              >
                <Share2 className="w-5 h-5" />
                <span>پیامک</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
