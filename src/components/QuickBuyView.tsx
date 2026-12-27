import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Bot,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronUp,
  History,
  ListChecks,
  Minus,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  deriveFrequentProductIdsFromOrders,
  formatToman,
  getDueSubscriptions,
  matchSmartShoppingList,
  mergeCatalogProducts,
  searchCatalogProducts,
  sortProductsInStockFirst,
  SUBSCRIPTION_CADENCE_OPTIONS,
  toPersianDigits,
  type AppOrder,
  type AppProduct,
  type RecurringSubscription,
  type SavedShoppingList,
  type SmartListMatchItem,
} from '../lib/storeLogic';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface QuickBuyViewProps {
  products: AppProduct[];
  orders?: AppOrder[];
  savedLists?: SavedShoppingList[];
  subscriptions?: RecurringSubscription[];
  cartQuantities: Record<number, number>;
  cartSubtotal: number;
  cartUnits: number;
  onBack: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onApplySavedList?: (list: SavedShoppingList) => { ok: boolean; message?: string };
  onDeleteSavedList?: (listId: string) => void;
  onOrderSubscriptionNow?: (sub: RecurringSubscription) => { ok: boolean; message?: string };
  onToggleSubscriptionPause?: (subId: string) => void;
  onDeleteSubscription?: (subId: string) => void;
  onQuickCheckout: () => void;
  onOpenCart: () => void;
  onSearchRemoteProducts?: (query: string) => Promise<AppProduct[]>;
  onOpenAiAssistant?: () => void;
  aiAssistantAvailable?: boolean;
}

type QuickBuyTab = 'ai' | 'smart' | 'recent' | 'frequent';

