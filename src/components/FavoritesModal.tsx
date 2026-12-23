import React, { useMemo, useState } from 'react';
import { CheckCircle2, Heart, Minus, Plus, ShoppingBasket, X } from 'lucide-react';
import {
  buildFavoritesBulkAddPlan,
  formatToman,
  sortProductsInStockFirst,
  toPersianDigits,
  type AppProduct,
} from '../lib/storeLogic';
import { ProductVisual } from './ZabiloVisuals';

interface FavoritesModalProps {
  open: boolean;
  favoriteProducts: AppProduct[];
  cartQuantities: Record<number, number>;
  onClose: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onToggleFavorite: (productId: number) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onBulkAddToCart?: (productsToAdd: AppProduct[]) => void;
}

export const FavoritesModal: React.FC<FavoritesModalProps> = ({
  open,
  favoriteProducts,
  cartQuantities,
  onClose,
  onOpenProduct,
  onToggleFavorite,
  onUpdateCartQty,
  onBulkAddToCart,
}) => {
  const [bulkStatus, setBulkStatus] = useState('');

  const sortedFavorites = useMemo(
    () => sortProductsInStockFirst(favoriteProducts),
    [favoriteProducts]
  );

  const bulkPlan = useMemo(
    () => buildFavoritesBulkAddPlan(sortedFavorites, cartQuantities),
    [sortedFavorites, cartQuantities]
  );

  if (!open) return null;

  const handleBulkAdd = () => {
    if (bulkPlan.addableProducts.length === 0) {
      if (bulkPlan.skippedOutOfStockNames.length > 0 && bulkPlan.alreadyInCartCount === 0) {
        setBulkStatus('کالاهای موجود در لیست علاقه‌مندی‌ها در حال حاضر ناموجود هستند.');
      } else {
        setBulkStatus('همه کالاهای موجود این لیست همین حالا در سبد خرید شما هستند.');
      }
      return;
    }

    if (onBulkAddToCart) {
      onBulkAddToCart(bulkPlan.addableProducts);
    } else {
      for (const prod of bulkPlan.addableProducts) {
        onUpdateCartQty(prod, 1);
      }
    }

    const addedCount = bulkPlan.addableProducts.length;
    if (bulkPlan.skippedOutOfStockNames.length > 0) {
      setBulkStatus(
        `${toPersianDigits(addedCount)} کالا به سبد اضافه شد (${toPersianDigits(bulkPlan.skippedOutOfStockNames.length)} مورد ناموجود نادیده گرفته شد).`
      );
    } else {
      setBulkStatus(`${toPersianDigits(addedCount)} کالای موجود به سبد خرید اضافه شد.`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="علاقه‌مندی‌های من"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
            <h2 className="text-base font-extrabold text-slate-900">
              علاقه‌مندی‌های من ({toPersianDigits(favoriteProducts.length)})
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره علاقه‌مندی‌ها"
            onClick={() => {
              setBulkStatus('');
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {favoriteProducts.length > 0 && (
          <div className="space-y-2 shrink-0">
            <button
              type="button"
              data-testid="favorites-bulk-add-button"
              onClick={handleBulkAdd}
              disabled={bulkPlan.addableProducts.length === 0 && bulkPlan.alreadyInCartCount === 0}
              className="w-full h-10 rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] text-[#0F7B33] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#E1F1E5] disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 transition"
            >
              <ShoppingBasket className="w-4 h-4" />
              <span>
                {bulkPlan.addableProducts.length > 0
                  ? `افزودن همه موجودها به سبد (${toPersianDigits(bulkPlan.addableProducts.length)} کالا)`
                  : 'افزودن همه موجودها به سبد'}
              </span>
            </button>
            {bulkStatus && (
              <div
                role="status"
                className="rounded-xl bg-[#EBF7EE] border border-[#CBE5D2] px-3 py-2 text-[11px] font-semibold text-[#114222] flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B33] shrink-0" />
                <span>{bulkStatus}</span>
              </div>
            )}
          </div>
        )}

        <div className="overflow-y-auto space-y-2.5 flex-1">
          {favoriteProducts.length === 0 ? (
            <div className="rounded-2xl bg-[#F7FBF8] border border-[#E3EDE6] p-6 text-center space-y-2">
              <Heart className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                هنوز محصولی به علاقه‌مندی‌ها اضافه نشده است
              </p>
              <p className="text-xs text-slate-500 leading-5">
                روی آیکن قلب کنار هر محصول بزنید تا برای خریدهای بعدی اینجا ذخیره شود.
              </p>
            </div>
          ) : (
            sortedFavorites.map((product) => {
              const qty = cartQuantities[product.id] || 0;
              return (
                <div
                  key={product.id}
                  className="rounded-2xl border border-slate-200/80 p-3 flex items-center justify-between gap-3 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBulkStatus('');
                      onClose();
                      onOpenProduct(product);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-right"
                  >
                    <div className="w-16 h-16 rounded-xl bg-[#FAFDFB] border border-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                      <ProductVisual
                        image={product.image}
                        visualKey={product.visualKey}
                        name={product.name}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {product.name}
                      </p>
                      {product.subtitle && (
                        <p className="text-xs text-slate-500 truncate">{product.subtitle}</p>
                      )}
                      {product.inStock ? (
                        <p className="text-xs font-extrabold text-[#0F7B33] tabular-nums">
                          {formatToman(product.price)}
                        </p>
                      ) : (
                        <p className="text-xs font-extrabold text-rose-600">ناموجود</p>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(product.id)}
                      aria-label={`حذف ${product.name} از علاقه‌مندی‌ها`}
                      className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center hover:bg-rose-100 transition"
                    >
                      <Heart className="w-4 h-4 fill-rose-500" />
                    </button>

                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={!product.inStock}
                        onClick={() => onUpdateCartQty(product, 1)}
                        className="h-8 px-2.5 rounded-xl bg-[#0F7B33] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#0A5F26] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        <ShoppingBasket className="w-3.5 h-3.5" />
                        <span>{product.inStock ? 'افزودن' : 'ناموجود'}</span>
                      </button>
                    ) : (
                      <div className="h-8 px-1 rounded-xl bg-[#EFF7F1] border border-[#CBE5D2] flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!product.inStock}
                          onClick={() => onUpdateCartQty(product, 1)}
                          aria-label={`افزایش ${product.name}`}
                          className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                          {toPersianDigits(qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(product, -1)}
                          aria-label={`کاهش ${product.name}`}
                          className="w-6 h-6 rounded-lg bg-white text-[#0F7B33] flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setBulkStatus('');
            onClose();
          }}
          className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold shrink-0"
        >
          بستن
        </button>
      </div>
    </div>
  );
};
