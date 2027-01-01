import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Heart,
  Mic,
  Minus,
  Plus,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import {
  calculateUnitPriceLabel,
  extractProductBrand,
  formatToman,
  getAvailableBrands,
  getCategoryAncestorTrail,
  getCategoryTreeFilterTargets,
  getChildCategories,
  getLowStockBadgeLabel,
  matchesPriceFilter,
  PRICE_FILTER_OPTIONS,
  productMatchesCategory,
  productMatchesSearchQuery,
  sortProductsInStockFirst,
  toPersianDigits,
  type AppCategory,
  type AppProduct,
} from '../lib/storeLogic';
import { submitProductRequest } from '../lib/zabiloApi';
import { CategoryVisual, ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface SearchViewProps {
  products: AppProduct[];
  categories: AppCategory[];
  initialQuery?: string;
  initialCategoryId?: string;
  initialOnlyDiscounted?: boolean;
  userPhone?: string;
  cartQuantities: Record<number, number>;
  favoriteIds: Set<number>;
  cartUnits: number;
  isLoadingMore?: boolean;
  onEnsureProductsForFilter?: (params: { categoryId?: string; search?: string }) => void;
  onBack: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onToggleFavorite: (productId: number) => void;
  onOpenCart: () => void;
  recentSearches?: string[];
  onRecordRecentSearch?: (query: string) => void;
  onRemoveRecentSearch?: (query: string) => void;
  onClearRecentSearches?: () => void;
}

type SortMode = 'relevant' | 'cheapest' | 'expensive' | 'bestseller' | 'discount';

export const SearchView: React.FC<SearchViewProps> = ({
  products,
  categories,
  initialQuery = '',
  initialCategoryId,
  initialOnlyDiscounted = false,
  userPhone,
  cartQuantities,
  favoriteIds,
  cartUnits,
  isLoadingMore = false,
  onEnsureProductsForFilter,
  onBack,
  onOpenProduct,
  onUpdateCartQty,
  onToggleFavorite,
  onOpenCart,
  recentSearches = [],
  onRecordRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(
    initialCategoryId
  );
  const [sortMode, setSortMode] = useState<SortMode>('relevant');
  const [onlyDiscounted, setOnlyDiscounted] = useState(Boolean(initialOnlyDiscounted));
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestText, setRequestText] = useState('');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestResult, setRequestResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const { isListening, voiceError, startListening, stopListening, clearVoiceError } =
    useVoiceSearch((spokenText) => {
      setQuery(spokenText);
      onRecordRecentSearch?.(spokenText);
    });

  React.useEffect(() => {
    const handleCloseOverlay = (ev: Event) => {
      if (showRequestModal) {
        ev.preventDefault();
        setShowRequestModal(false);
      }
    };
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    return () => window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
  }, [showRequestModal]);

  React.useEffect(() => {
    if (!onEnsureProductsForFilter) return;
    if (selectedCategory) {
      onEnsureProductsForFilter({ categoryId: selectedCategory });
    }
  }, [onEnsureProductsForFilter, selectedCategory]);

  React.useEffect(() => {
    if (!onEnsureProductsForFilter) return;
    const cleanQ = query.trim();
    if (cleanQ.length < 2) return;
    const timer = window.setTimeout(() => {
      onEnsureProductsForFilter({ categoryId: selectedCategory, search: cleanQ });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [onEnsureProductsForFilter, query, selectedCategory]);

  React.useEffect(() => {
    if (!onRecordRecentSearch) return;
    const cleanQ = query.trim();
    if (cleanQ.length < 2) return;
    const timer = window.setTimeout(() => {
      onRecordRecentSearch(cleanQ);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [onRecordRecentSearch, query]);

  const suggestedQueries = useMemo(() => {
    const terms: string[] = [];
    for (const c of categories) {
      if (c.name && !terms.includes(c.name)) {
        terms.push(c.name);
      }
      if (terms.length >= 5) break;
    }
    if (terms.length < 4) {
      for (const p of products) {
        const shortName = p.name.split(/\s+/).slice(0, 2).join(' ');
        if (shortName && !terms.includes(shortName)) {
          terms.push(shortName);
        }
        if (terms.length >= 6) break;
      }
    }
    return terms;
  }, [categories, products]);

  const selectedCatObj = useMemo(
    () =>
      selectedCategory
        ? categories.find(
            (c) =>
              c.id === selectedCategory ||
              c.slug === selectedCategory ||
              (c.wpCategoryId !== undefined && String(c.wpCategoryId) === selectedCategory)
          )
        : undefined,
    [categories, selectedCategory]
  );

  const selectedAncestorTrail = useMemo(
    () =>
      selectedCategory
        ? getCategoryAncestorTrail(categories, selectedCatObj || selectedCategory)
        : [],
    [categories, selectedCatObj, selectedCategory]
  );

  const directChildCategories = useMemo(
    () =>
      selectedCategory
        ? getChildCategories(categories, selectedCatObj || selectedCategory)
        : [],
    [categories, selectedCatObj, selectedCategory]
  );

  // When viewing a leaf subcategory, keep displaying its parent's subcategories so users can switch easily
  const parentCatObj =
    selectedAncestorTrail.length >= 2
      ? selectedAncestorTrail[selectedAncestorTrail.length - 2]
      : undefined;
  const siblingCategories = useMemo(
    () => (parentCatObj ? getChildCategories(categories, parentCatObj) : []),
    [categories, parentCatObj]
  );
  const stripParentCat =
    directChildCategories.length > 0 ? selectedCatObj : parentCatObj;
  const stripSubcategories =
    directChildCategories.length > 0 ? directChildCategories : siblingCategories;

  const selectedCategoryFilterTargets = useMemo(
    () =>
      selectedCategory
        ? getCategoryTreeFilterTargets(categories, selectedCatObj || selectedCategory)
        : [],
    [categories, selectedCatObj, selectedCategory]
  );

  const isCategoryBrowseMode = Boolean(selectedCategory && !query.trim());

  const activeCategoryTitle =
    selectedCatObj?.name ||
    (selectedCategory
      ? products.find((p) => productMatchesCategory(p, selectedCategory))?.categoryName ||
        selectedCategory
      : '');

  const scopedProducts = useMemo(() => {
    const q = query.trim();
    return products.filter((p) => {
      if (selectedCategory) {
        const matches =
          selectedCategoryFilterTargets.length > 0
            ? selectedCategoryFilterTargets.some((target) =>
                productMatchesCategory(p, target)
              )
            : productMatchesCategory(p, selectedCatObj || selectedCategory);
        if (!matches) return false;
      }
      if (!q) return true;
      return productMatchesSearchQuery(p, q);
    });
  }, [products, query, selectedCategory, selectedCatObj, selectedCategoryFilterTargets]);

  const availableBrands = useMemo(
    () => getAvailableBrands(scopedProducts),
    [scopedProducts]
  );

  React.useEffect(() => {
    if (selectedBrand && !availableBrands.includes(selectedBrand)) {
      setSelectedBrand('');
    }
  }, [availableBrands, selectedBrand]);

  const hasActiveFilters = Boolean(
    onlyInStock || onlyDiscounted || selectedBrand || maxPrice > 0
  );

  const filteredProducts = useMemo(() => {
    const list = scopedProducts.filter((p) => {
      if (onlyInStock && !p.inStock) return false;
      if (onlyDiscounted && !(p.discountPercent && p.discountPercent > 0)) return false;
      if (selectedBrand && extractProductBrand(p) !== selectedBrand) return false;
      if (maxPrice > 0 && (!p.inStock || !matchesPriceFilter(p.price, maxPrice))) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (sortMode) {
      case 'cheapest':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'expensive':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'bestseller':
        sorted.sort((a, b) => b.salesCount - a.salesCount);
        break;
      case 'discount':
        sorted.sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
        break;
      default:
        break;
    }
    return sortProductsInStockFirst(sorted);
  }, [
    scopedProducts,
    onlyInStock,
    onlyDiscounted,
    selectedBrand,
    maxPrice,
    sortMode,
  ]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = requestText.trim();
    if (cleanText.length < 2) {
      setRequestResult({
        ok: false,
        text: 'لطفاً نام محصول درخواستی را با حداقل ۲ حرف وارد کنید.',
      });
      return;
    }
    setIsSubmittingRequest(true);
    setRequestResult(null);
    try {
      const data = await submitProductRequest(cleanText, userPhone);
      setRequestResult({
        ok: data.ok,
        text: data.message,
      });
      if (data.ok) {
        setRequestText('');
      }
    } catch {
      setRequestResult({
        ok: false,
        text: 'ثبت درخواست محصول ناموفق بود. لطفاً اتصال اینترنت خود را بررسی کنید.',
      });
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-[#0F7B33]"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
            {selectedCategory ? activeCategoryTitle : 'جستجو'}
          </h1>
          <p className="text-xs text-slate-500 tabular-nums">
            {selectedCategory
              ? `${toPersianDigits(filteredProducts.length)} محصول`
              : 'نتایج جستجوی شما'}
          </p>
        </div>

        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
      </header>

      {/* Search Box */}
      <div className="relative lg:max-w-2xl">
        <label htmlFor="search-page-input" className="sr-only">
          عبارت جستجو
        </label>
        <input
          id="search-page-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            selectedCategory
              ? `جستجو در ${activeCategoryTitle}...`
              : 'نام محصول یا برند را بنویسید...'
          }
          className="w-full h-12 rounded-2xl bg-white border border-slate-200 pr-11 pl-16 text-sm text-slate-900 focus:outline-none focus:border-[#0F7B33]"
        />
        <Search className="w-5 h-5 text-[#0F7B33] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="پاک کردن جستجو"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => (isListening ? stopListening() : startListening())}
            aria-label={isListening ? 'توقف جستجوی صوتی' : 'جستجوی صوتی'}
            aria-pressed={isListening}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
              isListening
                ? 'bg-[#0F7B33] text-white animate-pulse'
                : 'text-[#0F7B33] hover:bg-[#EFF7F1]'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isListening && (
        <div
          role="status"
          className="rounded-2xl bg-[#EBF7EE] border border-[#CBE5D2] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#0F7B33]"
        >
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 animate-pulse shrink-0" />
            <span>در حال شنیدن صدای شما... نام محصول را بگویید</span>
          </div>
          <button
            type="button"
            onClick={stopListening}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#CBE5D2]"
          >
            توقف
          </button>
        </div>
      )}

      {voiceError && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-800"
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

      {/* Subcategories Strip (Inside Category Page) */}
      {selectedCategory && stripParentCat && stripSubcategories.length > 0 && (
        <section
          aria-label={`زیرمجموعه‌های ${stripParentCat.name}`}
          data-testid="category-subcategories-strip"
          className="flex items-start gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          <button
            type="button"
            data-testid="category-subcategory-all"
            onClick={() => setSelectedCategory(stripParentCat.id)}
            className="flex flex-col items-center gap-1 shrink-0 w-[72px] group"
          >
            <div
              className={`w-14 h-14 rounded-2xl border flex items-center justify-center transition ${
                selectedCategory === stripParentCat.id
                  ? 'bg-[#E9F5EC] border-[#0F7B33] ring-2 ring-[#0F7B33]/20'
                  : 'bg-white border-slate-200/80 group-hover:border-[#0F7B33]/50'
              }`}
            >
              <ShoppingBasket className="w-6 h-6 text-[#0F7B33]" />
            </div>
            <span
              className={`w-full px-1 py-0.5 rounded-lg text-[11px] font-bold text-center leading-4 line-clamp-2 ${
                selectedCategory === stripParentCat.id
                  ? 'bg-[#0F7B33] text-white'
                  : 'text-slate-700'
              }`}
            >
              همه
            </span>
          </button>

          {stripSubcategories.map((sub) => {
            const isActiveSub = selectedCatObj?.id === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                data-testid={`category-subcategory-${sub.id}`}
                onClick={() => setSelectedCategory(sub.id)}
                className="flex flex-col items-center gap-1 shrink-0 w-[72px] group"
              >
                <div
                  className={`w-14 h-14 rounded-2xl border overflow-hidden flex items-center justify-center transition ${
                    isActiveSub
                      ? 'bg-[#E9F5EC] border-[#0F7B33] ring-2 ring-[#0F7B33]/20'
                      : 'bg-white border-slate-200/80 group-hover:border-[#0F7B33]/50'
                  }`}
                >
                  <CategoryVisual
                    visualKey={sub.visualKey}
                    image={sub.image}
                    name={sub.name}
                    size="sm"
                  />
                </div>
                <span
                  className={`w-full px-1 py-0.5 rounded-lg text-[11px] font-semibold text-center leading-4 line-clamp-2 break-words ${
                    isActiveSub ? 'bg-[#0F7B33] text-white' : 'text-slate-700'
                  }`}
                >
                  {sub.name}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {/* Recent Searches Chips (hidden in focused category browse mode) */}
      {!isCategoryBrowseMode && recentSearches.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Clock className="w-3.5 h-3.5 text-[#0F7B33]" />
              <span>جستجوهای اخیر شما</span>
            </span>
            {onClearRecentSearches && (
              <button
                type="button"
                onClick={onClearRecentSearches}
                className="text-[11px] font-semibold text-slate-500 hover:text-rose-600"
              >
                پاک کردن
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {recentSearches.map((term) => {
              const active = query.trim() === term;
              return (
                <div
                  key={`recent-${term}`}
                  className={`inline-flex items-center rounded-xl text-xs font-medium border shrink-0 transition ${
                    active
                      ? 'bg-[#E9F5EC] border-[#0F7B33] text-[#0F7B33]'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0F7B33]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setQuery(active ? '' : term)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5"
                  >
                    <Clock className="w-3 h-3 opacity-70" />
                    <span>{term}</span>
                  </button>
                  {onRemoveRecentSearch && (
                    <button
                      type="button"
                      aria-label={`حذف ${term}`}
                      onClick={() => onRemoveRecentSearch(term)}
                      className="pl-2 pr-0.5 py-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Suggested Searches (hidden in focused category browse mode) */}
      {!isCategoryBrowseMode && suggestedQueries.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">دسته‌ها و پیشنهادها</span>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(undefined)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F7B33] hover:underline"
              >
                <span>دسته: {activeCategoryTitle}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {suggestedQueries.map((term) => {
              const active = query.trim() === term;
              return (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    if (!active) onRecordRecentSearch?.(term);
                    setQuery(active ? '' : term);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border shrink-0 transition ${
                    active
                      ? 'bg-[#E9F5EC] border-[#0F7B33] text-[#0F7B33]'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0F7B33]/50'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{term}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Sort Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#0F7B33] tabular-nums">
          {toPersianDigits(filteredProducts.length)} نتیجه
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1.5 text-slate-700">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span className="sr-only">مرتب‌سازی</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="relevant">مرتب‌سازی: مرتبط‌ترین</option>
              <option value="cheapest">ارزان‌ترین</option>
              <option value="expensive">گران‌ترین</option>
              <option value="bestseller">پرفروش‌ترین</option>
              <option value="discount">بیشترین تخفیف</option>
            </select>
          </label>

          <span className="h-4 w-px bg-slate-200" />

          <button
            type="button"
            aria-pressed={onlyInStock}
            onClick={() => setOnlyInStock((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-semibold transition ${
              onlyInStock
                ? 'bg-[#0F7B33] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>فقط کالاهای موجود</span>
          </button>

          <button
            type="button"
            aria-pressed={onlyDiscounted}
            onClick={() => setOnlyDiscounted((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-semibold transition ${
              onlyDiscounted
                ? 'bg-[#0F7B33] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>فقط تخفیف‌دار</span>
          </button>
        </div>

        {/* Brand & Quick Price Filters */}
        <div className="w-full pt-2 mt-1 border-t border-slate-100 flex flex-wrap items-center gap-2">
          {availableBrands.length > 0 && (
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              <span className="text-[11px] font-semibold text-slate-500">برند:</span>
              <select
                data-testid="brand-filter-select"
                aria-label="فیلتر بر اساس برند"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[140px]"
              >
                <option value="">همه برندها</option>
                {availableBrands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
            <span className="text-[11px] font-semibold text-slate-500">قیمت:</span>
            <select
              data-testid="price-filter-select"
              aria-label="فیلتر بر اساس بازه قیمت"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value) || 0)}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              {PRICE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.maxPrice} value={opt.maxPrice}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setOnlyInStock(false);
                setOnlyDiscounted(false);
                setSelectedBrand('');
                setMaxPrice(0);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition mr-auto"
            >
              <X className="w-3 h-3" />
              <span>پاک کردن فیلترها</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Results List */}
      {filteredProducts.length === 0 ? (
        isLoadingMore ? (
          <div
            data-testid="category-loading-skeleton"
            aria-label="در حال دریافت محصولات"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`skeleton-${idx}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-3 flex items-center gap-3 animate-pulse"
              >
                <div className="w-24 h-24 rounded-2xl bg-slate-200/75 shrink-0" />
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="h-3.5 w-3/4 rounded-md bg-slate-200/80" />
                  <div className="h-2.5 w-1/2 rounded-md bg-slate-100" />
                  <div className="h-3 w-1/3 rounded-md bg-slate-100" />
                  <div className="flex items-center justify-between pt-1">
                    <div className="h-4 w-20 rounded-md bg-slate-200/80" />
                    <div className="h-8 w-24 rounded-xl bg-slate-200/70" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800">
            محصولی مطابق جستجوی شما یافت نشد.
          </p>
          <p className="text-xs text-slate-500">
            عبارت دیگری را امتحان کنید یا محصول مورد نظر را درخواست دهید.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory(undefined);
              setOnlyDiscounted(false);
              setOnlyInStock(false);
              setSelectedBrand('');
              setMaxPrice(0);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#EFF7F1] text-[#0F7B33] text-xs font-bold"
          >
            نمایش همه محصولات
          </button>
        </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {filteredProducts.map((product) => {
            const qty = cartQuantities[product.id] || 0;
            const isFav = favoriteIds.has(product.id);

            return (
              <article
                key={product.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col gap-2.5 shadow-2xs"
              >
                {/* Top Row: Image + Title / Status / Unit Price */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center"
                  >
                    <ProductVisual
                      image={product.image}
                      visualKey={product.visualKey}
                      name={product.name}
                    />
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        className="text-right min-w-0 flex-1"
                      >
                        <h3 className="text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2 min-h-[38px]">
                          {product.name}
                        </h3>
                        {product.subtitle && (
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{product.subtitle}</p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(product.id)}
                        aria-label={`علاقه‌مندی ${product.name}`}
                        className="text-slate-400 hover:text-rose-500 p-1 shrink-0"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isFav ? 'fill-rose-500 text-rose-500' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                      {product.inStock && (() => {
                        const lowStockLabel = getLowStockBadgeLabel(product);
                        return (
                          <>
                            {lowStockLabel ? (
                              <span
                                data-testid="low-stock-badge"
                                className="px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-bold whitespace-nowrap"
                              >
                                {lowStockLabel}
                              </span>
                            ) : (
                              <span className="font-semibold text-[#0F7B33] whitespace-nowrap">موجود</span>
                            )}
                            <span className="text-slate-300">·</span>
                          </>
                        );
                      })()}
                      <span className="inline-flex items-center gap-0.5 font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        <Star
                          className={`w-3 h-3 ${
                            product.rating > 0
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                        {toPersianDigits(product.rating)}
                      </span>
                      {product.inStock && product.discountPercent && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#EBF7EE] text-[#0F7B33] font-bold tabular-nums whitespace-nowrap">
                          {toPersianDigits(product.discountPercent)}٪ تخفیف
                        </span>
                      )}
                    </div>

                    {product.inStock && (() => {
                      const unitPriceLabel = calculateUnitPriceLabel(product);
                      return unitPriceLabel ? (
                        <p className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
                          {unitPriceLabel}
                        </p>
                      ) : null;
                    })()}
                  </div>
                </div>

                {/* Bottom Bar: Full-width Price & Action Button */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                    {product.inStock ? (
                      <>
                        <p className="text-sm font-extrabold text-[#0F7B33] tabular-nums whitespace-nowrap">
                          {formatToman(product.price)}
                        </p>
                        {product.originalPrice && (
                          <p className="text-[11px] text-slate-400 line-through tabular-nums whitespace-nowrap">
                            {formatToman(product.originalPrice)}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm font-extrabold text-rose-600 whitespace-nowrap">ناموجود</p>
                    )}
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      disabled={!product.inStock}
                      onClick={() => {
                        if (product.inStock) onUpdateCartQty(product, 1);
                      }}
                      className="h-9 px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition shrink-0 whitespace-nowrap"
                    >
                      <ShoppingBasket className="w-3.5 h-3.5" />
                      <span>{product.inStock ? 'افزودن به زبیلو' : 'ناموجود'}</span>
                    </button>
                  ) : (
                    <div className="h-9 px-1.5 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] inline-flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!product.inStock}
                        onClick={() => {
                          if (product.inStock) onUpdateCartQty(product, 1);
                        }}
                        aria-label={`افزایش ${product.name}`}
                        className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-extrabold text-slate-900 tabular-nums min-w-[18px] text-center">
                        {toPersianDigits(qty)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(product, -1)}
                        aria-label={`کاهش ${product.name}`}
                        className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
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

      {/* Request Product CTA Card */}
      <div className="rounded-3xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#114222]">
            نتیجه مورد نظر خود را پیدا نکردید؟
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            ما همیشه به دنبال اضافه کردن محصولات جدید به فروشگاه زبیلو هستیم!
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRequestText(query);
            setRequestResult(null);
            setShowRequestModal(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] whitespace-nowrap shrink-0"
        >
          + درخواست محصول
        </button>
      </div>

      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="درخواست افزودن محصول"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                درخواست افزودن محصول
              </h3>
              <button
                type="button"
                aria-label="بستن پنجره درخواست محصول"
                onClick={() => setShowRequestModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRequestSubmit} className="space-y-3">
              <label htmlFor="product-request-input" className="sr-only">
                نام محصول درخواستی
              </label>
              <input
                id="product-request-input"
                type="text"
                value={requestText}
                onChange={(e) => {
                  setRequestText(e.target.value);
                  if (requestResult) setRequestResult(null);
                }}
                placeholder="نام محصول مورد نظر را بنویسید"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:outline-none focus:border-[#0F7B33]"
              />
              {requestResult && (
                <p
                  role="status"
                  className={`text-xs font-semibold rounded-xl px-3 py-2 border ${
                    requestResult.ok
                      ? 'bg-[#EFF7F1] text-[#0F7B33] border-[#CBE5D2]'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {requestResult.text}
                </p>
              )}
              <button
                type="submit"
                disabled={isSubmittingRequest}
                className="w-full h-11 rounded-xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition"
              >
                {isSubmittingRequest ? 'در حال ارسال درخواست...' : 'ارسال درخواست به تیم تامین'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
