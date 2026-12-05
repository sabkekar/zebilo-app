import React, { useState } from 'react';
import {
  Bell,
  Box,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Download,
  Headphones,
  Heart,
  Info,
  LogOut,
  MapPin,
  Pencil,
  Server,
  Settings,
  ShoppingBasket,
  Smartphone,
  Tag,
  Truck,
  User,
  UserPlus,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AndroidApkModal } from './AndroidApkModal';
import {
  formatIranPhoneDisplay,
  toPersianDigits,
  type AppOrder,
  type OrderStatus,
} from '../lib/storeLogic';
import { UserAvatarGraphic, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface ProfileViewProps {
  userName: string;
  userPhone: string;
  orders: AppOrder[];
  favoritesCount: number;
  addressesCount: number;
  couponsCount: number;
  cartUnits: number;
  catalogSource: 'wordpress' | 'demo' | 'demo-fallback';
  onOpenCart: () => void;
  onOpenOrdersWithFilter: (status: OrderStatus | 'all') => void;
  onOpenWpSettings: () => void;
  onOpenNotifications: () => void;
  onUpdateUserName: (newName: string) => void;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userName,
  userPhone,
  orders,
  favoritesCount,
  addressesCount,
  couponsCount,
  cartUnits,
  catalogSource,
  onOpenCart,
  onOpenOrdersWithFilter,
  onOpenWpSettings,
  onOpenNotifications,
  onUpdateUserName,
  onLogout,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userName);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [apkModalOpen, setApkModalOpen] = useState(false);

  const processingCount = orders.filter((o) => o.status === 'processing').length;
  const shippingCount = orders.filter((o) => o.status === 'shipping').length;
  const completedCount = orders.filter((o) => o.status === 'completed').length;
  const cancelledOrPending = orders.filter((o) => o.status === 'cancelled').length;

  const firstName = userName.split(' ')[0] || 'احمد';

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameDraft.trim()) {
      onUpdateUserName(nameDraft.trim());
    }
    setEditingName(false);
  };

  const handleInvite = async () => {
    const shareText = 'خرید سریع سوپرمارکتی با اپلیکیشن زبیلو! کد تخفیف WELCOME10';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'زبیلو', text: shareText });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setInviteCopied(true);
        window.setTimeout(() => setInviteCopied(false), 2000);
      }
    } catch {
      // Ignore cancel
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3">
        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="اعلان‌ها"
            className="relative min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-slate-700"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#0F7B33]" />
          </button>
          <button
            type="button"
            onClick={onOpenWpSettings}
            aria-label="تنظیمات اتصال وردپرس"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-[#0F7B33]"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Profile Hero Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            {editingName ? (
              <form onSubmit={handleSaveName} className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="h-9 rounded-xl border border-[#0F7B33] px-2.5 text-sm font-bold"
                />
                <button
                  type="submit"
                  className="px-3 h-9 rounded-xl bg-[#0F7B33] text-white text-xs font-bold"
                >
                  ذخیره
                </button>
              </form>
            ) : (
              <h1 className="text-xl font-extrabold text-slate-900">
                سلام {firstName}
              </h1>
            )}
            <p className="text-xs text-slate-500">خوش اومدی به زبیلو</p>
            <span
              dir="ltr"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F9F5] text-xs font-bold text-slate-700 tabular-nums"
            >
              {formatIranPhoneDisplay(userPhone)}
            </span>
          </div>

          <div className="relative">
            <UserAvatarGraphic size="lg" />
            <button
              type="button"
              onClick={() => setEditingName((v) => !v)}
              aria-label="ویرایش نام پروفایل"
              className="absolute bottom-0 left-0 w-7 h-7 rounded-full bg-[#0F7B33] text-white border-2 border-white flex items-center justify-center"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Stats Row */}
        <div className="grid grid-cols-4 divide-x divide-x-reverse divide-slate-100 pt-3 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={() => onOpenOrdersWithFilter('all')}
            className="space-y-1 hover:opacity-80"
          >
            <ShoppingBasket className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(orders.length)}
            </p>
            <p className="text-[11px] text-slate-500">سفارش‌ها</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setInfoModal({
                title: 'علاقه‌مندی‌های شما',
                body: `شما ${toPersianDigits(favoritesCount)} محصول را به عنوان علاقه‌مندی ذخیره کرده‌اید.`,
              })
            }
            className="space-y-1 hover:opacity-80"
          >
            <Heart className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(favoritesCount)}
            </p>
            <p className="text-[11px] text-slate-500">علاقه‌مندی‌ها</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setInfoModal({
                title: 'آدرس‌های ثبت‌شده',
                body: `تعداد ${toPersianDigits(addressesCount)} آدرس تحویل در حساب شما ثبت شده است. در مرحله تسویه حساب می‌توانید آدرس جدید اضافه کنید.`,
              })
            }
            className="space-y-1 hover:opacity-80"
          >
            <MapPin className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(addressesCount)}
            </p>
            <p className="text-[11px] text-slate-500">آدرس‌ها</p>
          </button>

          <button
            type="button"
            onClick={() =>
              setInfoModal({
                title: 'کدهای تخفیف فعال',
                body: 'کدهای فعال: ZABILO20 (۲۰ هزار تومان تخفیف)، WELCOME10 (۱۰٪ تخفیف)، FREESHIP (ارسال رایگان).',
              })
            }
            className="space-y-1 hover:opacity-80"
          >
            <Tag className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(couponsCount)}
            </p>
            <p className="text-[11px] text-slate-500">کد تخفیف‌ها</p>
          </button>
        </div>
      </div>

      {/* My Orders Quick Status Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-extrabold text-slate-900">سفارش‌های من</span>
          <button
            type="button"
            onClick={() => onOpenOrdersWithFilter('all')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7B33]"
          >
            <span>مشاهده همه</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            {
              label: 'لغو / معلق',
              count: cancelledOrPending,
              filter: 'cancelled' as OrderStatus,
              Icon: Clock,
              bg: 'bg-amber-50 text-amber-600',
            },
            {
              label: 'در حال آماده‌سازی',
              count: processingCount,
              filter: 'processing' as OrderStatus,
              Icon: Box,
              bg: 'bg-[#EFF7F1] text-[#0F7B33]',
            },
            {
              label: 'ارسال شده',
              count: shippingCount,
              filter: 'shipping' as OrderStatus,
              Icon: Truck,
              bg: 'bg-blue-50 text-blue-600',
            },
            {
              label: 'تکمیل شده',
              count: completedCount,
              filter: 'completed' as OrderStatus,
              Icon: CheckCircle2,
              bg: 'bg-[#E9F5EC] text-[#0F7B33]',
            },
          ].map((st) => (
            <button
              key={st.label}
              type="button"
              onClick={() => onOpenOrdersWithFilter(st.filter)}
              className="space-y-1.5 py-2 rounded-2xl hover:bg-slate-50 transition"
            >
              <div
                className={`w-10 h-10 rounded-2xl mx-auto flex items-center justify-center ${st.bg}`}
              >
                <st.Icon className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                {toPersianDigits(st.count)}
              </p>
              <p className="text-[11px] text-slate-500">{st.label}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Menu List Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100">
        {/* WordPress Integration Row */}
        <button
          type="button"
          onClick={onOpenWpSettings}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7FBF8] transition"
        >
          <div className="flex items-center gap-3">
            <Server className="w-5 h-5 text-[#0F7B33]" />
            <div className="text-right">
              <p className="text-sm font-bold text-slate-900">
                اتصال به سایت وردپرسی (ووکامرس)
              </p>
              <p className="text-[11px] text-[#0F7B33]">
                {catalogSource === 'wordpress'
                  ? 'متصل — دریافت محصول و ثبت مستقیم سفارش فعال'
                  : 'تنظیم آدرس سایت و کلیدهای REST API'}
              </p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400" />
        </button>

        {/* Android APK Export Row */}
        <button
          type="button"
          onClick={() => setApkModalOpen(true)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7FBF8] transition"
        >
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[#0F7B33]" />
            <div className="text-right">
              <p className="text-sm font-bold text-slate-900">
                دریافت خروجی APK اندروید
              </p>
              <p className="text-[11px] text-slate-500">
                فایل‌های Capacitor، GitHub Actions و راهنمای ساخت .apk
              </p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400" />
        </button>

        {/* Android PWA Install Row */}
        {!isInstalled && (
          <button
            type="button"
            onClick={() => {
              if (isInstallable) {
                void install();
              } else {
                setInfoModal({
                  title: 'نصب اپلیکیشن موبایل زبیلو',
                  body: isIOS
                    ? 'در مرورگر سافاری آیفون، دکمه Share را بزنید و گزینه Add to Home Screen را انتخاب کنید.'
                    : 'در مرورگر کروم اندروید، از منوی سه‌نقطه بالای صفحه گزینه «افزودن به صفحه اصلی» (Install App) را انتخاب کنید تا زبیلو مانند اپلیکیشن بومی اندروید نصب شود.',
                });
              }
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7FBF8] transition"
          >
            <div className="flex items-center gap-3">
              <Download className="w-5 h-5 text-[#0F7B33]" />
              <div className="text-right">
                <p className="text-sm font-bold text-slate-900">
                  نصب نسخه موبایل اندروید (PWA)
                </p>
                <p className="text-[11px] text-slate-500">
                  اجرای تمام‌صفحه و آفلاین روی گوشی اندروید
                </p>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>
        )}

        {[
          {
            label: 'اطلاعات حساب کاربری',
            Icon: User,
            action: () => setEditingName(true),
          },
          {
            label: 'آدرس‌های من',
            Icon: MapPin,
            action: () =>
              setInfoModal({
                title: 'آدرس‌های ذخیره‌شده',
                body: 'خانه: مازندران، رامسر، خیابان مطهری، کوچه ۱۲، پلاک ۸\nمحل کار: مازندران، رامسر، بلوار امام رضا، ساختمان البرز',
              }),
          },
          {
            label: 'روش‌های پرداخت',
            Icon: CreditCard,
            action: () =>
              setInfoModal({
                title: 'روش‌های پرداخت',
                body: 'پرداخت آنلاین شتاب، پرداخت در محل (کارتخوان سیار)، و کیف پول زبیلو با موجودی ۲۴,۰۰۰ تومان فعال هستند.',
              }),
          },
          {
            label: 'کدهای تخفیف',
            Icon: Tag,
            action: () =>
              setInfoModal({
                title: 'کدهای تخفیف شما',
                body: 'ZABILO20 (۲۰ هزار تومان تخفیف)\nWELCOME10 (۱۰٪ تخفیف اولین سفارش)\nFREESHIP (ارسال رایگان)',
              }),
          },
          {
            label: 'پشتیبانی و سوالات متداول',
            Icon: Headphones,
            action: () =>
              setInfoModal({
                title: 'پشتیبانی زبیلو',
                body: 'پشتیبانی ۲۴ ساعته زبیلو همه روزه آماده پاسخگویی به پیگیری سفارش‌ها و اتصال فروشگاه وردپرسی شماست.',
              }),
          },
          {
            label: 'درباره زبیلو',
            Icon: Info,
            action: () =>
              setInfoModal({
                title: 'درباره زبیلو',
                body: 'اپلیکیشن فروشگاهی زبیلو برای خرید آسان، تازه و سریع اقلام سوپرمارکتی با اتصال مستقیم به فروشگاه وردپرس و ووکامرس طراحی شده است.',
              }),
          },
        ].map((row) => (
          <button
            key={row.label}
            type="button"
            onClick={row.action}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-3">
              <row.Icon className="w-5 h-5 text-[#0F7B33]" />
              <span className="text-sm font-medium text-slate-800">{row.label}</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>
        ))}

        <button
          type="button"
          onClick={onLogout}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-rose-50/50 text-rose-600 transition"
        >
          <div className="flex items-center gap-3">
            <LogOut className="w-5 h-5" />
            <span className="text-sm font-bold">خروج از حساب کاربری</span>
          </div>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Invite Banner */}
      <div className="rounded-3xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-sm sm:text-base font-extrabold text-[#0F7B33]">
            زبیلو، خریدی آسان و سریع
          </h2>
          <p className="text-xs text-slate-600 leading-5">
            تازه‌ترین محصولات با بهترین قیمت در سریع‌ترین زمان درب منزل شما
          </p>
          <button
            type="button"
            onClick={handleInvite}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#C6E2CE] text-xs font-bold text-[#0F7B33] hover:bg-[#0F7B33] hover:text-white transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>{inviteCopied ? 'لینک دعوت کپی شد!' : 'دعوت از دوستان'}</span>
          </button>
        </div>

        <img
          src="/src/assets/images/hero_veggie_basket_1796286039427.jpg"
          alt="دعوت از دوستان زبیلو"
          referrerPolicy="no-referrer"
          className="w-24 h-20 object-cover rounded-2xl mix-blend-multiply shrink-0"
        />
      </div>

      {infoModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-xl space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              {infoModal.title}
            </h3>
            <p className="text-xs text-slate-600 leading-6 whitespace-pre-line">
              {infoModal.body}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      <AndroidApkModal
        open={apkModalOpen}
        onClose={() => setApkModalOpen(false)}
      />
    </div>
  );
};
