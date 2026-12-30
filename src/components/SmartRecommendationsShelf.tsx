import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import { formatToman, toPersianDigits, type AppProduct } from '../lib/storeLogic';
import { getCrmRecommendations } from '../lib/zabiloApi';

interface RecommendedItem {
  id: number;
  name: string;
  price: number;
  regularPrice: number;
  image: string;
  inStock: boolean;
  categoryIds: number[];
  reason: string;
}

interface SmartRecommendationsShelfProps {
  placement: 'home' | 'product' | 'cart' | 'loyalty' | 'notifications';
  productId?: number;
  title?: string;
  limit?: number;
  products?: AppProduct[];
  cartQuantities?: Record<number, number>;
  onChangeCartQty?: (product: AppProduct, delta: number) => void;
  onSelectProduct?: (productId: number) => void;
  onOpenProduct?: (product: AppProduct) => void;
}

function resolveRecommendedProduct(
  item: RecommendedItem,
  catalogProducts?: AppProduct[]
): AppProduct {
  const matched = catalogProducts?.find(
    (p) => p.id === item.id || p.wpProductId === item.id
  );
  if (matched) return matched;

  const hasDiscount = item.regularPrice > item.price && item.price > 0;
  const discountPercent = hasDiscount
    ? Math.round(((item.regularPrice - item.price) / item.regularPrice) * 100)
    : undefined;
  const firstCat = item.categoryIds?.[0] ? String(item.categoryIds[0]) : 'canned';

  return {
    id: item.id,
    wpProductId: item.id,
    name: item.name,
    subtitle: item.reason || '',
    categoryId: firstCat,
    categoryName: '',
    categoryIds: (item.categoryIds || []).map(String),
    price: item.price,
    originalPrice: hasDiscount ? item.regularPrice : undefined,
    discountPercent,
    rating: 4.5,
    reviewCount: 0,
    salesCount: 0,
    inStock: item.inStock,
    stockQuantity: item.inStock ? 99 : 0,
    image: item.image || undefined,
    thumbnail: item.image || undefined,
    visualKey: 'canned',
    description: '',
    specs: {
      brand: '',
      productType: '',
      weight: '',
      origin: '',
      expiry: '',
      storage: '',
    },
  };
}

export const SmartRecommendationsShelf: React.FC<SmartRecommendationsShelfProps> = ({
  placement,
  productId,
  title = 'پیشنهادهای هوشمند برای شما',
  limit = 8,
  products,
  cartQuantities,
  onChangeCartQty,
  onSelectProduct,
  onOpenProduct,
}) => {
  const [items, setItems] = useState<RecommendedItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getCrmRecommendations(placement, productId, limit)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.enabled && Array.isArray(res.items)) {
          setItems(res.items.filter((item) => item && item.inStock && item.price > 0));
        } else {
          setItems([]);
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [placement, productId, limit]);

  if (!loaded || items.length === 0) {
    return null;
  }

  return (
    <section
      dir="rtl"
      data-testid={`crm-rec-shelf-${placement}`}
      className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-extrabold text-slate-900 truncate">{title}</h2>
        </div>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {items.map((item) => {
          const resolvedProduct = resolveRecommendedProduct(item, products);
          const qty =
            cartQuantities?.[resolvedProduct.id] ?? cartQuantities?.[item.id] ?? 0;
          const canAdd = Boolean(onChangeCartQty && resolvedProduct.inStock && resolvedProduct.price > 0);
          const hasDiscount = item.regularPrice > item.price && item.price > 0;

          return (
            <div
              key={item.id}
              data-testid={`crm-rec-card-${item.id}`}
              className="w-40 shrink-0 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:border-[#0F7B33]/50 p-2 text-right transition flex flex-col justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => {
                  if (onOpenProduct) {
                    onOpenProduct(resolvedProduct);
                  } else {
                    onSelectProduct?.(item.id);
                  }
                }}
                className="space-y-2 text-right w-full"
              >
                <div className="w-full h-24 rounded-xl bg-white overflow-hidden flex items-center justify-center border border-slate-100">
                  {resolvedProduct.thumbnail || resolvedProduct.image || item.image ? (
                    <img
                      src={resolvedProduct.thumbnail || resolvedProduct.image || item.image}
                      alt={resolvedProduct.name}
                      loading="lazy"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <Sparkles className="w-6 h-6 text-slate-300" />
                  )}
                </div>
                {item.reason && (
                  <p className="text-[10px] font-bold text-[#0F7B33] bg-[#EFF7F1] rounded-lg px-2 py-0.5 line-clamp-1">
                    {item.reason}
                  </p>
                )}
                <p className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-4 min-h-[32px]">
                  {resolvedProduct.name}
                </p>
              </button>

              <div className="space-y-1.5 pt-1">
                <div className="flex flex-col">
                  {hasDiscount && (
                    <span className="text-[10px] text-slate-400 line-through tabular-nums">
                      {formatToman(item.regularPrice)}
                    </span>
                  )}
                  <p className="text-xs font-black text-slate-900 tabular-nums">
                    {formatToman(resolvedProduct.price)}
                  </p>
                </div>

                {canAdd && onChangeCartQty && (
                  qty > 0 ? (
                    <div
                      className="flex items-center justify-between gap-1 rounded-xl bg-[#EFF7F1] border border-emerald-200 px-1 py-1"
                      data-testid={`crm-rec-stepper-${item.id}`}
                    >
                      <button
                        type="button"
                        aria-label={`افزایش تعداد ${resolvedProduct.name}`}
                        data-testid={`crm-rec-inc-${item.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeCartQty(resolvedProduct, 1);
                        }}
                        className="w-7 h-7 rounded-lg bg-[#0F7B33] hover:bg-[#0C662A] text-white flex items-center justify-center transition active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className="text-xs font-black text-[#0F7B33] tabular-nums min-w-[20px] text-center"
                        data-testid={`crm-rec-qty-${item.id}`}
                      >
                        {toPersianDigits(qty)}
                      </span>
                      <button
                        type="button"
                        aria-label={qty === 1 ? `حذف ${resolvedProduct.name} از سبد` : `کاهش تعداد ${resolvedProduct.name}`}
                        data-testid={`crm-rec-dec-${item.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeCartQty(resolvedProduct, -1);
                        }}
                        className="w-7 h-7 rounded-lg bg-white border border-emerald-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center transition active:scale-95"
                      >
                        {qty === 1 ? (
                          <Trash2 className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid={`crm-rec-add-${item.id}`}
                      aria-label={`افزودن ${resolvedProduct.name} به سبد خرید`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onChangeCartQty(resolvedProduct, 1);
                      }}
                      className="w-full h-8 rounded-xl bg-[#0F7B33] hover:bg-[#0C662A] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 transition active:scale-95"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>افزودن به سبد</span>
                    </button>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
