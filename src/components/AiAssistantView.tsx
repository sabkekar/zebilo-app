import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  Send,
  ShoppingBasket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildAiChatStorageKey,
  findCheaperInStockAlternative,
  formatToman,
  pruneAiChatHistory,
  rehydrateAiChatMessages,
  toPersianDigits,
  type AiAssistantChatMessage,
  type AiAssistantSuggestedItem,
  type AppProduct,
} from '../lib/storeLogic';
import { askZebiloAiAssistant, getAiAssistantStatus } from '../lib/zabiloApi';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface AiAssistantViewProps {
  products: AppProduct[];
  cartUnits: number;
  userPhone?: string;
  aiDailyLimitHint?: number;
  onBack: () => void;
  onOpenCart: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onAddSuggestedItemsToCart: (items: Array<{ product: AppProduct; quantity: number }>) => void;
}

const STARTER_PROMPTS = [
  'برای یک خانواده ۴ نفره با بودجه ۲ میلیون تومان، خرید یک هفته رو پیشنهاد بده',
  'یک سبد صبحانه کامل و اقتصادی زیر ۵۰۰ هزار تومان بچین',
  'تنقلات و نوشیدنی برای مهمانی ۶ نفره با بودجه ۷۰۰ هزار تومان',
  'اقلام ضروری شوینده و بهداشتی خونه زیر ۸۰۰ هزار تومان',
];

