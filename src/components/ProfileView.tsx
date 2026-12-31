import React, { useRef, useState } from 'react';
import {
  ArrowDownCircle,
  Award,
  Bell,
  Box,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Download,
  Headphones,
  Heart,
  Info,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  ShoppingBasket,
  Tag,
  Trash2,
  Truck,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isNativeCapacitorRuntime } from '../lib/zabiloApi';
import {
  AVATAR_PRESET_IDS,
  buildCourierMapUrl,
  formatIranPhoneDisplay,
  formatToman,
  isValidCoordinatePair,
  toPersianDigits,
  type AppOrder,
  type AppProduct,
  type DeliveryAddress,
  type OrderStatus,
} from '../lib/storeLogic';
import { AddressMapPicker } from './AddressMapPicker';
import { FavoritesModal } from './FavoritesModal';
import { NotificationPreferencesCard } from './NotificationPreferencesCard';
import { ProfileCompletionCard } from './ProfileCompletionCard';
import { InviteWalletModal } from './InviteWalletModal';
import { SupportFaqModal } from './SupportFaqModal';
import { UserAvatarGraphic, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface ProfileViewProps {
  userName: string;
  userPhone: string;
  userEmail?: string;
  userAvatar?: string;
  walletBalance?: number;
  loyaltyPointsBalance?: number;
  loyaltyEnabled?: boolean;
  profileCompletionRewardEnabled?: boolean;
  profileCompletionRewardPoints?: number;
  orders: AppOrder[];
  favoritesCount: number;
  favoriteProducts: AppProduct[];
  cartQuantities: Record<number, number>;
  addresses: DeliveryAddress[];
  cartUnits: number;
  supportPhone?: string;
  unreadNotificationsCount?: number;
  walletOpenSignal?: number;
  installedAppVersion?: string;
  availableUpdateVersion?: string;
  isCheckingUpdate?: boolean;
  updateCheckFeedback?: string;
  onCheckForUpdate?: () => void;
  onOpenCart: () => void;
  onOpenLoyaltyClub?: () => void;
  onOpenOrdersWithFilter: (status: OrderStatus | 'all') => void;
  onOpenNotifications: () => void;
  onOpenProduct: (product: AppProduct) => void;
  onToggleFavorite: (productId: number) => void;
  onUpdateCartQty: (product: AppProduct, delta: number) => void;
  onBulkAddFavoritesToCart?: (productsToAdd: AppProduct[]) => void;
  onAddAddress?: (addr: DeliveryAddress) => void;
  onUpdateAddress?: (addr: DeliveryAddress) => void;
  onDeleteAddress?: (addressId: string) => void;
  onSetDefaultAddress?: (addressId: string) => void;
  onWalletBalanceSync?: (balance: number) => void;
  onProfileCompletionRewardAwarded?: (points: number) => void;
  onExtendedProfileSynced?: (payload: { name?: string; email?: string }) => void;
  onUpdateProfile: (payload: {
    name: string;
    email?: string;
    avatar?: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onLogout: () => void;
}

const PRESET_AVATAR_LABELS: Record<string, string> = {
  'preset:emerald': 'پیش‌فرض',
  'preset:basket': 'زنبیل زبیلو',
  'preset:farmer': 'باغدار',
  'preset:chef': 'سرآشپز',
  'preset:olive': 'مدرن',
  'preset:leaf': 'برگ تازه',
};

function resizeAvatarImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minDim) / 2);
        const sy = Math.max(0, (img.height - minDim) / 2);
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userName,
  userPhone,
  userEmail = '',
  userAvatar = '',
  walletBalance = 0,
  loyaltyPointsBalance = 0,
  loyaltyEnabled = false,
  orders,
  favoritesCount,
  favoriteProducts,
  cartQuantities,
  addresses,
  cartUnits,
  supportPhone,
  unreadNotificationsCount = 0,
  walletOpenSignal = 0,
  installedAppVersion = '2.2.0',
  availableUpdateVersion,
  isCheckingUpdate = false,
  updateCheckFeedback,
  onCheckForUpdate,
  onOpenCart,
  onOpenLoyaltyClub,
  onOpenOrdersWithFilter,
  onOpenNotifications,
  onOpenProduct,
  onToggleFavorite,
  onUpdateCartQty,
  onBulkAddFavoritesToCart,
  onAddAddress,
  onUpdateAddress,
  onDeleteAddress,
  onSetDefaultAddress,
  onWalletBalanceSync,
  onProfileCompletionRewardAwarded,
  onExtendedProfileSynced,
  onUpdateProfile,
  onLogout,
  profileCompletionRewardEnabled = false,
  profileCompletionRewardPoints = 50,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [addressesModalOpen, setAddressesModalOpen] = useState(false);
  const [addAddressFormOpen, setAddAddressFormOpen] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrCoords, setNewAddrCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [newAddrError, setNewAddrError] = useState('');
  const [editingLocationAddr, setEditingLocationAddr] = useState<DeliveryAddress | null>(null);
  const [editingCoords, setEditingCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [editingCoordsError, setEditingCoordsError] = useState('');

  const [favoritesModalOpen, setFavoritesModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [inviteWalletModal, setInviteWalletModal] = useState<{
    open: boolean;
    tab: 'invite' | 'wallet';
  }>({ open: false, tab: 'invite' });

  React.useEffect(() => {
    if (walletOpenSignal > 0) {
      setInviteWalletModal({ open: true, tab: 'wallet' });
    }
  }, [walletOpenSignal]);

  const [nameDraft, setNameDraft] = useState(userName);
  const [emailDraft, setEmailDraft] = useState(userEmail);
  const [avatarDraft, setAvatarDraft] = useState(userAvatar);
  const [profileError, setProfileError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const handleCloseOverlay = (ev: Event) => {
      if (infoModal) {
        ev.preventDefault();
        setInfoModal(null);
        return;
      }
      if (inviteWalletModal.open) {
        ev.preventDefault();
        setInviteWalletModal((prev) => ({ ...prev, open: false }));
        return;
      }
      if (supportModalOpen) {
        ev.preventDefault();
        setSupportModalOpen(false);
        return;
      }
      if (favoritesModalOpen) {
        ev.preventDefault();
        setFavoritesModalOpen(false);
        return;
      }
      if (editingLocationAddr) {
        ev.preventDefault();
        setEditingLocationAddr(null);
        return;
      }
      if (addAddressFormOpen) {
        ev.preventDefault();
        setAddAddressFormOpen(false);
        return;
      }
      if (addressesModalOpen) {
        ev.preventDefault();
        setAddressesModalOpen(false);
        return;
      }
      if (editProfileOpen) {
        ev.preventDefault();
        setEditProfileOpen(false);
      }
    };
    window.addEventListener('zabilo-close-overlay', handleCloseOverlay);
    return () => window.removeEventListener('zabilo-close-overlay', handleCloseOverlay);
  }, [
    addAddressFormOpen,
    addressesModalOpen,
    editProfileOpen,
    editingLocationAddr,
    favoritesModalOpen,
    infoModal,
    inviteWalletModal.open,
    supportModalOpen,
  ]);

  const openEditProfileModal = () => {
    setNameDraft(userName);
    setEmailDraft(userEmail);
    setAvatarDraft(userAvatar);
    setProfileError('');
    setEditProfileOpen(true);
  };

  const handleAvatarFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileError('لطفاً یک فایل تصویر معتبر (JPG یا PNG) انتخاب کنید.');
      return;
    }
    try {
      const dataUrl = await resizeAvatarImageFile(file);
      setAvatarDraft(dataUrl);
      setProfileError('');
    } catch {
      setProfileError('امکان پردازش تصویر انتخاب‌شده وجود نداشت.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim();
    const cleanEmail = emailDraft.trim();
    if (cleanName.length < 2) {
      setProfileError('نام و نام خانوادگی باید حداقل ۲ حرف داشته باشد.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError('فرمت ایمیل واردشده صحیح نیست.');
      return;
    }
    setIsSavingProfile(true);
    setProfileError('');
    try {
      const res = await onUpdateProfile({
        name: cleanName,
        email: cleanEmail,
        avatar: avatarDraft,
      });
      if (!res.ok) {
        setProfileError(res.message || 'ذخیره اطلاعات پروفایل ناموفق بود.');
        return;
      }
      setEditProfileOpen(false);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveNewAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddrLine.trim()) {
      setNewAddrError('لطفاً نشانی پستی یا آدرس دقیق تحویل را وارد کنید.');
      return;
    }
    if (!isValidCoordinatePair(newAddrCoords?.lat, newAddrCoords?.lng)) {
      setNewAddrError('لطفاً موقعیت دقیق آدرس را روی نقشه انتخاب کنید.');
      return;
    }
    const addr: DeliveryAddress = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel.trim() || 'آدرس من',
      addressLine: newAddrLine.trim(),
      city: newAddrCity.trim() || 'ایران',
      isDefault: addresses.length === 0,
      lat: newAddrCoords!.lat,
      lng: newAddrCoords!.lng,
    };
    onAddAddress?.(addr);
    setNewAddrLabel('');
    setNewAddrCity('');
    setNewAddrLine('');
    setNewAddrCoords(null);
    setNewAddrError('');
    setAddAddressFormOpen(false);
  };

  const handleSaveEditedAddressCoords = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocationAddr) return;
    if (!isValidCoordinatePair(editingCoords?.lat, editingCoords?.lng)) {
      setEditingCoordsError('لطفاً نقطه تحویل را روی نقشه مشخص کنید.');
      return;
    }
    onUpdateAddress?.({
      ...editingLocationAddr,
      lat: editingCoords!.lat,
      lng: editingCoords!.lng,
    });
    setEditingLocationAddr(null);
    setEditingCoords(null);
    setEditingCoordsError('');
  };

  const firstName = userName.trim().split(/\s+/)[0] || 'کاربر زبیلو';
  const processingCount = orders.filter((o) => o.status === 'processing').length;
  const shippingCount = orders.filter((o) => o.status === 'shipping').length;
  const completedCount = orders.filter((o) => o.status === 'completed').length;
  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const onHoldCount = orders.filter((o) => o.status === 'on_hold').length;
  const cancelledOrPending =
    orders.filter((o) => o.status === 'cancelled').length + pendingCount + onHoldCount;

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
            className="relative min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-[#0F7B33] hover:border-[#0F7B33]/40 transition"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F7B33] text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                {toPersianDigits(unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount)}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Profile Hero Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-5 overflow-hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-xl font-extrabold text-slate-900 truncate">
              سلام {firstName}
            </h1>
            <p className="text-xs text-slate-500">خوش اومدی به زبیلو</p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {userPhone && (
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F4F9F5] text-xs font-bold text-slate-700 tabular-nums"
                >
                  {formatIranPhoneDisplay(userPhone)}
                </span>
              )}
              {userEmail && (
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 text-[11px] font-medium text-slate-600 max-w-full truncate"
                >
                  <Mail className="w-3 h-3 text-[#0F7B33] shrink-0" />
                  <span className="truncate">{userEmail}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={openEditProfileModal}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F7B33] hover:text-[#0A5F26] pt-1"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>ویرایش اطلاعات و تصویر پروفایل</span>
            </button>
          </div>

          <div className="relative shrink-0">
            <UserAvatarGraphic size="lg" avatar={userAvatar} alt={userName} />
            <button
              type="button"
              onClick={openEditProfileModal}
              aria-label="ویرایش پروفایل و تصویر"
              className="absolute bottom-0 left-0 w-7 h-7 rounded-full bg-[#0F7B33] text-white border-2 border-white flex items-center justify-center shadow-sm hover:bg-[#0A5F26] transition"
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
            onClick={() => setFavoritesModalOpen(true)}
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
            onClick={() => {
              setAddAddressFormOpen(false);
              setNewAddrError('');
              setAddressesModalOpen(true);
            }}
            className="space-y-1 hover:opacity-80"
          >
            <MapPin className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(addresses.length)}
            </p>
            <p className="text-[11px] text-slate-500">آدرس‌ها</p>
          </button>

          <button
            type="button"
            onClick={() => setInviteWalletModal({ open: true, tab: 'wallet' })}
            className="space-y-1 hover:opacity-80"
          >
            <Wallet className="w-5 h-5 text-[#0F7B33] mx-auto" />
            <p className="text-xs sm:text-sm font-extrabold text-[#0F7B33] tabular-nums truncate px-1">
              {toPersianDigits(walletBalance.toLocaleString('en-US'))}
            </p>
            <p className="text-[11px] text-slate-500">کیف پول (تومان)</p>
          </button>
        </div>
      </div>

      {/* Profile Completion Card (all extra fields optional) */}
      <ProfileCompletionCard
        userName={userName}
        userEmail={userEmail}
        addresses={addresses}
        rewardConfigEnabled={profileCompletionRewardEnabled}
        rewardConfigPoints={profileCompletionRewardPoints}
        onOpenAddresses={() => setAddressesModalOpen(true)}
        onRewardAwarded={onProfileCompletionRewardAwarded}
        onProfileSynced={onExtendedProfileSynced}
      />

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
              filter: (pendingCount > 0 ? 'pending' : onHoldCount > 0 ? 'on_hold' : 'cancelled') as OrderStatus,
              Icon: Clock,
              bg: 'bg-amber-50 text-amber-600',
            },
            {
              label: 'بسته بندی',
              count: processingCount,
              filter: 'processing' as OrderStatus,
              Icon: Box,
              bg: 'bg-[#EFF7F1] text-[#0F7B33]',
            },
            {
              label: 'در مسیر',
              count: shippingCount,
              filter: 'shipping' as OrderStatus,
              Icon: Truck,
              bg: 'bg-blue-50 text-blue-600',
            },
            {
              label: 'تحویل شده',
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
        {/* Android PWA Install Row */}
        {!isInstalled && !isNativeCapacitorRuntime() && (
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
                  اجرای تمام‌صفحه روی گوشی بدون نیاز به مرورگر
                </p>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>
        )}

        {[
          {
            label: 'اطلاعات حساب کاربری و تصویر پروفایل',
            Icon: User,
            badge: undefined,
            action: openEditProfileModal,
          },
          {
            label: 'کیف پول زبیلو',
            Icon: Wallet,
            badge: formatToman(walletBalance),
            action: () => setInviteWalletModal({ open: true, tab: 'wallet' }),
          },
          ...(onOpenLoyaltyClub
            ? [
                {
                  label: 'باشگاه مشتریان زبیلو',
                  Icon: Award,
                  badge: loyaltyEnabled
                    ? `${toPersianDigits(loyaltyPointsBalance.toLocaleString('en-US'))} امتیاز`
                    : 'مشاهده',
                  action: onOpenLoyaltyClub,
                },
              ]
            : []),
          {
            label: 'آدرس‌های من',
            Icon: MapPin,
            badge: `${toPersianDigits(addresses.length)} آدرس`,
            action: () => {
              setAddAddressFormOpen(false);
              setNewAddrError('');
              setAddressesModalOpen(true);
            },
          },
          {
            label: 'علاقه‌مندی‌های من',
            Icon: Heart,
            badge: `${toPersianDigits(favoritesCount)} کالا`,
            action: () => setFavoritesModalOpen(true),
          },
          {
            label: 'روش‌های پرداخت',
            Icon: CreditCard,
            badge: undefined,
            action: () =>
              setInfoModal({
                title: 'روش‌های پرداخت',
                body: 'پرداخت آنلاین بانکی و پرداخت از کیف پول زبیلو برای ثبت سفارش فعال هستند.',
              }),
          },
          {
            label: 'کدهای تخفیف',
            Icon: Tag,
            badge: undefined,
            action: () =>
              setInfoModal({
                title: 'کدهای تخفیف',
                body: 'در صورت داشتن کد تخفیف از فروشگاه، می‌توانید آن را در صفحه سبد خرید وارد و اعمال کنید.',
              }),
          },
          {
            label: 'اعلان‌ها و تنظیمات',
            Icon: Bell,
            badge:
              unreadNotificationsCount > 0
                ? `${toPersianDigits(unreadNotificationsCount)} جدید`
                : undefined,
            action: onOpenNotifications,
          },
          {
            label: 'پشتیبانی و سوالات متداول',
            Icon: Headphones,
            badge: undefined,
            action: () => setSupportModalOpen(true),
          },
          {
            label: 'نسخه برنامه و بروزرسانی',
            Icon: ArrowDownCircle,
            badge: availableUpdateVersion
              ? `نسخه جدید ${toPersianDigits(availableUpdateVersion)}`
              : isCheckingUpdate
                ? 'در حال بررسی...'
                : `نسخه ${toPersianDigits(installedAppVersion)}`,
            action: () => onCheckForUpdate?.(),
          },
          {
            label: 'درباره زبیلو',
            Icon: Info,
            badge: undefined,
            action: () =>
              setInfoModal({
                title: 'درباره زبیلو',
                body: `اپلیکیشن فروشگاهی زبیلو (نسخه ${toPersianDigits(installedAppVersion)}) برای خرید آسان و مستقیم محصولات تازه با تحویل سریع طراحی شده است.`,
              }),
          },
        ].map((row) => (
          <button
            key={row.label}
            type="button"
            onClick={row.action}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <row.Icon className="w-5 h-5 text-[#0F7B33] shrink-0" />
              <span className="text-sm font-medium text-slate-800 truncate">{row.label}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {row.badge && (
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    availableUpdateVersion && row.label === 'نسخه برنامه و بروزرسانی'
                      ? 'px-2 py-0.5 rounded-lg bg-[#EBF7EE] text-[#0F7B33]'
                      : 'text-[#0F7B33]'
                  }`}
                >
                  {row.badge}
                </span>
              )}
              <ChevronLeft className="w-4 h-4 text-slate-400" />
            </div>
          </button>
        ))}

        {updateCheckFeedback && (
          <div
            role="status"
            className="px-4 py-2.5 bg-[#F4FBF6] text-[11px] font-semibold text-[#0F7B33]"
          >
            {updateCheckFeedback}
          </div>
        )}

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

      {/* Phase 3 — Notification Opt-In Preferences */}
      <NotificationPreferencesCard />

      {/* Invite Banner */}
      <div className="rounded-3xl bg-[#EBF7EE] border border-[#D4EAD9] p-4 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-sm sm:text-base font-extrabold text-[#0F7B33]">
            دعوت از دوستان و دریافت پاداش
          </h2>
          <p className="text-xs text-slate-600 leading-5">
            دوستان خود را با شماره موبایل دعوت کنید و با اولین خرید آن‌ها جایزه کیف پول بگیرید
          </p>
          <button
            type="button"
            onClick={() => setInviteWalletModal({ open: true, tab: 'invite' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>دعوت از دوستان</span>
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

      {addressesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="آدرس‌های من"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                آدرس‌های ذخیره‌شده ({toPersianDigits(addresses.length)})
              </h2>
              <button
                type="button"
                aria-label="بستن پنجره آدرس‌ها"
                onClick={() => {
                  setAddressesModalOpen(false);
                  setAddAddressFormOpen(false);
                }}
                className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onAddAddress && (
              <div>
                {!addAddressFormOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNewAddrError('');
                      setAddAddressFormOpen(true);
                    }}
                    className="w-full h-11 rounded-2xl border-2 border-dashed border-[#A7D3B4] bg-[#F7FBF8] text-xs font-bold text-[#0F7B33] hover:bg-[#EFF7F1]"
                  >
                    + افزودن آدرس جدید با موقعیت نقشه
                  </button>
                ) : (
                  <form
                    onSubmit={handleSaveNewAddress}
                    className="rounded-2xl border border-[#CBE5D2] bg-[#FAFDFB] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">
                        ثبت آدرس جدید
                      </span>
                      <button
                        type="button"
                        onClick={() => setAddAddressFormOpen(false)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        انصراف
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newAddrLabel}
                        onChange={(e) => {
                          setNewAddrLabel(e.target.value);
                          setNewAddrError('');
                        }}
                        placeholder="عنوان (مثلاً منزل)"
                        className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs focus:outline-none focus:border-[#0F7B33]"
                      />
                      <input
                        type="text"
                        value={newAddrCity}
                        onChange={(e) => {
                          setNewAddrCity(e.target.value);
                          setNewAddrError('');
                        }}
                        placeholder="نام شهر"
                        className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs focus:outline-none focus:border-[#0F7B33]"
                      />
                    </div>

                    <AddressMapPicker
                      lat={newAddrCoords?.lat}
                      lng={newAddrCoords?.lng}
                      onChangeLocation={(coords) => {
                        setNewAddrCoords(coords);
                        setNewAddrError('');
                      }}
                      onAddressSuggested={({ city, addressLine }) => {
                        if (city && !newAddrCity.trim()) {
                          setNewAddrCity(city);
                        }
                        if (addressLine && !newAddrLine.trim()) {
                          setNewAddrLine(addressLine);
                        }
                      }}
                    />

                    <textarea
                      rows={2}
                      value={newAddrLine}
                      onChange={(e) => {
                        setNewAddrLine(e.target.value);
                        setNewAddrError('');
                      }}
                      placeholder="آدرس کامل پستی، پلاک، طبقه و واحد..."
                      className="w-full rounded-xl bg-white border border-slate-200 p-2.5 text-xs focus:outline-none focus:border-[#0F7B33]"
                    />

                    {newAddrError && (
                      <p role="alert" className="text-xs text-rose-600 font-semibold">
                        {newAddrError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26]"
                    >
                      ذخیره آدرس
                    </button>
                  </form>
                )}
              </div>
            )}

            {addresses.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 p-4 text-center space-y-1.5">
                <MapPin className="w-6 h-6 text-[#0F7B33] mx-auto" />
                <p className="text-xs font-bold text-slate-800">
                  هنوز آدرسی ذخیره نشده است.
                </p>
                <p className="text-[11px] text-slate-500">
                  می‌توانید از دکمه بالا آدرس جدید با موقعیت نقشه ثبت کنید تا برای سفارش‌های بعدی ذخیره بماند.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {addresses.map((addr) => {
                  const hasMapCoords = isValidCoordinatePair(addr.lat, addr.lng);
                  return (
                    <div
                      key={addr.id}
                      className={`rounded-2xl border p-3.5 space-y-2 ${
                        addr.isDefault
                          ? 'border-[#0F7B33] bg-[#F5FBF6]'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-slate-900">
                              {addr.label?.trim() || 'آدرس ذخیره‌شده'}
                            </span>
                            {addr.isDefault && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#0F7B33] text-white text-[10px] font-bold">
                                آدرس پیش‌فرض
                              </span>
                            )}
                            {hasMapCoords ? (
                              <a
                                href={buildCourierMapUrl(addr.lat!, addr.lng!)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F7B33] bg-[#EBF7EE] px-2 py-0.5 rounded-lg hover:underline"
                              >
                                <MapPin className="w-3 h-3" />
                                <span>موقعیت نقشه</span>
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-lg">
                                <MapPin className="w-3 h-3" />
                                <span>بدون لوکیشن نقشه</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-5">
                            {addr.city ? `${addr.city}، ` : ''}
                            {addr.addressLine}
                          </p>
                        </div>

                        {onDeleteAddress && (
                          <button
                            type="button"
                            aria-label={`حذف آدرس ${addr.label?.trim() || 'ذخیره‌شده'}`}
                            onClick={() => onDeleteAddress(addr.id)}
                            className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center shrink-0 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {!addr.isDefault && onSetDefaultAddress ? (
                          <button
                            type="button"
                            onClick={() => onSetDefaultAddress(addr.id)}
                            className="text-[11px] font-bold text-[#0F7B33] hover:underline"
                          >
                            تنظیم به عنوان آدرس پیش‌فرض
                          </button>
                        ) : (
                          <span />
                        )}
                        {!hasMapCoords && onUpdateAddress && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLocationAddr(addr);
                              setEditingCoords(null);
                              setEditingCoordsError('');
                            }}
                            className="px-2.5 py-1 rounded-xl bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600 transition"
                          >
                            ثبت موقعیت نقشه
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {editingLocationAddr && (
              <form
                onSubmit={handleSaveEditedAddressCoords}
                className="rounded-2xl border border-amber-300 bg-amber-50/40 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    تکمیل لوکیشن برای «{editingLocationAddr.label}»
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingLocationAddr(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    انصراف
                  </button>
                </div>

                <AddressMapPicker
                  lat={editingCoords?.lat}
                  lng={editingCoords?.lng}
                  onChangeLocation={(coords) => {
                    setEditingCoords(coords);
                    setEditingCoordsError('');
                  }}
                />

                {editingCoordsError && (
                  <p role="alert" className="text-xs text-rose-600 font-semibold">
                    {editingCoordsError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26]"
                >
                  ذخیره موقعیت روی نقشه
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => setAddressesModalOpen(false)}
              className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      <FavoritesModal
        open={favoritesModalOpen}
        favoriteProducts={favoriteProducts}
        cartQuantities={cartQuantities}
        onClose={() => setFavoritesModalOpen(false)}
        onOpenProduct={onOpenProduct}
        onToggleFavorite={onToggleFavorite}
        onUpdateCartQty={onUpdateCartQty}
        onBulkAddToCart={onBulkAddFavoritesToCart}
      />

      <SupportFaqModal
        open={supportModalOpen}
        supportPhone={supportPhone}
        onClose={() => setSupportModalOpen(false)}
      />

      <InviteWalletModal
        open={inviteWalletModal.open}
        initialTab={inviteWalletModal.tab}
        ownPhone={userPhone}
        walletBalance={walletBalance}
        onWalletBalanceSync={(bal) => onWalletBalanceSync?.(bal)}
        onClose={() => setInviteWalletModal((prev) => ({ ...prev, open: false }))}
      />

      {editProfileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ویرایش پروفایل"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                ویرایش پروفایل کاربری
              </h2>
              <button
                type="button"
                aria-label="بستن پنجره ویرایش پروفایل"
                onClick={() => setEditProfileOpen(false)}
                className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar Preview + Upload */}
            <div className="flex flex-col items-center gap-3 py-1">
              <UserAvatarGraphic
                size="lg"
                avatar={avatarDraft}
                alt={nameDraft || userName}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileSelected}
                className="hidden"
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EBF7EE] text-[#0F7B33] text-xs font-bold hover:bg-[#DCEFE2] transition"
                >
                  <Camera className="w-4 h-4" />
                  <span>انتخاب عکس از گوشی / گالری</span>
                </button>
                {avatarDraft && (
                  <button
                    type="button"
                    onClick={() => setAvatarDraft('')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold hover:bg-rose-50 hover:text-rose-600 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف عکس</span>
                  </button>
                )}
              </div>
            </div>

            {/* Curated Preset Avatars */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                یا انتخاب از آواتارهای آماده:
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {AVATAR_PRESET_IDS.map((presetId) => {
                  const selected =
                    avatarDraft === presetId ||
                    (!avatarDraft && presetId === 'preset:emerald');
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => setAvatarDraft(presetId)}
                      aria-label={PRESET_AVATAR_LABELS[presetId] || presetId}
                      className={`relative flex flex-col items-center gap-1 p-1.5 rounded-2xl border transition ${
                        selected
                          ? 'border-[#0F7B33] bg-[#EFF7F1]'
                          : 'border-slate-200 hover:border-[#0F7B33]/40'
                      }`}
                    >
                      <UserAvatarGraphic size="md" avatar={presetId} />
                      <span className="text-[10px] font-medium text-slate-600 truncate w-full text-center">
                        {PRESET_AVATAR_LABELS[presetId]}
                      </span>
                      {selected && (
                        <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-[#0F7B33] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-edit-name"
                className="block text-xs font-bold text-slate-700"
              >
                نام و نام خانوادگی
              </label>
              <input
                id="profile-edit-name"
                type="text"
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value);
                  setProfileError('');
                }}
                placeholder="مثلاً علی رضایی"
                className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0F7B33]"
              />
            </div>

            {/* Email Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-edit-email"
                className="block text-xs font-bold text-slate-700"
              >
                ایمیل (اختیاری)
              </label>
              <input
                id="profile-edit-email"
                type="email"
                dir="ltr"
                value={emailDraft}
                onChange={(e) => {
                  setEmailDraft(e.target.value);
                  setProfileError('');
                }}
                placeholder="name@example.com"
                className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-sm text-left font-medium text-slate-900 focus:outline-none focus:border-[#0F7B33]"
              />
            </div>

            {profileError && (
              <p
                role="alert"
                className="text-xs text-red-600 bg-rose-50 rounded-xl px-3 py-2"
              >
                {profileError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="flex-1 h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition"
              >
                {isSavingProfile ? 'در حال ذخیره...' : 'ذخیره اطلاعات پروفایل'}
              </button>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="px-4 h-11 rounded-2xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition"
              >
                انصراف
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
