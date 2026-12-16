import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Minus,
  MoreVertical,
  Plus,
  Settings,
  ShoppingBasket,
  X,
  Zap,
} from 'lucide-react';
import {
  formatToman,
  toPersianDigits,
  type AppProduct,
} from '../lib/storeLogic';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface QuickBuyViewProps {
  products: AppProduct[];
  cartQuantities: Record<number, number>;
  cartSubtotal: number;
  cartUnits: number;
  onBack: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onQuickCheckout: () => void;
  onOpenCart: () => void;
}

export const QuickBuyView: React.FC<QuickBuyViewProps> = ({
  products,
  cartQuantities,
  cartSubtotal,
  cartUnits,
  onBack,
  onOpenProduct,
  onUpdateCartQty,
  onQuickCheckout,
  onOpenCart,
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

  const effectiveFrequentIds =
    frequentIds.length > 0
      ? frequentIds
      : products.slice(0, 6).map((p) => p.id);

  const flaggedRecent = products.filter((p) => p.isRecent);
  const recentProducts = (flaggedRecent.length > 0 ? flaggedRecent : products).slice(
    0,
    4
  );
  const frequentProducts = products.filter((p) =>
    effectiveFrequentIds.includes(p.id)
  );
  const addableProducts = products.filter(
    (p) => !effectiveFrequentIds.includes(p.id)
  );

  const toggleFrequentItem = (id: number) => {
    setFrequentIds((prev) => {
      const base = prev.length > 0 ? prev : products.slice(0, 6).map((p) => p.id);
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
                  <h3 className="text-xs font-bold text-slate-900 line-clamp-1">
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
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
            محصولات پر تکرار
          </h2>
          <button
            type="button"
            onClick={() => setManageMode((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7B33]"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{manageMode ? 'اتمام ویرایش' : 'مدیریت لیست'}</span>
          </button>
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
                    <h3 className="text-sm font-bold text-slate-900 truncate">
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