export const QuickBuyView: React.FC<QuickBuyViewProps> = ({
  products,
  orders = [],
  savedLists = [],
  subscriptions = [],
  cartQuantities,
  cartSubtotal,
  cartUnits,
  onBack,
  onOpenProduct,
  onUpdateCartQty,
  onApplySavedList,
  onDeleteSavedList,
  onOrderSubscriptionNow,
  onToggleSubscriptionPause,
  onDeleteSubscription,
  onQuickCheckout: _onQuickCheckout,
  onOpenCart,
  onSearchRemoteProducts,
  onOpenAiAssistant,
  aiAssistantAvailable = false,
}) => {
  const [activeTab, setActiveTab] = useState<QuickBuyTab>('smart');
  const [frequentIds, setFrequentIds] = useState<number[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('zabilo_quickbuy_ids_v1');
        if (raw) return JSON.parse(raw) as number[];
      } catch {
        // Ignore parse error
      }
    }
    return [];
  });
  const [manageMode, setManageMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recentExpanded, setRecentExpanded] = useState(false);
  const [frequentExpanded, setFrequentExpanded] = useState(false);
  const [savedListNotice, setSavedListNotice] = useState('');
  const [subscriptionNotice, setSubscriptionNotice] = useState('');

  // Step 1: Smart shopping list importer
  const [smartListText, setSmartListText] = useState('');
  const [smartListMatches, setSmartListMatches] = useState<SmartListMatchItem[]>([]);
  const [smartListNotice, setSmartListNotice] = useState('');
  const [smartListSearching, setSmartListSearching] = useState(false);
  const [extraPool, setExtraPool] = useState<AppProduct[]>([]);
  const [checklistImgFailed, setChecklistImgFailed] = useState(false);

  // Step 4: Custom product inline finder
  const [customQuery, setCustomQuery] = useState('');
  const [customRemoteResults, setCustomRemoteResults] = useState<AppProduct[]>([]);
  const [customSearching, setCustomSearching] = useState(false);
  const [customNotice, setCustomNotice] = useState('');
  const [searchBoxImgFailed, setSearchBoxImgFailed] = useState(false);

  const smartCardRef = useRef<HTMLElement | null>(null);
  const smartInputRef = useRef<HTMLTextAreaElement | null>(null);
  const recentCardRef = useRef<HTMLElement | null>(null);
  const frequentCardRef = useRef<HTMLElement | null>(null);

  const mergedProducts = useMemo(
    () => (extraPool.length > 0 ? mergeCatalogProducts(products, extraPool) : products),
    [products, extraPool]
  );

  const summarizeSmartMatches = (matched: SmartListMatchItem[]): string => {
    if (matched.length === 0) return 'مورد معتبری در متن واردشده پیدا نشد.';
    const foundCount = matched.filter((m) => m.selectedProductId !== null).length;
    if (foundCount === 0) return 'کالای موجودی مطابق موارد نوشته‌شده پیدا نشد.';
    const partialCount = matched.filter(
      (m) => m.isPartialMatch && m.selectedProductId !== null
    ).length;
    if (partialCount > 0) {
      return `${toPersianDigits(foundCount)} از ${toPersianDigits(matched.length)} قلم پیدا شد (${toPersianDigits(partialCount)} مورد نزدیک‌ترین گزینه است).`;
    }
    return `${toPersianDigits(foundCount)} از ${toPersianDigits(matched.length)} قلم با کالاهای موجود مطابقت داده شد.`;
  };

  const handleAnalyzeSmartList = async () => {
    const clean = smartListText.trim();
    if (clean.length < 2) {
      setSmartListMatches([]);
      setSmartListNotice('لطفاً حداقل یک قلم کالا (مثلاً: شیر ۲ عدد، ماست، تخم‌مرغ) وارد کنید.');
      return;
    }
    const localMatched = matchSmartShoppingList(clean, mergedProducts, 3);
    setSmartListMatches(localMatched);
    setSmartListNotice(summarizeSmartMatches(localMatched));

    // Fetch missing items from WordPress/Store API when local catalog snapshot has no exact match
    if (!onSearchRemoteProducts) return;
    const queriesToFetch = Array.from(
      new Set(
        localMatched
          .filter((row) => row.matches.length === 0 || row.isPartialMatch)
          .map((row) => row.query.trim())
          .filter((q) => q.length >= 2)
      )
    ).slice(0, 8);
    if (queriesToFetch.length === 0) return;

    setSmartListSearching(true);
    try {
      const results = await Promise.all(
        queriesToFetch.map((q) => onSearchRemoteProducts(q).catch(() => [] as AppProduct[]))
      );
      const fetched = results.flat();
      if (fetched.length > 0) {
        setExtraPool((prev) => mergeCatalogProducts(prev, fetched));
        const pool = mergeCatalogProducts(mergedProducts, fetched);
        const refreshed = matchSmartShoppingList(clean, pool, 3);
        setSmartListMatches(refreshed);
        setSmartListNotice(summarizeSmartMatches(refreshed));
      }
    } finally {
      setSmartListSearching(false);
    }
  };

  const handleAddSmartListToCart = () => {
    const byId = new Map<number, AppProduct>(mergedProducts.map((p) => [p.id, p]));
    let addedLines = 0;
    let addedUnits = 0;
    for (const row of smartListMatches) {
      if (!row.checked || row.selectedProductId === null) continue;
      const prod = byId.get(row.selectedProductId);
      if (!prod || !prod.inStock) continue;
      onUpdateCartQty(prod, row.quantity);
      addedLines += 1;
      addedUnits += row.quantity;
    }
    if (addedLines === 0) {
      setSmartListNotice('هیچ کالای موجودی برای افزودن انتخاب نشده است.');
      return;
    }
    setSmartListNotice(
      `${toPersianDigits(addedUnits)} عدد از ${toPersianDigits(addedLines)} قلم به سبد خرید اضافه شد.`
    );
    setSmartListMatches([]);
    setSmartListText('');
  };

  const selectedSmartListCount = smartListMatches.filter(
    (m) => m.checked && m.selectedProductId !== null
  ).length;

  const dueSubscriptionIds = useMemo(
    () => new Set(getDueSubscriptions(subscriptions).map((s) => s.id)),
    [subscriptions]
  );

  const formatSubscriptionDate = (iso: string): string => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '—';
    try {
      return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(
        new Date(ms)
      );
    } catch {
      return '—';
    }
  };

  const historyFrequentIds = useMemo(
    () => deriveFrequentProductIdsFromOrders(orders, products, 8),
    [orders, products]
  );

  const recentOrderedProducts = useMemo(() => {
    const out: AppProduct[] = [];
    const seen = new Set<number>();
    const byId = new Map<number, AppProduct>();
    for (const p of products) {
      byId.set(p.id, p);
      if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
        byId.set(p.wpProductId, p);
      }
    }
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      for (const item of order.items || []) {
        const matched = byId.get(item.productId);
        if (matched && !seen.has(matched.id)) {
          seen.add(matched.id);
          out.push(matched);
          if (out.length >= 6) return out;
        }
      }
    }
    return out;
  }, [orders, products]);

  const effectiveFrequentIds =
    frequentIds.length > 0
      ? frequentIds
      : historyFrequentIds.length > 0
        ? historyFrequentIds
        : products
            .filter((p) => p.inStock)
            .slice(0, 6)
            .map((p) => p.id);

  const flaggedRecent = products.filter((p) => p.isRecent);
  const recentProducts = sortProductsInStockFirst(
    recentOrderedProducts.length > 0
      ? recentOrderedProducts
      : sortProductsInStockFirst(flaggedRecent.length > 0 ? flaggedRecent : products).slice(0, 4)
  );

  const frequentProducts = useMemo(() => {
    const byId = new Map<number, AppProduct>(products.map((p) => [p.id, p]));
    return sortProductsInStockFirst(
      effectiveFrequentIds
        .map((id) => byId.get(id))
        .filter((p): p is AppProduct => Boolean(p))
    );
  }, [effectiveFrequentIds, products]);

  const addableProducts = sortProductsInStockFirst(
    products.filter((p) => !effectiveFrequentIds.includes(p.id))
  );

  const customMatches = useMemo(() => {
    const q = customQuery.trim();
    if (q.length < 2) return [];
    const pool =
      customRemoteResults.length > 0
        ? mergeCatalogProducts(mergedProducts, customRemoteResults)
        : mergedProducts;
    return sortProductsInStockFirst(searchCatalogProducts(pool, q, { limit: 6 }));
  }, [customQuery, customRemoteResults, mergedProducts]);

  const handleCustomSearchSubmit = async () => {
    const q = customQuery.trim();
    if (!q) {
      setPickerOpen(true);
      return;
    }
    if (q.length < 2) {
      setCustomNotice('لطفاً حداقل ۲ حرف از نام محصول را بنویسید.');
      return;
    }
    setCustomNotice('');
    if (customMatches.length === 0 && onSearchRemoteProducts) {
      setCustomSearching(true);
      try {
        const fetched = await onSearchRemoteProducts(q).catch(() => [] as AppProduct[]);
        if (fetched.length > 0) {
          setExtraPool((prev) => mergeCatalogProducts(prev, fetched));
          setCustomRemoteResults(fetched);
        } else {
          setCustomNotice(`کالایی با عبارت «${q}» پیدا نشد.`);
        }
      } finally {
        setCustomSearching(false);
      }
    }
  };

  const toggleFrequentItem = (id: number) => {
    setFrequentIds((prev) => {
      const base =
        prev.length > 0
          ? prev
          : historyFrequentIds.length > 0
            ? historyFrequentIds
            : products
                .filter((p) => p.inStock)
                .slice(0, 6)
                .map((p) => p.id);
      const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('zabilo_quickbuy_ids_v1', JSON.stringify(next));
        } catch {
          // Ignore quota error
        }
      }
      return next;
    });
  };

  const resetToOrderHistory = () => {
    setFrequentIds([]);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem('zabilo_quickbuy_ids_v1');
      } catch {
        // Ignore storage error
      }
    }
  };

  const handleSelectTab = (tab: QuickBuyTab) => {
    if (tab === 'ai') {
      if (aiAssistantAvailable && onOpenAiAssistant) {
        onOpenAiAssistant();
      }
      return;
    }
    setActiveTab(tab);
    if (tab === 'smart') {
      smartCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      window.setTimeout(() => smartInputRef.current?.focus(), 220);
    } else if (tab === 'recent') {
      setRecentExpanded(true);
      window.setTimeout(
        () => recentCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
        60
      );
    } else if (tab === 'frequent') {
      setFrequentExpanded(true);
      window.setTimeout(
        () => frequentCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
        60
      );
    }
  };

  const showAiTile = Boolean(aiAssistantAvailable && onOpenAiAssistant);

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-0.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 shadow-xs flex items-center justify-center text-[#0F7B33] hover:bg-[#F3FAF5] active:scale-95 transition"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <h1 className="text-lg sm:text-xl font-black text-slate-900 inline-flex items-center justify-center gap-1.5">
            <Zap className="w-5 h-5 text-amber-400 fill-amber-400 shrink-0" />
            <span>خرید سریع</span>
          </h1>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">
            خرید آسان و سریع، در چند قدم
          </p>
        </div>

        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
      </header>

      {/* Top Quick Mode Tiles */}
      <nav
        aria-label="بخش‌های خرید سریع"
        className={`grid ${showAiTile ? 'grid-cols-4' : 'grid-cols-3'} gap-2`}
      >
        {showAiTile && (
          <button
            type="button"
            data-testid="quickbuy-tab-ai"
            onClick={() => handleSelectTab('ai')}
            className="min-h-[82px] rounded-2xl bg-white border border-slate-200/75 shadow-xs px-1.5 py-2.5 flex flex-col items-center justify-center gap-1.5 text-slate-700 hover:bg-[#F4FAF6] active:scale-[0.98] transition"
          >
            <Bot className="w-6 h-6 text-[#1D5A8A] shrink-0" />
            <span className="text-[11px] font-extrabold leading-[15px] text-center">
              دستیار خرید هوشمند
            </span>
          </button>
        )}

        <button
          type="button"
          data-testid="quickbuy-tab-smart"
          onClick={() => handleSelectTab('smart')}
          aria-pressed={activeTab === 'smart'}
          className={`min-h-[82px] rounded-2xl border px-1.5 py-2.5 flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] transition ${
            activeTab === 'smart'
              ? 'bg-[#E1F3E6] border-[#CFE8D5] border-b-[3px] border-b-[#0F7B33] text-[#0B5E26] shadow-xs'
              : 'bg-white border-slate-200/75 text-slate-700 shadow-xs hover:bg-[#F4FAF6]'
          }`}
        >
          <ListChecks className="w-6 h-6 text-[#0F7B33] shrink-0" />
          <span className="text-[11px] font-extrabold leading-[15px] text-center">
            لیست خرید هوشمند
          </span>
        </button>

        <button
          type="button"
          data-testid="quickbuy-tab-recent"
          onClick={() => handleSelectTab('recent')}
          aria-pressed={activeTab === 'recent'}
          className={`min-h-[82px] rounded-2xl border px-1.5 py-2.5 flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] transition ${
            activeTab === 'recent'
              ? 'bg-[#E1F3E6] border-[#CFE8D5] border-b-[3px] border-b-[#0F7B33] text-[#0B5E26] shadow-xs'
              : 'bg-white border-slate-200/75 text-slate-700 shadow-xs hover:bg-[#F4FAF6]'
          }`}
        >
          <History className="w-6 h-6 text-[#0F7B33] shrink-0" />
          <span className="text-[11px] font-extrabold leading-[15px] text-center">
            خریدهای اخیر
          </span>
        </button>

        <button
          type="button"
          data-testid="quickbuy-tab-frequent"
          onClick={() => handleSelectTab('frequent')}
          aria-pressed={activeTab === 'frequent'}
          className={`min-h-[82px] rounded-2xl border px-1.5 py-2.5 flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] transition ${
            activeTab === 'frequent'
              ? 'bg-[#E1F3E6] border-[#CFE8D5] border-b-[3px] border-b-[#0F7B33] text-[#0B5E26] shadow-xs'
              : 'bg-white border-slate-200/75 text-slate-700 shadow-xs hover:bg-[#F4FAF6]'
          }`}
        >
          <Star className="w-6 h-6 text-[#0F7B33] fill-[#0F7B33] shrink-0" />
          <span className="text-[11px] font-extrabold leading-[15px] text-center">
            محصولات پرتکرار
          </span>
        </button>
      </nav>

      {/* Step 1: Smart Shopping List Card */}
      <section
        ref={smartCardRef}
        aria-label="لیست خرید هوشمند"
        data-testid="smart-shopping-list-card"
        className="rounded-3xl bg-gradient-to-l from-[#E6F5EA] via-[#EFF9F1] to-[#E5F4E9] border border-[#CFE8D5] p-4 space-y-3 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Title & Description + Mobile illustration */}
          <div className="flex items-start justify-between gap-2.5 sm:flex-1 sm:min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#0F7B33] text-white text-sm font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {toPersianDigits(1)}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  لیست خرید هوشمند
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-[18px] mt-0.5">
                  نام محصولات مورد نیاز خود را وارد کنید تا یکجا به سبد خرید اضافه شوند.
                </p>
              </div>
            </div>

            {!checklistImgFailed && (
              <div className="sm:hidden w-16 h-16 shrink-0 flex items-center justify-center">
                <img
                  src="/assets/quickbuy-checklist.jpg"
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setChecklistImgFailed(true)}
                  className="w-16 h-16 object-contain mix-blend-multiply"
                />
              </div>
            )}
          </div>

          {/* Inline input pill + CTA */}
          <div className="flex items-center gap-1.5 bg-white rounded-2xl p-1.5 border border-[#D4EAD9] shadow-2xs sm:w-[330px] shrink-0">
            <textarea
              ref={smartInputRef}
              data-testid="smart-list-textarea"
              rows={1}
              value={smartListText}
              onFocus={() => setActiveTab('smart')}
              onChange={(e) => setSmartListText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAnalyzeSmartList();
                }
              }}
              placeholder="مثال: شیر، ماست، تخم مرغ..."
              className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none resize-none leading-[18px] max-h-24"
            />
            <button
              type="button"
              data-testid="smart-list-match-btn"
              disabled={smartListSearching}
              onClick={() => void handleAnalyzeSmartList()}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] active:scale-[0.98] disabled:opacity-70 transition whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>{smartListSearching ? 'جستجو...' : 'افزودن به سبد'}</span>
            </button>
          </div>

          {/* Desktop illustration */}
          {!checklistImgFailed && (
            <div className="hidden sm:flex w-20 h-20 shrink-0 items-center justify-center">
              <img
                src="/assets/quickbuy-checklist.jpg"
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setChecklistImgFailed(true)}
                className="w-20 h-20 object-contain mix-blend-multiply"
              />
            </div>
          )}
        </div>

        {(smartListNotice || smartListText) && (
          <div className="flex items-center justify-between gap-2">
            {smartListNotice ? (
              <p
                role="status"
                className="flex-1 rounded-xl bg-white/90 border border-[#CBE5D2] px-3 py-2 text-xs font-semibold text-[#114222]"
              >
                {smartListNotice}
              </p>
            ) : (
              <span />
            )}
            {(smartListText || smartListMatches.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSmartListText('');
                  setSmartListMatches([]);
                  setSmartListNotice('');
                }}
                className="min-h-[36px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition shrink-0"
              >
                پاک کردن
              </button>
            )}
          </div>
        )}

        {smartListMatches.length > 0 && (
          <div className="space-y-2 pt-1" data-testid="smart-list-results">
            {smartListMatches.map((row, idx) => {
              const hasMatch = row.matches.length > 0;
              const activeProd =
                row.matches.find((m) => m.id === row.selectedProductId) || row.matches[0];
              return (
                <div
                  key={`${row.query}-${idx}`}
                  className={`rounded-2xl border p-2.5 space-y-2 ${
                    hasMatch && row.checked
                      ? 'border-[#BFE0C8] bg-white'
                      : 'border-slate-200 bg-white/75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      disabled={!hasMatch}
                      onClick={() =>
                        setSmartListMatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, checked: !item.checked } : item
                          )
                        )
                      }
                      className="flex items-center gap-2 text-right min-w-0 flex-1 disabled:opacity-60"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          hasMatch && row.checked
                            ? 'bg-[#0F7B33] border-[#0F7B33] text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {hasMatch && row.checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 leading-[18px] line-clamp-2">
                          {activeProd ? activeProd.name : row.query}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {activeProd
                            ? row.isPartialMatch
                              ? `نزدیک‌ترین گزینه به «${row.query}» · ${formatToman(activeProd.price)}`
                              : `مطابق «${row.query}» · ${formatToman(activeProd.price)}`
                            : `کالای موجودی برای «${row.query}» یافت نشد`}
                        </p>
                      </div>
                    </button>

                    {hasMatch && (
                      <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F9F5] border border-[#D4EAD9] px-1 py-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label="افزایش تعداد"
                          onClick={() =>
                            setSmartListMatches((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, quantity: Math.min(20, item.quantity + 1) }
                                  : item
                              )
                            )
                          }
                          className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center hover:bg-[#E9F5EC]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-extrabold text-slate-900 min-w-[18px] text-center tabular-nums">
                          {toPersianDigits(row.quantity)}
                        </span>
                        <button
                          type="button"
                          aria-label="کاهش تعداد"
                          onClick={() =>
                            setSmartListMatches((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, quantity: Math.max(1, item.quantity - 1) }
                                  : item
                              )
                            )
                          }
                          className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {row.matches.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                      <span className="text-[10px] text-slate-500 shrink-0">گزینه:</span>
                      {row.matches.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() =>
                            setSmartListMatches((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, selectedProductId: alt.id, checked: true }
                                  : item
                              )
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border shrink-0 transition ${
                            activeProd?.id === alt.id
                              ? 'bg-[#E9F5EC] border-[#0F7B33] text-[#0F7B33]'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {alt.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              data-testid="smart-list-add-all-btn"
              disabled={selectedSmartListCount === 0}
              onClick={handleAddSmartListToCart}
              className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 transition"
            >
              <ShoppingBasket className="w-4 h-4" />
              <span>
                افزودن {toPersianDigits(selectedSmartListCount)} قلم انتخاب‌شده به سبد خرید
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Step 2: Recent Products Card */}
      <section
        ref={recentCardRef}
        aria-label="محصولات اخیر شما"
        className="rounded-3xl bg-white border border-slate-200/80 p-4 space-y-3 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#0F7B33] text-white text-sm font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              {toPersianDigits(2)}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                محصولات اخیر شما
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                سفارش‌های قبلی را دوباره خرید کنید.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              {recentProducts.slice(0, 3).map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  aria-label={product.name}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F8FAF9] border border-slate-100 p-1 overflow-hidden flex items-center justify-center hover:border-[#BFE0C8] active:scale-95 transition shrink-0"
                >
                  <ProductVisual
                    image={product.image}
                    visualKey={product.visualKey}
                    name={product.name}
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="quickbuy-recent-toggle"
              onClick={() => {
                setActiveTab('recent');
                setRecentExpanded((v) => !v);
              }}
              aria-expanded={recentExpanded}
              className="min-h-[42px] px-3.5 rounded-2xl bg-[#E4F4E8] text-[#0B6B2C] text-xs font-extrabold inline-flex items-center gap-1 hover:bg-[#D5EDD9] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <span>{recentExpanded ? 'بستن' : 'مشاهده همه'}</span>
              {recentExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {recentExpanded && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            {recentProducts.map((product) => {
              const qty = cartQuantities[product.id] || 0;
              return (
                <div
                  key={product.id}
                  className="bg-[#FAFDFB] rounded-2xl border border-slate-200/70 p-2.5 flex flex-col justify-between"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="aspect-square rounded-xl bg-white overflow-hidden flex items-center justify-center mb-2"
                  >
                    <ProductVisual
                      image={product.image}
                      visualKey={product.visualKey}
                      name={product.name}
                    />
                  </button>
                  <div className="text-center space-y-1">
                    <h3 className="text-xs font-bold text-slate-900 leading-[18px] line-clamp-2 min-h-[36px]">
                      {product.name}
                    </h3>
                    {product.inStock ? (
                      <p className="text-xs font-bold text-[#0F7B33] tabular-nums">
                        {formatToman(product.price)}
                      </p>
                    ) : (
                      <p className="text-xs font-extrabold text-rose-600">ناموجود</p>
                    )}
                  </div>

                  {!product.inStock && qty === 0 ? (
                    <button
                      type="button"
                      disabled
                      className="mt-2.5 w-full h-10 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed"
                    >
                      ناموجود
                    </button>
                  ) : (
                    <div className="mt-2.5 flex items-center justify-between bg-[#EDF6EF] rounded-xl p-1">
                      <button
                        type="button"
                        disabled={!product.inStock}
                        onClick={() => {
                          if (product.inStock) onUpdateCartQty(product, 1);
                        }}
                        aria-label={`افزودن ${product.name}`}
                        className="w-8 h-8 rounded-lg bg-[#DFF1E4] text-[#0F7B33] flex items-center justify-center hover:bg-[#0F7B33] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                        {toPersianDigits(qty)}
                      </span>
                      <button
                        type="button"
                        disabled={!product.inStock && qty === 0}
                        onClick={() => {
                          if (qty > 0) {
                            onUpdateCartQty(product, -1);
                          } else if (product.inStock) {
                            onUpdateCartQty(product, 1);
                          }
                        }}
                        aria-label={qty > 0 ? `کاهش ${product.name}` : `افزودن ${product.name}`}
                        className="w-8 h-8 rounded-lg bg-white text-slate-600 flex items-center justify-center hover:text-[#0F7B33] disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {qty > 0 ? (
                          <Minus className="w-4 h-4" />
                        ) : (
                          <ShoppingBasket className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 3: Frequent Products Card */}
      <section
        ref={frequentCardRef}
        aria-label="محصولات پرتکرار"
        className="rounded-3xl bg-white border border-slate-200/80 p-4 space-y-3 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#0F7B33] text-white text-sm font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
              {toPersianDigits(3)}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                محصولات پرتکرار
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                کالاهای همیشگی شما، با یک لمس.
              </p>
              {frequentIds.length === 0 && historyFrequentIds.length > 0 && (
                <p className="text-[10px] text-[#0F7B33] font-bold mt-0.5">
                  بر اساس سفارش‌های قبلی شما
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              {frequentProducts.slice(0, 3).map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  aria-label={product.name}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F8FAF9] border border-slate-100 p-1 overflow-hidden flex items-center justify-center hover:border-[#BFE0C8] active:scale-95 transition shrink-0"
                >
                  <ProductVisual
                    image={product.image}
                    visualKey={product.visualKey}
                    name={product.name}
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="quickbuy-frequent-toggle"
              onClick={() => {
                setActiveTab('frequent');
                setFrequentExpanded((v) => !v);
              }}
              aria-expanded={frequentExpanded}
              className="min-h-[42px] px-3.5 rounded-2xl bg-[#E4F4E8] text-[#0B6B2C] text-xs font-extrabold inline-flex items-center gap-1 hover:bg-[#D5EDD9] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <span>{frequentExpanded ? 'بستن' : 'مشاهده همه'}</span>
              {frequentExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {frequentExpanded && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-end gap-3">
              {manageMode && frequentIds.length > 0 && historyFrequentIds.length > 0 && (
                <button
                  type="button"
                  onClick={resetToOrderHistory}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-[#0F7B33]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>پیشنهاد خودکار</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setManageMode((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7B33]"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{manageMode ? 'اتمام ویرایش' : 'مدیریت لیست'}</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {frequentProducts.map((product) => {
                const qty = cartQuantities[product.id] || 0;
                return (
                  <div
                    key={product.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        className="w-13 h-13 rounded-2xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center"
                      >
                        <ProductVisual
                          image={product.image}
                          visualKey={product.visualKey}
                          name={product.name}
                        />
                      </button>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2">
                          {product.name}
                        </h3>
                        <div className="mt-0.5">
                          {product.inStock ? (
                            <p className="text-xs font-semibold text-[#0F7B33] tabular-nums">
                              {formatToman(product.price)}
                            </p>
                          ) : (
                            <p className="text-xs font-extrabold text-rose-600">ناموجود</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {manageMode ? (
                        <button
                          type="button"
                          onClick={() => toggleFrequentItem(product.id)}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"
                        >
                          حذف از لیست
                        </button>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          disabled={!product.inStock}
                          onClick={() => {
                            if (product.inStock) onUpdateCartQty(product, 1);
                          }}
                          aria-label={`افزودن سریع ${product.name}`}
                          className="w-10 h-10 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] text-[#0F7B33] flex items-center justify-center hover:bg-[#0F7B33] hover:text-white disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      ) : (
                        <div className="h-10 px-1.5 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!product.inStock}
                            onClick={() => {
                              if (product.inStock) onUpdateCartQty(product, 1);
                            }}
                            className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {toPersianDigits(qty)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(product, -1)}
                            className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        aria-label={`جزئیات ${product.name}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Step 4: Add Custom Product Card */}
      <section
        aria-label="افزودن محصول دلخواه"
        className="rounded-3xl bg-gradient-to-l from-[#E6F5EA] via-[#EFF9F1] to-[#E5F4E9] border border-[#CFE8D5] p-4 space-y-3 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-start justify-between gap-2.5 sm:flex-1 sm:min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#0F7B33] text-white text-sm font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {toPersianDigits(4)}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  افزودن محصول دلخواه
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-[18px] mt-0.5">
                  اگر محصول مورد نظرتان در لیست نیست، نام آن را وارد کنید.
                </p>
              </div>
            </div>

            {!searchBoxImgFailed && (
              <div className="sm:hidden w-16 h-16 shrink-0 flex items-center justify-center">
                <img
                  src="/assets/quickbuy-search-box.jpg"
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setSearchBoxImgFailed(true)}
                  className="w-16 h-16 object-contain mix-blend-multiply"
                />
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCustomSearchSubmit();
            }}
            className="flex items-center gap-1.5 bg-white rounded-2xl p-1.5 border border-[#D4EAD9] shadow-2xs sm:w-[300px] shrink-0"
          >
            <input
              type="text"
              data-testid="quickbuy-custom-input"
              value={customQuery}
              onChange={(e) => {
                setCustomQuery(e.target.value);
                setCustomRemoteResults([]);
                setCustomNotice('');
              }}
              placeholder="نام محصول را بنویسید..."
              className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {customQuery && (
              <button
                type="button"
                aria-label="پاک کردن متن"
                onClick={() => {
                  setCustomQuery('');
                  setCustomRemoteResults([]);
                  setCustomNotice('');
                }}
                className="w-8 h-8 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              data-testid="quickbuy-custom-add-btn"
              disabled={customSearching}
              aria-label="افزودن محصول دلخواه"
              className="w-[42px] h-[42px] rounded-xl bg-[#0F7B33] text-white flex items-center justify-center hover:bg-[#0A5F26] active:scale-95 disabled:opacity-70 transition shrink-0"
            >
              <Plus className="w-5 h-5" />
            </button>
          </form>

          {!searchBoxImgFailed && (
            <div className="hidden sm:flex w-20 h-20 shrink-0 items-center justify-center">
              <img
                src="/assets/quickbuy-search-box.jpg"
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setSearchBoxImgFailed(true)}
                className="w-20 h-20 object-contain mix-blend-multiply"
              />
            </div>
          )}
        </div>

        {customNotice && (
          <p className="rounded-xl bg-white/90 border border-[#CBE5D2] px-3 py-2 text-xs font-semibold text-slate-600">
            {customNotice}
          </p>
        )}

        {customQuery.trim().length >= 2 && customMatches.length > 0 && (
          <div
            data-testid="quickbuy-custom-results"
            className="rounded-2xl bg-white border border-[#D4EAD9] divide-y divide-slate-100 overflow-hidden"
          >
            {customMatches.map((item) => {
              const inFrequent = effectiveFrequentIds.includes(item.id);
              const qty = cartQuantities[item.id] || 0;
              return (
                <div
                  key={item.id}
                  className="p-2.5 flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-right"
                  >
                    <span className="w-11 h-11 rounded-xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                      <ProductVisual
                        image={item.image}
                        visualKey={item.visualKey}
                        name={item.name}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">
                        {item.name}
                      </p>
                      {item.inStock ? (
                        <p className="text-[11px] font-semibold text-[#0F7B33] tabular-nums">
                          {formatToman(item.price)}
                        </p>
                      ) : (
                        <p className="text-[11px] font-extrabold text-rose-600">ناموجود</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!inFrequent && (
                      <button
                        type="button"
                        onClick={() => toggleFrequentItem(item.id)}
                        aria-label={`ذخیره ${item.name} در پرتکرار`}
                        className="w-9 h-9 rounded-xl bg-[#F4F9F5] text-[#0F7B33] border border-[#D4EAD9] flex items-center justify-center hover:bg-[#E1F3E6] transition"
                      >
                        <Star className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!item.inStock}
                      onClick={() => {
                        if (item.inStock) onUpdateCartQty(item, 1);
                      }}
                      className="h-9 px-2.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 transition whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{qty > 0 ? toPersianDigits(qty) : 'سبد'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Shopping Lists */}
      {savedLists.length > 0 && onApplySavedList && (
        <section
          aria-label="لیست‌های خرید ذخیره‌شده"
          data-testid="quickbuy-saved-lists"
          className="space-y-2.5 pt-1"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              لیست‌های خرید ذخیره‌شده
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {toPersianDigits(savedLists.length)} لیست
            </span>
          </div>

          {savedListNotice && (
            <p
              role="status"
              className="rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] px-3.5 py-2 text-xs font-semibold text-[#114222]"
            >
              {savedListNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {savedLists.map((list) => {
              const previewText = list.items
                .slice(0, 3)
                .map(
                  (it) => `${it.name}${it.quantity > 1 ? ` (×${toPersianDigits(it.quantity)})` : ''}`
                )
                .join(' · ');
              return (
                <div
                  key={list.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <BookmarkCheck className="w-4 h-4 text-[#0F7B33] shrink-0" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {list.name}
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      {toPersianDigits(list.items.length)} کالا · {previewText}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`apply-saved-list-${list.id}`}
                      onClick={() => {
                        const res = onApplySavedList(list);
                        if (!res.ok && res.message) {
                          setSavedListNotice(res.message);
                        }
                      }}
                      className="h-9 px-3 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] transition"
                    >
                      افزودن همه به سبد
                    </button>
                    {onDeleteSavedList && (
                      <button
                        type="button"
                        aria-label={`حذف لیست ${list.name}`}
                        onClick={() => onDeleteSavedList(list.id)}
                        className="w-9 h-9 rounded-xl bg-slate-50 text-slate-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recurring Subscriptions */}
      {subscriptions.length > 0 && onOrderSubscriptionNow && (
        <section
          aria-label="خریدهای دوره‌ای من"
          data-testid="quickbuy-subscriptions"
          className="space-y-2.5 pt-1"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              خریدهای دوره‌ای من
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {toPersianDigits(subscriptions.length)} اشتراک
            </span>
          </div>

          {subscriptionNotice && (
            <p
              role="status"
              className="rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] px-3.5 py-2 text-xs font-semibold text-[#114222]"
            >
              {subscriptionNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {subscriptions.map((sub) => {
              const isDue = dueSubscriptionIds.has(sub.id);
              const cadenceLabel =
                SUBSCRIPTION_CADENCE_OPTIONS.find((opt) => opt.days === sub.cadenceDays)?.label ||
                `هر ${toPersianDigits(sub.cadenceDays)} روز`;
              const previewText = sub.items
                .slice(0, 3)
                .map(
                  (it) => `${it.name}${it.quantity > 1 ? ` (×${toPersianDigits(it.quantity)})` : ''}`
                )
                .join(' · ');

              return (
                <div
                  key={sub.id}
                  data-testid={`subscription-card-${sub.id}`}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    isDue
                      ? 'bg-[#FFFDF5] border-[#F0D48A]'
                      : sub.paused
                        ? 'bg-slate-50/80 border-slate-200'
                        : 'bg-white border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <CalendarClock
                          className={`w-4 h-4 shrink-0 ${
                            isDue
                              ? 'text-[#B7791F]'
                              : sub.paused
                                ? 'text-slate-400'
                                : 'text-[#0F7B33]'
                          }`}
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {sub.title}
                        </h3>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate tabular-nums">
                        {cadenceLabel} · {toPersianDigits(sub.items.length)} کالا · {previewText}
                      </p>
                    </div>

                    {isDue ? (
                      <span className="text-[10px] font-extrabold text-[#92400E] shrink-0 whitespace-nowrap">
                        موعد خرید رسیده
                      </span>
                    ) : sub.paused ? (
                      <span className="text-[10px] font-bold text-slate-600 shrink-0 whitespace-nowrap">
                        متوقف‌شده
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-[#0F7B33] shrink-0 whitespace-nowrap tabular-nums">
                        بعدی: {formatSubscriptionDate(sub.nextOrderAtIso)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    <button
                      type="button"
                      data-testid={`order-subscription-${sub.id}`}
                      onClick={() => {
                        const res = onOrderSubscriptionNow(sub);
                        if (res.message) setSubscriptionNotice(res.message);
                      }}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] transition"
                    >
                      سفارش همین الان
                    </button>
                    {onToggleSubscriptionPause && (
                      <button
                        type="button"
                        data-testid={`toggle-subscription-${sub.id}`}
                        aria-label={sub.paused ? `ازسرگیری ${sub.title}` : `توقف موقت ${sub.title}`}
                        onClick={() => onToggleSubscriptionPause(sub.id)}
                        className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-[#0F7B33] hover:border-[#CBE5D2] flex items-center justify-center transition shrink-0"
                      >
                        {sub.paused ? (
                          <Play className="w-4 h-4" />
                        ) : (
                          <Pause className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    {onDeleteSubscription && (
                      <button
                        type="button"
                        data-testid={`delete-subscription-${sub.id}`}
                        aria-label={`حذف اشتراک ${sub.title}`}
                        onClick={() => onDeleteSubscription(sub.id)}
                        className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center transition shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Bottom Floating Cart Summary Capsule */}
      <div className="fixed bottom-[72px] md:bottom-4 left-0 right-0 z-30 px-4 pointer-events-none">
        <div className="max-w-4xl mx-auto bg-gradient-to-l from-[#0B6B2C] via-[#0F7B33] to-[#148E3D] text-white rounded-3xl px-3.5 py-2.5 shadow-xl shadow-emerald-950/20 flex items-center justify-between gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-6 h-6 text-white" />
              {cartUnits > 0 && (
                <span className="absolute -top-0.5 -left-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-500 border-2 border-[#0F7B33] text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                  {toPersianDigits(cartUnits)}
                </span>
              )}
            </div>

            <div className="min-w-0 border-r border-white/25 pr-2.5">
              <p className="text-xs sm:text-sm font-black truncate tabular-nums">
                {cartUnits > 0
                  ? `${toPersianDigits(cartUnits)} قلم کالا • ${formatToman(cartSubtotal)}`
                  : 'سبد خرید شما خالی است'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="quickbuy-view-cart-btn"
            onClick={onOpenCart}
            className="min-h-[42px] px-4 rounded-2xl bg-white text-[#0B5E26] text-xs sm:text-sm font-black inline-flex items-center gap-1 hover:bg-[#F1FAF3] active:scale-[0.98] transition whitespace-nowrap shrink-0 shadow-xs"
          >
            <span>مشاهده سبد خرید</span>
            <ChevronLeft className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Add-to-frequent Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">
                افزودن به لیست خرید سریع
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 mt-2">
              {addableProducts.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  همه محصولات در لیست خرید سریع شما قرار دارند.
                </p>
              ) : (
                addableProducts.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{item.name}</p>
                      {item.inStock ? (
                        <p className="text-xs text-[#0F7B33] tabular-nums">
                          {formatToman(item.price)}
                        </p>
                      ) : (
                        <p className="text-xs font-bold text-rose-600">ناموجود</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        toggleFrequentItem(item.id);
                        setPickerOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold"
                    >
                      افزودن
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