function loadSavedAiChat(storageKey: string): AiAssistantChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? pruneAiChatHistory(parsed as AiAssistantChatMessage[]) : [];
  } catch {
    return [];
  }
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  products,
  cartUnits,
  userPhone,
  aiDailyLimitHint,
  onBack,
  onOpenCart,
  onOpenProduct,
  onAddSuggestedItemsToCart,
}) => {
  const storageKey = useMemo(() => buildAiChatStorageKey(userPhone), [userPhone]);
  const [messages, setMessages] = useState<AiAssistantChatMessage[]>(() =>
    loadSavedAiChat(buildAiChatStorageKey(userPhone))
  );
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [addedMessageId, setAddedMessageId] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [quota, setQuota] = useState<{
    dailyLimit: number;
    usedToday: number;
    remainingDailyQuota: number;
  } | null>(() =>
    typeof aiDailyLimitHint === 'number' && aiDailyLimitHint > 0
      ? {
          dailyLimit: aiDailyLimitHint,
          usedToday: 0,
          remainingDailyQuota: aiDailyLimitHint,
        }
      : null
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastStorageKeyRef = useRef<string>(storageKey);

  const { isListening, voiceError, startListening, stopListening } = useVoiceSearch(
    (spokenText) => {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${spokenText}` : spokenText));
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  );

  const inStockCount = useMemo(
    () => products.filter((p) => p && p.inStock && p.price > 0).length,
    [products]
  );

  // Reload conversation when active user account changes
  useEffect(() => {
    if (lastStorageKeyRef.current !== storageKey) {
      lastStorageKeyRef.current = storageKey;
      setMessages(rehydrateAiChatMessages(loadSavedAiChat(storageKey), products));
    }
  }, [storageKey, products]);

  // Rehydrate saved product snapshots once catalog finishes loading
  useEffect(() => {
    if (products.length === 0) return;
    setMessages((prev) => (prev.length > 0 ? rehydrateAiChatMessages(prev, products) : prev));
  }, [products.length]);

  // Persist conversation history per user
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const pruned = pruneAiChatHistory(messages, 40);
      if (pruned.length === 0) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(pruned));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  // Fetch real daily usage quota from backend on mount / account change
  useEffect(() => {
    let active = true;
    void getAiAssistantStatus().then((st) => {
      if (!active) return;
      if (typeof st.dailyLimit === 'number' && st.dailyLimit > 0) {
        const used = typeof st.usedToday === 'number' ? Math.max(0, st.usedToday) : 0;
        const remaining =
          typeof st.remainingDailyQuota === 'number'
            ? Math.max(0, st.remainingDailyQuota)
            : Math.max(0, st.dailyLimit - used);
        setQuota({
          dailyLimit: st.dailyLimit,
          usedToday: used,
          remainingDailyQuota: remaining,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  // Auto-grow composer textarea cleanly while staying readable
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(176, Math.max(82, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [input]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

  const applyQuotaFromResponse = (res: {
    dailyLimit?: number;
    usedToday?: number;
    remainingDailyQuota?: number;
  }) => {
    if (
      typeof res.dailyLimit === 'number' &&
      res.dailyLimit > 0 &&
      typeof res.remainingDailyQuota === 'number'
    ) {
      const used =
        typeof res.usedToday === 'number'
          ? Math.max(0, res.usedToday)
          : Math.max(0, res.dailyLimit - res.remainingDailyQuota);
      setQuota({
        dailyLimit: res.dailyLimit,
        usedToday: used,
        remainingDailyQuota: Math.max(0, res.remainingDailyQuota),
      });
    } else if (typeof res.remainingDailyQuota === 'number') {
      setQuota((prev) => {
        const limit = prev?.dailyLimit ?? aiDailyLimitHint ?? Math.max(1, res.remainingDailyQuota || 1);
        return {
          dailyLimit: limit,
          usedToday: Math.max(0, limit - res.remainingDailyQuota!),
          remainingDailyQuota: Math.max(0, res.remainingDailyQuota!),
        };
      });
    }
  };

  const isQuotaExhausted = quota !== null && quota.remainingDailyQuota <= 0;

  const handleClearHistory = () => {
    setMessages([]);
    setAddedMessageId(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }
    }
  };

  const recalcMessageTotals = (msg: AiAssistantChatMessage, nextItems: AiAssistantSuggestedItem[]): AiAssistantChatMessage => {
    const totalPrice = nextItems.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
    const budget = msg.budgetToman || 0;
    return {
      ...msg,
      items: nextItems,
      totalPrice,
      overBudget: budget > 0 && totalPrice > budget,
    };
  };

  const handleSend = async (overrideText?: string) => {
    const clean = (overrideText ?? input).trim();
    if (clean.length < 2 || isSending || isQuotaExhausted) return;
    if (isListening) stopListening();

    const userMsg: AiAssistantChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const historyPayload = nextHistory
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await askZebiloAiAssistant({
        message: clean,
        history: historyPayload,
        catalog: products,
      });

      applyQuotaFromResponse(res);

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            content:
              res.message ||
              'الان نتونستم به سرویس دستیار هوشمند وصل بشم. لطفاً چند لحظه دیگه دوباره امتحان کن.',
            isError: true,
            createdAt: Date.now(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply || 'سبد پیشنهادی بر اساس کالاهای موجود آماده شد.',
          budgetToman: res.budgetToman,
          totalPrice: res.totalPrice,
          overBudget: res.overBudget,
          items: Array.isArray(res.items) ? res.items : [],
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleItemQtyDelta = (msgId: string, productId: number, delta: number) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== msgId || !msg.items) return msg;
        const nextItems = msg.items
          .map((it) => {
            if (it.product.id !== productId) return it;
            const maxQty =
              typeof it.product.stockQuantity === 'number' && it.product.stockQuantity > 0
                ? Math.min(20, it.product.stockQuantity)
                : 20;
            const nextQty = Math.min(maxQty, it.quantity + delta);
            if (nextQty <= 0) return null;
            return {
              ...it,
              quantity: nextQty,
              lineTotal: it.unitPrice * nextQty,
            };
          })
          .filter((it): it is AiAssistantSuggestedItem => it !== null);
        return recalcMessageTotals(msg, nextItems);
      })
    );
  };

  const handleRemoveItem = (msgId: string, productId: number) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== msgId || !msg.items) return msg;
        return recalcMessageTotals(
          msg,
          msg.items.filter((it) => it.product.id !== productId)
        );
      })
    );
  };

  const handleSwapCheaper = (msgId: string, productId: number) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== msgId || !msg.items) return msg;
        const usedIds = new Set(msg.items.map((it) => it.product.id));
        const nextItems = msg.items.map((it) => {
          if (it.product.id !== productId || !it.cheaperAlternative) return it;
          const swapped = it.cheaperAlternative;
          if (!swapped.inStock) return it;
          usedIds.delete(productId);
          usedIds.add(swapped.id);
          const nextCheaper = findCheaperInStockAlternative(swapped, products, usedIds);
          return {
            ...it,
            product: swapped,
            unitPrice: Math.round(swapped.price),
            lineTotal: Math.round(swapped.price) * it.quantity,
            reason: 'جایگزین اقتصادی‌تر در همان دسته',
            cheaperAlternative: nextCheaper,
          };
        });
        return recalcMessageTotals(msg, nextItems);
      })
    );
  };

  const handleAddAll = (msg: AiAssistantChatMessage) => {
    if (!msg.items || msg.items.length === 0) return;
    onAddSuggestedItemsToCart(
      msg.items.map((it) => ({ product: it.product, quantity: it.quantity }))
    );
    setAddedMessageId(msg.id);
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyMessage = async (msg: AiAssistantChatMessage) => {
    const text = String(msg.content || '').trim();
    if (!text) return;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedMessageId(msg.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMessageId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    }
  };

  return (
    <div
      data-testid="ai-assistant-view"
      className="min-h-[calc(100vh-80px)] flex flex-col bg-[#F7FAF8] pb-40"
    >
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-100">
        <div className="px-3 sm:px-4 h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="بازگشت"
            className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 transition shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <div className="min-w-0 text-center">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0F7B33]" />
              <span>دستیار خرید هوشمند</span>
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              بر اساس {toPersianDigits(inStockCount)} کالای موجود فروشگاه
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                data-testid="ai-assistant-clear-history"
                onClick={handleClearHistory}
                aria-label="پاک‌کردن تاریخچه و گفتگوی جدید"
                title="شروع گفتگوی جدید"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-red-50 hover:text-red-600 transition shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
          </div>
        </div>

        {quota && (
          <div
            data-testid="ai-assistant-quota-bar"
            className={`px-3 sm:px-4 py-1.5 border-t flex items-center justify-between text-[11px] font-bold ${
              isQuotaExhausted
                ? 'bg-red-50 border-red-100 text-red-700'
                : quota.remainingDailyQuota <= 2
                  ? 'bg-amber-50 border-amber-100 text-amber-800'
                  : 'bg-[#F3FAF5] border-[#DCEEE0] text-[#11642B]'
            }`}
          >
            <span>
              {isQuotaExhausted
                ? `سقف روزانه (${toPersianDigits(quota.dailyLimit)} پیام) به پایان رسید — فردا دوباره امتحان کنید`
                : `سهمیه امروز: ${toPersianDigits(quota.remainingDailyQuota)} از ${toPersianDigits(quota.dailyLimit)} پیام باقی‌مانده`}
            </span>
            <span className="text-[10px] opacity-80">
              مصرف‌شده: {toPersianDigits(quota.usedToday)}
            </span>
          </div>
        )}
      </header>

      {/* Messages Area */}
      <div className="flex-1 px-3 sm:px-4 py-4 space-y-4 max-w-2xl w-full mx-auto">
        {messages.length === 0 && (
          <div className="space-y-4 pt-2">
            <div className="rounded-3xl bg-white border border-[#D8EBDD] p-4 sm:p-5 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    سلام! چطور سبد خریدت رو بچینم؟
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-5">
                    بودجه، تعداد نفرات یا هر چیزی که لازم داری رو بنویس یا با میکروفون بگو؛ من از بین کالاهای موجود سبدت رو آماده می‌کنم.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-500 px-1">نمونه درخواست‌های آماده:</p>
              <div className="grid gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending || isQuotaExhausted}
                    onClick={() => void handleSend(prompt)}
                    className="w-full text-right rounded-2xl bg-white border border-slate-200/80 px-3.5 py-3 text-xs sm:text-[13px] font-medium text-slate-700 hover:border-[#0F7B33] hover:bg-[#F3FAF5] active:scale-[0.99] disabled:opacity-50 transition flex items-center justify-between gap-2"
                  >
                    <span>{prompt}</span>
                    <ArrowDownLeft className="w-4 h-4 text-[#0F7B33] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
          >
            {msg.role === 'user' ? (
              <>
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0F7B33] text-white px-3.5 py-2.5 text-xs sm:text-[13px] leading-6 shadow-2xs select-text selection:bg-white selection:text-[#0B3D1B]">
                  {msg.content}
                </div>
                <button
                  type="button"
                  data-testid="ai-copy-message-btn"
                  onClick={() => void handleCopyMessage(msg)}
                  aria-label="کپی پیام"
                  className="mt-1 px-2 py-0.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-[#0F7B33] hover:bg-[#EFF7F1] inline-flex items-center gap-1 transition"
                >
                  {copiedMessageId === msg.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0F7B33]" />
                      <span className="text-[#0F7B33]">کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>کپی</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <div className="w-full max-w-full space-y-2.5">
                <div>
                  <div
                    className={`rounded-2xl rounded-tl-sm px-3.5 py-3 text-xs sm:text-[13px] leading-6 border shadow-2xs select-text ${
                      msg.isError
                        ? 'bg-red-50 border-red-200 text-red-800 selection:bg-red-700 selection:text-white'
                        : 'bg-white border-slate-200/80 text-slate-800'
                    }`}
                  >
                    {msg.content}
                  </div>
                  <div className="mt-1 flex justify-end">
                    <button
                      type="button"
                      data-testid="ai-copy-message-btn"
                      onClick={() => void handleCopyMessage(msg)}
                      aria-label="کپی پیام"
                      className="px-2 py-0.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-[#0F7B33] hover:bg-[#EFF7F1] inline-flex items-center gap-1 transition"
                    >
                      {copiedMessageId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F7B33]" />
                          <span className="text-[#0F7B33]">کپی شد</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>کپی</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {msg.items && msg.items.length > 0 && (
                  <div
                    data-testid="ai-suggested-cart-card"
                    className="rounded-3xl bg-white border border-[#CFE6D5] overflow-hidden shadow-xs"
                  >
                    {/* Card Header */}
                    <div className="bg-[#EFF7F1] px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#D8EBDD]">
                      <div className="flex items-center gap-2">
                        <ShoppingBasket className="w-4 h-4 text-[#0F7B33]" />
                        <span className="text-xs sm:text-sm font-extrabold text-[#114222]">
                          سبد پیشنهادی ({toPersianDigits(msg.items.length)} قلم)
                        </span>
                      </div>

                      {typeof msg.budgetToman === 'number' && msg.budgetToman > 0 && (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                            msg.overBudget
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-white text-[#0F7B33] border border-[#CBE4D1]'
                          }`}
                        >
                          {msg.overBudget
                            ? `بالاتر از بودجه ${formatToman(msg.budgetToman)}`
                            : `در محدوده بودجه ${formatToman(msg.budgetToman)}`}
                        </span>
                      )}
                    </div>

                    {/* Items List */}
                    <div className="divide-y divide-slate-100">
                      {msg.items.map((item) => {
                        const cheaper = item.cheaperAlternative;
                        const saving = cheaper ? item.unitPrice - Math.round(cheaper.price) : 0;
                        return (
                          <div key={item.product.id} className="p-3 space-y-2">
                            <div className="flex items-start gap-2.5">
                              <button
                                type="button"
                                onClick={() => onOpenProduct(item.product)}
                                className="w-14 h-14 rounded-2xl bg-[#FAFDFB] border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center"
                              >
                                <ProductVisual
                                  image={item.product.image}
                                  visualKey={item.product.visualKey}
                                  name={item.product.name}
                                />
                              </button>

                              <div className="flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onOpenProduct(item.product)}
                                  className="text-right text-xs sm:text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2"
                                >
                                  {item.product.name}
                                </button>
                                {item.reason && (
                                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                    {item.reason}
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveItem(msg.id, item.product.id)}
                                aria-label="حذف از پیشنهاد"
                                className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <div className="flex items-center gap-1.5">
                                <div className="inline-flex items-center gap-1 rounded-xl border border-[#CDE4D3] bg-[#F6FBF7] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleItemQtyDelta(msg.id, item.product.id, 1)}
                                    className="w-7 h-7 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center shadow-2xs"
                                    aria-label="افزایش تعداد"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="min-w-[24px] text-center text-xs font-extrabold text-slate-900">
                                    {toPersianDigits(item.quantity)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleItemQtyDelta(msg.id, item.product.id, -1)}
                                    className="w-7 h-7 rounded-lg bg-white text-slate-600 flex items-center justify-center shadow-2xs"
                                    aria-label="کاهش تعداد"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {cheaper && saving > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleSwapCheaper(msg.id, item.product.id)}
                                    className="text-[11px] font-bold text-[#0F7B33] bg-[#EFF7F1] border border-[#CBE4D1] px-2.5 py-1.5 rounded-xl hover:bg-[#E1F2E5] transition"
                                  >
                                    جایگزین ارزان‌تر ({formatToman(saving)} کمتر)
                                  </button>
                                )}
                              </div>

                              <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 whitespace-nowrap">
                                {formatToman(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Footer Total + CTA */}
                    <div className="bg-slate-50/80 border-t border-slate-100 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-bold text-slate-600">جمع کل سبد پیشنهادی</span>
                        <span className="font-extrabold text-[#0F7B33]">
                          {formatToman(msg.totalPrice || 0)}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid="ai-add-all-to-cart-btn"
                        onClick={() => handleAddAll(msg)}
                        className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#0A5F26] active:scale-[0.99] transition"
                      >
                        <ShoppingBasket className="w-4 h-4" />
                        <span>
                          {addedMessageId === msg.id
                            ? 'به سبد اضافه شد · مشاهده سبد'
                            : 'افزودن همه به سبد و ادامه خرید'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {isSending && (
          <div className="flex items-end">
            <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200/80 px-4 py-3 text-xs text-slate-600 inline-flex items-center gap-2 shadow-2xs">
              <Loader2 className="w-4 h-4 text-[#0F7B33] animate-spin" />
              <span>در حال بررسی کالاهای موجود و چیدن بهترین سبد...</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Bottom Sticky Composer — Taller multi-line box with Mic & Send stacked on one side */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-3 sm:px-4 py-2.5">
        <div className="max-w-2xl mx-auto space-y-1.5">
          {voiceError && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
              {voiceError}
            </p>
          )}
          <div className="flex items-stretch gap-2">
            <textarea
              ref={inputRef}
              data-testid="ai-assistant-input"
              rows={3}
              disabled={isQuotaExhausted}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                isQuotaExhausted
                  ? 'سقف استفاده روزانه شما به پایان رسیده است...'
                  : 'مثلاً: خرید یک هفته برای ۴ نفر با بودجه ۲ میلیون...'
              }
              className="flex-1 min-h-[82px] max-h-44 rounded-2xl bg-slate-100 border border-slate-200/80 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7B33] focus:bg-white resize-none leading-6 disabled:opacity-60"
            />

            <div className="flex flex-col justify-between gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="ai-assistant-send-btn"
                disabled={isSending || isQuotaExhausted || input.trim().length < 2}
                onClick={() => void handleSend()}
                aria-label="ارسال درخواست"
                className="w-11 flex-1 min-h-[38px] rounded-2xl bg-[#0F7B33] text-white flex items-center justify-center hover:bg-[#0A5F26] disabled:opacity-40 transition"
              >
                {isSending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                data-testid="ai-assistant-mic-btn"
                disabled={isQuotaExhausted}
                onClick={() => (isListening ? stopListening() : startListening())}
                aria-label={isListening ? 'توقف ضبط صدا' : 'گفتن درخواست با صدا'}
                className={`w-11 flex-1 min-h-[38px] rounded-2xl flex items-center justify-center transition disabled:opacity-40 ${
                  isListening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-[#EFF7F1] text-[#0F7B33] border border-[#CFE6D5] hover:bg-[#E1F2E5]'
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
