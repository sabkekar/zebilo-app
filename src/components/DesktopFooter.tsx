import React from 'react';
import { Headphones, Phone, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import type { ActiveAppRoute } from '../lib/storeLogic';

interface DesktopFooterProps {
  supportPhone?: string;
  loyaltyEnabled?: boolean;
  onNavigate: (route: ActiveAppRoute) => void;
  onOpenSearch: () => void;
}

export const DesktopFooter: React.FC<DesktopFooterProps> = ({
  supportPhone,
  loyaltyEnabled = false,
  onNavigate,
  onOpenSearch,
}) => {
  const cleanPhone = (supportPhone || '').trim();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="hidden md:block mt-12 border-t border-[#DFECE3] bg-white text-slate-700">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 space-y-8">
        {/* Top Trust Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-8 border-b border-slate-100">
          {[
            {
              icon: Truck,
              title: 'ارسال سریع درب منزل',
              desc: 'تحویل منظم و سریع در محدوده شهری',
            },
            {
              icon: Sparkles,
              title: 'تضمین تازگی و اصالت',
              desc: 'انتخاب و بسته‌بندی بهداشتی کالاها',
            },
            {
              icon: ShieldCheck,
              title: 'پرداخت امن اینترنتی',
              desc: 'اتصال مستقیم به درگاه‌های معتبر بانکی',
            },
            {
              icon: Headphones,
              title: 'پشتیبانی پاسخگو',
              desc: cleanPhone ? `تماس: ${cleanPhone}` : 'همراهی تا تحویل کامل سفارش',
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
                <item.icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-500 mt-0.5 leading-5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Main Footer Columns */}
        <div className="grid grid-cols-12 gap-8 items-start">
          <div className="col-span-12 lg:col-span-5 space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="text-2xl font-black tracking-tight text-[#0F7B33] whitespace-nowrap"
            >
              زبیلو
            </button>
            <p className="text-sm text-slate-600 leading-7 max-w-md">
              فروشگاه اینترنتی زبیلو برای خرید آسان، تازه و سریع اقلام روزمره منزل،
              همراه با ارسال به‌موقع و مدیریت یکپارچه سفارش‌ها در وب‌سایت و اپلیکیشن.
            </p>
            {cleanPhone && (
              <a
                href={`tel:${cleanPhone.replace(/\s+/g, '')}`}
                dir="ltr"
                className="inline-flex items-center gap-2 text-sm font-bold text-[#0F7B33] hover:underline tabular-nums pt-1"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>{cleanPhone}</span>
              </a>
            )}
          </div>

          <div className="col-span-6 lg:col-span-3 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">فروشگاه</h3>
            <ul className="space-y-2.5 text-sm text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  صفحه اصلی
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('categories')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  دسته‌بندی محصولات
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('quick-buy')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  خرید سریع
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  جستجو و تخفیف‌ها
                </button>
              </li>
            </ul>
          </div>

          <div className="col-span-6 lg:col-span-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">حساب کاربری</h3>
            <ul className="space-y-2.5 text-sm text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  پیگیری سفارش‌ها
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('cart')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  زنبیل خرید
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                >
                  پروفایل و آدرس‌ها
                </button>
              </li>
              {loyaltyEnabled && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('loyalty')}
                    className="hover:text-[#0F7B33] transition-colors whitespace-nowrap"
                  >
                    باشگاه مشتریان
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Legal Line */}
        <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {currentYear} فروشگاه اینترنتی زبیلو — تمامی حقوق محفوظ است.</p>
          <p className="whitespace-nowrap">خرید آسان، تازه و سریع</p>
        </div>
      </div>
    </footer>
  );
};
