import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { formatToman } from '../lib/storeLogic';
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
  onSelectProduct?: (productId: number) => void;
}

export const SmartRecommendationsShelf: React.FC<SmartRecommendationsShelfProps> = ({
  placement,
  productId,
  title = 'پیشنهادهای هوشمند برای شما',
  limit = 8,
  onSelectProduct,
}) => {
  const [items, setItems] = useState<RecommendedItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getCrmRecommendations(placement, productId, limit)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.enabled && Array.isArray(res.items)) {
          setItems(res.items.filter((item) => item && item.inStock));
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
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectProduct?.(item.id)}
            className="w-36 shrink-0 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:border-[#0F7B33]/50 p-2 text-right transition flex flex-col justify-between gap-2"
          >
            <div className="space-y-2">
              <div className="w-full h-24 rounded-xl bg-white overflow-hidden flex items-center justify-center border border-slate-100">
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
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
              <p className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-4">
                {item.name}
              </p>
            </div>

            <p className="text-xs font-black text-slate-900 tabular-nums pt-1">
              {formatToman(item.price)}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
};
