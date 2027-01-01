import React, { useState } from 'react';
import { ArrowRight, ChevronLeft, Mic, Search, X } from 'lucide-react';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import {
  formatToman,
  FREE_SHIPPING_THRESHOLD,
  toPersianDigits,
  type AppCategory,
} from '../lib/storeLogic';
import {
  CategoryVisual,
  DeliveryScooterGraphic,
  ZabiloBasketBadgeIcon,
} from './ZabiloVisuals';

interface CategoriesViewProps {
  categories: AppCategory[];
  cartUnits: number;
  expressBannerTitle?: string;
  expressBannerSubtitle?: string;
  freeShippingThreshold?: number;
  onBack: () => void;
  onSelectCategory: (categoryId: string) => void;
  onOpenSearch: (query: string) => void;
  onOpenCart: () => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  cartUnits,
  expressBannerTitle,
  expressBannerSubtitle,
  freeShippingThreshold = FREE_SHIPPING_THRESHOLD,
  onBack,
  onSelectCategory,
  onOpenSearch,
  onOpenCart,
}) => {
  const [query, setQuery] = useState('');
  const [showExpressModal, setShowExpressModal] = useState(false);

  const { isListening, voiceError, startListening, stopListening, clearVoiceError } =
    useVoiceSearch((spokenText) => {
      setQuery(spokenText);
      onOpenSearch(spokenText);
    });

  const nonEmptyCategories = categories.filter((c) =>
    typeof c.productCount === 'number' ? c.productCount > 0 : true
  );
  const filtered = query.trim()
    ? nonEmptyCategories.filter((c) => c.name.includes(query.trim()))
    : nonEmptyCategories;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onOpenSearch(query.trim());
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-[#0F7B33] hover:bg-[#EFF7F1]"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center">
          <h1 className="text-base sm:text-lg font-extrabold text-[#114222]">
            دسته‌بندی محصولات
          </h1>
          <p className="text-xs text-slate-500">دسته مورد نظر خود را انتخاب کنید</p>
        </div>

        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />
      </header>

      {/* Search */}
      <form onSubmit={handleSubmit} className="relative lg:max-w-xl lg:mx-auto">
        <label htmlFor="cat-search-input" className="sr-only">
          جستجو در دسته‌بندی‌ها
        </label>
        <input
          id="cat-search-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="دنبال چه محصولی هستید؟"
          className="w-full h-12 rounded-2xl bg-white border border-slate-200/90 pr-12 pl-12 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
        />
        <button
          type="submit"
          aria-label="جستجو"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl flex items-center justify-center text-[#0F7B33]"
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
          className="rounded-2xl bg-[#EBF7EE] border border-[#CBE5D2] px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[#0F7B33]"
        >
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 animate-pulse shrink-0" />
            <span>در حال شنیدن صدای شما...</span>
          </div>
          <button
            type="button"
            onClick={stopListening}
            className="text-[11px] px-2.5 py-0.5 rounded-lg bg-white border border-[#CBE5D2]"
          >
            توقف
          </button>
        </div>
      )}

      {voiceError && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-amber-800"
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

      {/* 3-Column Mobile / 4-Column Tablet / 6-Column Desktop Grid */}
      <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
        {filtered.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col items-center text-center hover:border-[#0F7B33]/50 hover:shadow-sm transition"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#F4F9F5] flex items-center justify-center mb-2 overflow-hidden">
              <CategoryVisual
                visualKey={cat.visualKey}
                image={cat.image}
                name={cat.name}
                size="md"
              />
            </div>
            <span className="text-xs sm:text-sm font-bold text-slate-900 leading-5">
              {cat.name}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {toPersianDigits(cat.productCount)} محصول
            </span>
          </button>
        ))}
      </div>

      {/* Fast Delivery Banner */}
      <div className="rounded-3xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-base font-extrabold text-[#114222]">
            {expressBannerTitle || 'ارسال سریع و مطمئن'}
          </h2>
          <p className="text-xs text-slate-600 leading-5 max-w-xs">
            {expressBannerSubtitle ||
              'سفارش خود را در سریع‌ترین زمان و با بسته‌بندی بهداشتی درب منزل دریافت کنید.'}
          </p>
          <button
            type="button"
            onClick={() => setShowExpressModal(true)}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] transition mt-1"
          >
            <span>اطلاعات بیشتر</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <DeliveryScooterGraphic />
      </div>

      {showExpressModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-xl space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              شرایط ارسال سریع زبیلو
            </h3>
            <p className="text-xs text-slate-600 leading-6">
              سفارش‌های ثبت‌شده در محدوده شهری در کمتر از ۳۰ تا ۱۲۰ دقیقه با ناوگان اختصاصی زبیلو ارسال می‌شوند. برای سبدهای بالای {formatToman(freeShippingThreshold)} ارسال کاملاً رایگان است.
            </p>
            <button
              type="button"
              onClick={() => setShowExpressModal(false)}
              className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
