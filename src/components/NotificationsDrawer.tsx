import React from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Clock,
  Crown,
  ExternalLink,
  Gift,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { toPersianDigits, type PushNotificationItem } from '../lib/storeLogic';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: PushNotificationItem[];
  isLoading: boolean;
  consentEnabled: boolean;
  consentMessage?: string;
  onClose: () => void;
  onRefresh: () => void;
  onToggleConsent: (next: boolean) => void;
  onSelectNotification: (item: PushNotificationItem) => void;
  onDeleteNotification?: (item: PushNotificationItem) => void;
  onClearAllNotifications?: () => void;
}

function getTypeMeta(typeRaw?: string): {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const t = String(typeRaw || 'general').toLowerCase();
  if (t === 'order') return { label: 'سفارش', Icon: Package };
  if (t === 'security') return { label: 'امنیت حساب', Icon: ShieldCheck };
  if (t === 'welcome') return { label: 'خوشامدگویی', Icon: Sparkles };
  if (t === 'offer') return { label: 'پیشنهاد ویژه', Icon: Tag };
  if (t === 'winback') return { label: 'یادآوری بازگشت', Icon: Gift };
  if (t === 'new_product') return { label: 'محصول جدید', Icon: ShoppingBag };
  if (t === 'campaign') return { label: 'کمپین ویژه', Icon: Sparkles };
  if (t === 'tier_upgrade') return { label: 'ارتقای سطح', Icon: Crown };
  if (t === 'points_expiry') return { label: 'انقضای امتیاز', Icon: Clock };
  if (t === 'reward') return { label: 'پاداش اختصاصی', Icon: Gift };
  if (t === 'product') return { label: 'محصول', Icon: ShoppingBag };
  if (t === 'category') return { label: 'دسته‌بندی', Icon: Tag };
  if (t === 'wallet') return { label: 'کیف پول', Icon: Wallet };
  if (t === 'url' || t === 'post') return { label: 'مشاهده لینک', Icon: ExternalLink };
  return { label: 'اطلاعیه', Icon: Bell };
}

function formatNotifDate(raw?: string): string {
  if (!raw) return 'هم‌اکنون';
  try {
    const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return raw;
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return raw;
  }
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  isLoading,
  consentEnabled,
  consentMessage,
  onClose,
  onRefresh,
  onToggleConsent,
  onSelectNotification,
  onDeleteNotification,
  onClearAllNotifications,
}) => {
  const [confirmClearAll, setConfirmClearAll] = React.useState(false);

  React.useEffect(() => {
    if (!open || notifications.length === 0) {
      setConfirmClearAll(false);
    }
  }, [open, notifications.length]);

  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="مرکز اعلان‌های زبیلو"
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#EBF7EE] text-[#0F7B33] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <span>اعلان‌های زبیلو</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#0F7B33] text-white text-[10px] font-bold tabular-nums">
                    {toPersianDigits(unreadCount)} جدید
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                اطلاعیه‌های تخفیف، وضعیت سفارش و پیشنهادهای ویژه
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="بروزرسانی اعلان‌ها"
              className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#0F7B33]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن اعلان‌ها"
              className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-500 flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Consent Toggle */}
        <div className="px-5 py-3 bg-[#F7FAF8] border-b border-slate-100 shrink-0 space-y-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={consentEnabled}
            data-testid="push-consent-toggle"
            onClick={() => onToggleConsent(!consentEnabled)}
            className="w-full flex items-center justify-between gap-3 text-right"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {consentEnabled ? (
                <Bell className="w-4 h-4 text-[#0F7B33] shrink-0" />
              ) : (
                <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800">
                  دریافت اعلان‌های تخفیف و وضعیت سفارش
                </p>
                <p className="text-[11px] text-slate-500">
                  {consentEnabled
                    ? 'اطلاع‌رسانی لحظه‌ای روی این دستگاه فعال است'
                    : 'اعلان‌های تبلیغاتی غیرفعال شده‌اند'}
                </p>
              </div>
            </div>

            <span
              className={`w-11 h-6 rounded-full p-0.5 flex items-center transition shrink-0 ${
                consentEnabled ? 'bg-[#0F7B33] justify-start' : 'bg-slate-300 justify-end'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>
          {consentMessage && (
            <p className="text-[11px] font-semibold text-[#0F7B33]">{consentMessage}</p>
          )}
        </div>

        {/* Bulk Actions Bar */}
        {notifications.length > 0 && onClearAllNotifications && (
          <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {toPersianDigits(notifications.length)} اعلان
            </span>
            {confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600">همه حذف شوند؟</span>
                <button
                  type="button"
                  data-testid="notif-clear-all-confirm"
                  onClick={() => {
                    setConfirmClearAll(false);
                    onClearAllNotifications();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition"
                >
                  بله، حذف شود
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold transition"
                >
                  انصراف
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="notif-clear-all"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-600 hover:bg-red-50 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف همه</span>
              </button>
            )}
          </div>
        )}

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="py-12 text-center space-y-2.5">
              <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Bell className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-700">هنوز اعلانی ثبت نشده است</p>
              <p className="text-xs text-slate-500 max-w-[260px] mx-auto leading-5">
                به‌محض انتشار تخفیف‌های جدید یا تغییر وضعیت سفارش‌ها، اعلان‌ها اینجا نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const { label, Icon } = getTypeMeta(item.data?.type);
              const itemKey = `${item.source || 'push'}-${item.crmId || item.id}`;
              return (
                <div
                  key={`${item.source || 'push'}-${item.id}`}
                  className={`w-full rounded-2xl border transition flex items-start gap-2 p-3 ${
                    item.read
                      ? 'bg-white border-slate-200/80 hover:border-slate-300'
                      : 'bg-[#F3FAF5] border-[#CBE5D2] hover:border-[#0F7B33]/50'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`notif-item-${itemKey}`}
                    onClick={() => onSelectNotification(item)}
                    className="flex-1 min-w-0 text-right flex gap-3"
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-100 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                          item.read
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-[#E3F3E7] text-[#0F7B33]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900 leading-5">
                          {item.title}
                        </p>
                        {!item.read ? (
                          <span className="w-2 h-2 rounded-full bg-[#0F7B33] shrink-0 mt-1.5" />
                        ) : (
                          <CheckCheck className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                        )}
                      </div>
                      {item.body && (
                        <p className="text-[11px] text-slate-600 leading-5 whitespace-pre-line">
                          {item.body}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-400 font-semibold">
                        <span className="text-[#0F7B33]">{label}</span>
                        <span>{formatNotifDate(item.created_at)}</span>
                      </div>
                    </div>
                  </button>

                  {onDeleteNotification && (
                    <button
                      type="button"
                      data-testid={`notif-delete-${itemKey}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNotification(item);
                      }}
                      aria-label="حذف اعلان"
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
