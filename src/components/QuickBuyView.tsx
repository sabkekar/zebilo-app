import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CalendarClock,
  Check,
  Clock,
  ListPlus,
  Minus,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  ShoppingBasket,
  Sparkles,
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
  onQuickCheckout,
  onOpenCart,
  onSearchRemoteProducts,
  onOpenAiAssistant,
  aiAssistantAvailable = false,
}) => {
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
  const [savedListNotice, setSavedListNotice] = useState('');
  const [subscriptionNotice, setSubscriptionNotice] = useState('');
  const [smartListOpen, setSmartListOpen] = useState(false);
  const [smartListText, setSmartListText] = useState('');
  const [smartListMatches, setSmartListMatches] = useState<SmartListMatchItem[]>([]);
  const [smartListNotice, setSmartListNotice] = useState('');
  const [smartListSearching, setSmartListSearching] = useState(false);

  const summarizeSmartMatches = (matched: SmartListMatchItem[]): string => {
    if (matched.length === 0) return 'مورد معتبری در متن واردشده پیدا نشد.';
    const foundCount = matched.filter((m) => m.selectedProductId !== null).length;
    if (foundCount === 0) return 'کالای موجودی مطابق موارد نوشته‌شده پیدا نشد.';
    const partialCount = matched.filter((m) => m.isPartialMatch && m.selectedProductId !== null).length;
    if (partialCount > 0) {
      return `${toPersianDigits(foundCount)} از ${toPersianDigits(matched.length)} قلم پیدا شد (${toPersianDigits(partialCount)} مورد نزدیک‌ترین گزینه است).`;
    }
    return `${toPersianDigits(foundCount)} از ${toPersianDigits(matched.length)} قلم با کالاهای موجود مطابقت داده شد.`;
  };

  const handleAnalyzeSmartList = async () => {
    const clean = smartListText.trim();
    if (clean.length < 2) {
      setSmartListMatches([]);
      setSmartListNotice('لطفاً حداقل یک قلم کالا (مثلاً: شیر ۲ عدد، پنیر، نان) وارد کنید.');
      return;
    }
    const localMatched = matchSmartShoppingList(clean, products, 3);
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
        const mergedPool = mergeCatalogProducts(products, fetched);
        const refreshed = matchSmartShoppingList(clean, mergedPool, 3);
        setSmartListMatches(refreshed);
        setSmartListNotice(summarizeSmartMatches(refreshed));
      }
    } finally {
      setSmartListSearching(false);
    }
  };

  const handleAddSmartListToCart = () => {
    const byId = new Map<number, AppProduct>(products.map((p) => [p.id, p]));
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
          if (out.length >= 4) return out;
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
        : products.filter((p) => p.inStock).slice(0, 6).map((p) => p.id);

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

  const toggleFrequentItem = (id: number) => {
    setFrequentIds((prev) => {
      const base =
        prev.length > 0
          ? prev
          : historyFrequentIds.length > 0
            ? historyFrequentIds
            : products.filter((p) => p.inStock).slice(0, 6).map((p) => p.id);
      const next = base.includes(id)
        ? base.filter((x) => x !== id)
        : [...base, id];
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

  return (
    <div className="space-y-5 pb-24">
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

        <div className="text-center">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
            خرید سریع
          </h1>
          <p className="text-xs text-slate-500">محصولات پرتکرار را سریع‌تر بخرید</p>
        </div>

        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
      </header>

      {/* Speed Promo Card */}
      <div className="rounded-3xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white text-[#0F7B33] flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#114222]">
              سفارش خود را در کمتر از ۱ دقیقه ثبت کنید!
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              محصولات مورد نظر را از لیست زیر انتخاب یا تعداد را ویرایش کنید.
            </p>
          </div>
        </div>
        <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-[#0F7B33] text-white items-center justify-center shrink-0">
          <Zap className="w-6 h-6" />
        </div>
      </div>

      {/* Zebilo AI Entry */}
      {aiAssistantAvailable && onOpenAiAssistant && (
        <button
          type="button"
          onClick={onOpenAiAssistant}
          className="w-full rounded-3xl bg-white border border-[#CFE6D5] p-3.5 flex items-center justify-between gap-3 text-right hover:bg-[#F4FAF5] active:scale-[0.99] transition shadow-2xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#0F7B33] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-[#114222] truncate">
                دستیار خرید هوشمند (Zebilo AI)
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                با زبان طبیعی بنویس یا بگو تا سبد خریدت رو خودکار بچینه
              </p>
            </div>
          </div>
          <ArrowLeft className="w-4 h-4 text-[#0F7B33] shrink-0" />
        </button>
      )}

      {/* Smart Shopping List Text Importer */}
      <section
        aria-label="لیست خرید هوشمند"
        data-testid="smart-shopping-list-card"
        className="rounded-3xl bg-white border border-slate-200/80 p-4 space-y-3 shadow-2xs"
      >
        <button
          type="button"
          onClick={() => setSmartListOpen((v) => !v)}
          aria-expanded={smartListOpen}
          className="w-full flex items-center justify-between gap-3 text-right"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
              <ListPlus className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900">
                لیست خرید هوشمند (تایپ یا پیست یکجا)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                لیست خریدتان را یکجا بنویسید تا همه را پیدا کنیم و یک‌جا به سبد اضافه شود.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-[#EFF7F1] text-[#0F7B33] text-[11px] font-bold shrink-0">
            {smartListOpen ? 'بستن' : 'شروع'}
          </span>
        </button>

        {smartListNotice && !smartListOpen && (
          <p
            role="status"
            className="rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] px-3 py-2 text-xs font-semibold text-[#114222]"
          >
            {smartListNotice}
          </p>
        )}

        {smartListOpen && (
          <div className="space-y-3 pt-1 border-t border-slate-100">
            <textarea
              data-testid="smart-list-textarea"
              rows={3}
              value={smartListText}
              onChange={(e) => setSmartListText(e.target.value)}
              placeholder={'مثال:\nشیر ۲ عدد، پنیر خامه‌ای\nنان بربری\nتخم‌مرغ ۱ شانه'}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#0F7B33] focus:bg-white resize-y leading-6"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="smart-list-match-btn"
                disabled={smartListSearching}
                onClick={() => void handleAnalyzeSmartList()}
                className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] disabled:opacity-70 transition"
              >
                {smartListSearching ? 'در حال جستجو در فروشگاه...' : 'پیدا کردن محصولات'}
              </button>
              {smartListText && (
                <button
                  type="button"
                  onClick={() => {
                    setSmartListText('');
                    setSmartListMatches([]);
                    setSmartListNotice('');
                  }}
                  className="h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                >
                  پاک کردن
                </button>
              )}
            </div>

            {smartListNotice && (
              <p
                role="status"
                className="rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] px-3 py-2 text-xs font-semibold text-[#114222]"
              >
                {smartListNotice}
              </p>
            )}

            {smartListMatches.length > 0 && (
              <div className="space-y-2" data-testid="smart-list-results">
                {smartListMatches.map((row, idx) => {
                  const hasMatch = row.matches.length > 0;
                  const activeProd =
                    row.matches.find((m) => m.id === row.selectedProductId) || row.matches[0];
                  return (
                    <div
                      key={`${row.query}-${idx}`}
                      className={`rounded-2xl border p-2.5 space-y-2 ${
                        hasMatch && row.checked
                          ? 'border-[#CBE5D2] bg-[#F7FCF8]'
                          : 'border-slate-200 bg-slate-50/70'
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
                          <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 px-1 py-0.5 shrink-0">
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
                              className="w-6 h-6 rounded-lg text-[#0F7B33] flex items-center justify-center hover:bg-[#EFF7F1]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-extrabold text-slate-900 min-w-[16px] text-center tabular-nums">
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
                              className="w-6 h-6 rounded-lg text-[#0F7B33] flex items-center justify-center hover:bg-rose-50 hover:text-rose-600"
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
          </div>
        )}
      </section>

      {/* Saved Shopping Lists */}
      {savedLists.length > 0 && onApplySavedList && (
        <section
          aria-label="لیست‌های خرید ذخیره‌شده"
          data-testid="quickbuy-saved-lists"
          className="space-y-3"
        >
          <div className="flex items-center justify-between">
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
                .map((it) => `${it.name}${it.quantity > 1 ? ` (×${toPersianDigits(it.quantity)})` : ''}`)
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
          className="space-y-3"
        >
          <div className="flex items-center justify-between">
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
                .map((it) => `${it.name}${it.quantity > 1 ? ` (×${toPersianDigits(it.quantity)})` : ''}`)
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
                            isDue ? 'text-[#B7791F]' : sub.paused ? 'text-slate-400' : 'text-[#0F7B33]'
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
                      <span className="px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#92400E] text-[10px] font-extrabold shrink-0 whitespace-nowrap">
                        موعد خرید رسیده
                      </span>
                    ) : sub.paused ? (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 text-slate-600 text-[10px] font-bold shrink-0 whitespace-nowrap">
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

      {/* Recent Products Horizontal Carousel */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
            محصولات اخیر شما
          </h2>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7B33]"
          >
            <span>مشاهده همه</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {recentProducts.map((product) => {
            const qty = cartQuantities[product.id] || 0;
            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col justify-between"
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
                  <div className="mt-2.5 flex items-center justify-between bg-[#F4F9F5] rounded-xl p-1">
                    <button
                      type="button"
                      disabled={!product.inStock}
                      onClick={() => {
                        if (product.inStock) onUpdateCartQty(product, 1);
                      }}
                      aria-label={`افزودن ${product.name}`}
                      className="w-8 h-8 rounded-lg bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center hover:bg-[#0F7B33] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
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
      </section>

      {/* Frequent Products Checklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              محصولات پر تکرار
            </h2>
            {frequentIds.length === 0 && historyFrequentIds.length > 0 && (
              <p className="text-[11px] text-[#0F7B33] font-semibold mt-0.5">
                بر اساس سفارش‌های قبلی شما
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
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
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100">
          {frequentProducts.map((product) => {
            const qty = cartQuantities[product.id] || 0;
            return (
              <div
                key={product.id}
                className="p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="w-14 h-14 rounded-2xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center"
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

                <div className="flex items-center gap-2 shrink-0">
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

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="w-full h-12 rounded-2xl border-2 border-dashed border-[#A7D3B4] bg-[#F7FBF8] text-sm font-bold text-[#0F7B33] hover:bg-[#EFF7F1] transition"
        >
          + افزودن محصول دلخواه
        </button>
      </section>

      {/* Bottom Quick Checkout Bar */}
      <div className="fixed bottom-16 md:bottom-4 left-0 right-0 z-30 px-4 pointer-events-none">
        <div className="max-w-4xl mx-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3 shadow-lg flex items-center justify-between gap-3 pointer-events-auto">
          <div>
            <p className="text-xs font-bold text-slate-700 tabular-nums">
              جمع کل ({toPersianDigits(cartUnits)} کالا)
            </p>
            <p className="text-base font-black text-[#0F7B33] tabular-nums">
              {formatToman(cartSubtotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onQuickCheckout}
            disabled={cartUnits === 0}
            className="px-5 h-11 rounded-xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] disabled:opacity-50"
          >
            <Zap className="w-4 h-4" />
            <span>ثبت سفارش سریع</span>
          </button>
        </div>
      </div>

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
