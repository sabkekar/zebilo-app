import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Headphones,
  Hourglass,
  MapPin,
  PhoneCall,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import {
  canAddItemsToOrder,
  formatToman,
  getOrderTimelineState,
  getSubstitutionPolicyLabel,
  sanitizeSafeTelPhone,
  toEnglishDigits,
  toPersianDigits,
  type AppOrder,
  type OrderStatus,
} from '../lib/storeLogic';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';
import { LiveCourierTrackingCard } from './LiveCourierTrackingCard';

interface OrdersViewProps {
  orders: AppOrder[];
  cartUnits: number;
  initialFilter?: OrderStatus | 'all';
  supportPhone?: string;
  onOpenCart: () => void;
  onOpenSupport?: () => void;
  onSyncOrderToWp: (orderId: string) => Promise<void>;
  onPayPendingOrder: (order: AppOrder) => Promise<{ ok: boolean; message?: string }>;
  onCheckOrderPaymentStatus: (order: AppOrder) => Promise<{ ok: boolean; message?: string }>;
  onCancelPendingOrder: (order: AppOrder) => Promise<{ ok: boolean; message?: string }>;
  onReorderOrder?: (order: AppOrder) => { ok: boolean; message?: string };
  onAddMoreToOrder?: (order: AppOrder) => void;
  onRefreshOrders: () => void;
}

const FILTER_TABS: Array<{ id: OrderStatus | 'all'; label: string }> = [
  { id: 'all', label: 'همه سفارش‌ها' },
  { id: 'pending', label: 'در انتظار پرداخت' },
  { id: 'on_hold', label: 'در انتظار بررسی' },
  { id: 'processing', label: 'بسته بندی' },
  { id: 'shipping', label: 'در مسیر' },
  { id: 'completed', label: 'تحویل شده' },
  { id: 'cancelled', label: 'لغو شده' },
];

function getStatusBadge(status: OrderStatus) {
  switch (status) {
    case 'pending':
      return {
        label: 'در انتظار پرداخت',
        cls: 'bg-[#FFF3E6] text-[#C25E00]',
        Icon: CreditCard,
      };
    case 'on_hold':
      return {
        label: 'در انتظار بررسی',
        cls: 'bg-slate-100 text-slate-700',
        Icon: Clock,
      };
    case 'completed':
      return {
        label: 'تحویل شده',
        cls: 'bg-[#E9F5EC] text-[#0F7B33]',
        Icon: CheckCircle2,
      };
    case 'shipping':
      return {
        label: 'در مسیر',
        cls: 'bg-[#EBF4FF] text-[#1D63B8]',
        Icon: Truck,
      };
    case 'processing':
      return {
        label: 'بسته بندی',
        cls: 'bg-[#FEF6E6] text-[#B7791F]',
        Icon: Hourglass,
      };
    case 'cancelled':
      return {
        label: 'لغو شده',
        cls: 'bg-[#FFF0F0] text-[#D9382E]',
        Icon: XCircle,
      };
  }
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  cartUnits,
  initialFilter = 'all',
  supportPhone,
  onOpenCart,
  onOpenSupport,
  onSyncOrderToWp,
  onPayPendingOrder,
  onCheckOrderPaymentStatus,
  onCancelPendingOrder,
  onReorderOrder,
  onAddMoreToOrder,
  onRefreshOrders,
}) => {
  const [filter, setFilter] = useState<OrderStatus | 'all'>(initialFilter);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AppOrder | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [expandedTrackingId, setExpandedTrackingId] = useState<string | null>(null);
  const [orderActionFeedback, setOrderActionFeedback] = useState<Record<string, string>>({});

  const supportTelNumber = useMemo(() => {
    const clean = toEnglishDigits(String(supportPhone || '')).replace(/[^\d+]/g, '');
    if (!clean || clean === '02100000000') return '';
    return clean;
  }, [supportPhone]);

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim();
        return (
          o.orderNumber.includes(q) ||
          o.items.some((it) => it.name.includes(q))
        );
      }
      return true;
    });
  }, [orders, filter, searchQuery]);

  const handleRetrySync = async (orderId: string) => {
    setSyncingId(orderId);
    try {
      await onSyncOrderToWp(orderId);
    } finally {
      setSyncingId(null);
    }
  };

  const handlePayNow = async (order: AppOrder) => {
    setBusyPaymentId(order.id);
    setOrderActionFeedback((prev) => ({ ...prev, [order.id]: '' }));
    try {
      const res = await onPayPendingOrder(order);
      if (res.message) {
        setOrderActionFeedback((prev) => ({ ...prev, [order.id]: res.message! }));
      }
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleCheckStatus = async (order: AppOrder) => {
    setBusyPaymentId(order.id);
    setOrderActionFeedback((prev) => ({ ...prev, [order.id]: '' }));
    try {
      const res = await onCheckOrderPaymentStatus(order);
      if (res.message) {
        setOrderActionFeedback((prev) => ({ ...prev, [order.id]: res.message! }));
      }
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleCancelOrder = async (order: AppOrder) => {
    setBusyPaymentId(order.id);
    setOrderActionFeedback((prev) => ({ ...prev, [order.id]: '' }));
    try {
      const res = await onCancelPendingOrder(order);
      if (res.message) {
        setOrderActionFeedback((prev) => ({ ...prev, [order.id]: res.message! }));
      }
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleReorder = (order: AppOrder) => {
    if (!onReorderOrder) return;
    const res = onReorderOrder(order);
    if (!res.ok && res.message) {
      setOrderActionFeedback((prev) => ({ ...prev, [order.id]: res.message! }));
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />

        <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
          سفارش‌های من
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshOrders}
            aria-label="بروزرسانی وضعیت سفارش‌ها"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-[#0F7B33] hover:border-[#0F7B33]/40 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="جستجو در سفارش‌ها"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-700 hover:text-[#0F7B33] hover:border-[#0F7B33]/40 transition"
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
      </header>

      {searchOpen && (
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجو بر اساس شماره سفارش یا نام کالا..."
          className="w-full h-11 rounded-2xl bg-white border border-slate-200 px-4 text-sm focus:outline-none focus:border-[#0F7B33]"
        />
      )}

      {/* Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 px-1.5 flex items-center justify-between gap-0.5 overflow-x-auto no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2 sm:px-3 py-3 text-[11px] sm:text-xs font-bold border-b-2 whitespace-nowrap shrink-0 transition ${
                active
                  ? 'border-[#0F7B33] text-[#0F7B33]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Order Cards */}
      {visibleOrders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">
            سفارشی در این بخش وجود ندارد.
          </p>
          <p className="text-xs text-slate-500">
            سفارش‌های جدید بلافاصله پس از ثبت در این بخش نمایش داده می‌شوند.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {visibleOrders.map((order) => {
            const badge = getStatusBadge(order.status);
            const StatusIcon = badge.Icon;
            const visibleThumbs = order.items.slice(0, 3);
            const extraCount = Math.max(0, order.items.length - 3);
            const timeline = getOrderTimelineState(order.status);
            const courierTel = sanitizeSafeTelPhone(order.courierPhone);
            const canAddMore = Boolean(onAddMoreToOrder && canAddItemsToOrder(order));

            return (
              <article
                key={order.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs"
              >
                {/* Top row: Order number + status + reorder shortcut */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 tabular-nums">
                      شماره سفارش: {toPersianDigits(order.orderNumber)}
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {order.createdAtLabel}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold ${badge.cls}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{badge.label}</span>
                    </span>
                    {onReorderOrder && order.items.length > 0 && order.status !== 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleReorder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#EBF7EE] border border-[#CBE5D2] text-[11px] font-bold text-[#0F7B33] hover:bg-[#DCF1E2] whitespace-nowrap transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>خرید مجدد</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Middle row: Price + Order Details + Thumbnails */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="space-y-2 shrink-0">
                    <div>
                      <p className="text-[11px] text-slate-500">مبلغ پرداختی</p>
                      <p className="text-sm sm:text-base font-black text-[#0F7B33] tabular-nums whitespace-nowrap">
                        {formatToman(order.totalAmount)}
                      </p>
                      {typeof order.walletUsed === 'number' && order.walletUsed > 0 && (
                        <p className="text-[10px] font-bold text-emerald-700 tabular-nums mt-0.5">
                          کسر از کیف پول: {formatToman(order.walletUsed)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#C6E2CE] text-xs font-bold text-[#0F7B33] hover:bg-[#EFF7F1] whitespace-nowrap transition"
                    >
                      <span>مشاهده جزئیات</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {visibleThumbs.map((item, idx) => (
                      <div
                        key={`${item.productId}-${idx}`}
                        className="w-10 h-12 sm:w-12 sm:h-14 rounded-xl bg-[#FAFDFB] border border-slate-200/70 p-0.5 flex items-center justify-center overflow-hidden"
                      >
                        <ProductVisual
                          image={item.image}
                          visualKey={item.visualKey}
                          name={item.name}
                        />
                      </div>
                    ))}
                    {extraCount > 0 && (
                      <span className="w-9 h-12 sm:w-11 sm:h-14 rounded-xl bg-[#EBF7EE] text-[#0F7B33] text-xs font-extrabold flex items-center justify-center tabular-nums">
                        +{toPersianDigits(extraCount)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Single-line Cancelled Notice with Direct Support Call */}
                {order.status === 'cancelled' && (
                  supportTelNumber ? (
                    <a
                      href={`tel:${supportTelNumber}`}
                      data-testid="cancelled-order-support-link"
                      aria-label="سفارش شما لغو شده است — تماس مستقیم با پشتیبانی"
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF4F4] border border-[#FDE2E2] px-3 py-2 text-xs hover:bg-[#FEE8E8] active:scale-[0.99] transition"
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#D9382E] min-w-0 truncate">
                        <Headphones className="w-4 h-4 shrink-0" />
                        <span className="truncate">سفارش شما لغو شده است</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-[#D9382E] shrink-0 whitespace-nowrap">
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>تماس با پشتیبانی</span>
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      data-testid="cancelled-order-support-link"
                      onClick={() => onOpenSupport?.()}
                      className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#FFF4F4] border border-[#FDE2E2] px-3 py-2 text-xs hover:bg-[#FEE8E8] active:scale-[0.99] transition text-right"
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#D9382E] min-w-0 truncate">
                        <Headphones className="w-4 h-4 shrink-0" />
                        <span className="truncate">سفارش شما لغو شده است</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-[#D9382E] shrink-0 whitespace-nowrap">
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>تماس با پشتیبانی</span>
                      </span>
                    </button>
                  )
                )}

                {/* Footer row: Live Timeline + Delivery time + Payment + Courier + Delivery Code */}
                {order.status !== 'cancelled' && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                    {/* 4-step live progress timeline */}
                    <div
                      data-testid="order-live-timeline"
                      aria-label="مراحل ارسال سفارش"
                      className="grid grid-cols-4 gap-1"
                    >
                      {timeline.steps.map((step) => {
                        const isDone = step.state === 'done';
                        const isCurrent = step.state === 'current';
                        return (
                          <div key={step.key} className="space-y-1 text-center">
                            <div
                              className={`h-1.5 rounded-full transition ${
                                isDone
                                  ? 'bg-[#0F7B33]'
                                  : isCurrent
                                    ? 'bg-[#34A853]'
                                    : 'bg-slate-200'
                              }`}
                            />
                            <p
                              className={`text-[10px] leading-tight truncate ${
                                isCurrent
                                  ? 'font-extrabold text-[#0F7B33]'
                                  : isDone
                                    ? 'font-bold text-slate-700'
                                    : 'font-medium text-slate-400'
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <div className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#0F7B33]" />
                        <span>
                          تحویل:{' '}
                          {order.deliveryDateLabel && !order.deliveryWindowLabel.includes(order.deliveryDateLabel)
                            ? `${order.deliveryDateLabel} · ${order.deliveryWindowLabel}`
                            : order.deliveryWindowLabel}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-[#0F7B33]" />
                        <span>{order.paymentMethodTitle}</span>
                      </div>
                    </div>

                    {(order.courierName || courierTel) && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F2F7FF] border border-[#D4E4FC] px-3 py-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#1D4E89] min-w-0 truncate">
                          <UserRound className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            پیک سفارش: {order.courierName || 'پیک زبیلو'}
                          </span>
                        </span>
                        {courierTel && (
                          <a
                            href={`tel:${courierTel}`}
                            data-testid="order-call-courier"
                            aria-label={`تماس مستقیم با پیک ${order.courierName || 'زبیلو'}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#C6DCF9] font-extrabold text-[#1D63B8] hover:bg-[#EBF4FF] whitespace-nowrap shrink-0 transition"
                          >
                            <PhoneCall className="w-3 h-3" />
                            <span>تماس با پیک</span>
                          </a>
                        )}
                      </div>
                    )}

                    {order.status === 'shipping' && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          data-testid="order-live-tracking-toggle"
                          onClick={() =>
                            setExpandedTrackingId((prev) => (prev === order.id ? null : order.id))
                          }
                          className={`w-full h-9 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                            expandedTrackingId === order.id
                              ? 'bg-[#1D63B8] border-[#1D63B8] text-white'
                              : 'bg-[#EBF4FF] border-[#C6DCF9] text-[#1D63B8] hover:bg-[#DCEBFF]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {expandedTrackingId === order.id
                              ? 'بستن نقشه رهگیری زنده'
                              : 'رهگیری زنده پیک روی نقشه'}
                          </span>
                        </button>
                        {expandedTrackingId === order.id && (
                          <LiveCourierTrackingCard
                            orderId={order.id}
                            wpOrderId={order.wpOrderId}
                            fallbackCourierName={order.courierName}
                          />
                        )}
                      </div>
                    )}

                    {canAddMore && onAddMoreToOrder && (
                      <button
                        type="button"
                        data-testid="order-add-more-btn"
                        onClick={() => onAddMoreToOrder(order)}
                        className="w-full h-9 rounded-xl border border-dashed border-[#A7D3B4] bg-[#F7FBF8] text-[11px] font-bold text-[#0F7B33] inline-flex items-center justify-center gap-1.5 hover:bg-[#EFF7F1] transition"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>افزودن کالا به این سفارش</span>
                      </button>
                    )}

                    {order.deliveryCode && order.status !== 'completed' && (
                      <div className="flex items-center justify-between bg-[#EBF7EE] border border-[#CBE5D2] rounded-xl px-3 py-1.5 text-[11px]">
                        <span className="font-bold text-[#114222]">
                          کد تحویل بسته به پیک:
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono font-black text-sm text-[#0F7B33] tracking-widest bg-white px-2 py-0.5 rounded-lg border border-[#CBE5D2]"
                        >
                          {toPersianDigits(order.deliveryCode)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Pending Online Payment Action Strip */}
                {order.status === 'pending' && order.paymentMethod === 'online' && order.wpSynced && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyPaymentId === order.id}
                        onClick={() => void handlePayNow(order)}
                        className="flex-1 min-w-[140px] h-10 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition"
                      >
                        {busyPaymentId === order.id ? 'در حال انتقال...' : 'پرداخت آنلاین سفارش'}
                      </button>
                      <button
                        type="button"
                        disabled={busyPaymentId === order.id}
                        onClick={() => void handleCheckStatus(order)}
                        className="h-10 px-3 rounded-xl bg-[#EFF7F1] text-[#0F7B33] text-xs font-bold hover:bg-[#E1F1E5] disabled:opacity-60 transition"
                      >
                        بررسی وضعیت
                      </button>
                      <button
                        type="button"
                        disabled={busyPaymentId === order.id}
                        onClick={() => void handleCancelOrder(order)}
                        className="h-10 px-3 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 disabled:opacity-60 transition"
                      >
                        لغو
                      </button>
                    </div>
                    {orderActionFeedback[order.id] && (
                      <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-xl px-3 py-1.5">
                        {orderActionFeedback[order.id]}
                      </p>
                    )}
                  </div>
                )}

                {order.status !== 'pending' && orderActionFeedback[order.id] && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-xl px-3 py-1.5">
                    {orderActionFeedback[order.id]}
                  </p>
                )}

                {/* Zabilo Order Sync Strip */}
                <div className="flex items-center justify-between text-[11px] bg-[#F7FAF8] rounded-xl px-3 py-1.5">
                  <span className="text-slate-600">
                    {order.wpSynced
                      ? `ثبت‌شده در زبیلو (شناسه #${toPersianDigits(order.wpOrderId ?? order.orderNumber)})`
                      : 'ثبت موقت (در انتظار همگام‌سازی با زبیلو)'}
                  </span>
                  {!order.wpSynced && (
                    <button
                      type="button"
                      onClick={() => handleRetrySync(order.id)}
                      disabled={syncingId === order.id}
                      className="font-bold text-[#0F7B33] hover:underline"
                    >
                      {syncingId === order.id ? 'در حال ثبت...' : 'تکمیل ثبت سفارش'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-xl max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tabular-nums">
                  جزئیات سفارش #{toPersianDigits(selectedOrder.orderNumber)}
                </h3>
                <p className="text-xs text-slate-500">{selectedOrder.createdAtLabel}</p>
              </div>
              <button
                type="button"
                aria-label="بستن جزئیات سفارش"
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {selectedOrder.items.map((item, idx) => (
                <div
                  key={`${item.productId}-${idx}`}
                  className="flex items-center justify-between bg-[#F7FAF8] rounded-2xl p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 overflow-hidden flex items-center justify-center">
                      <ProductVisual
                        image={item.image}
                        visualKey={item.visualKey}
                        name={item.name}
                      />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{item.name}</p>
                      <p className="text-slate-500 tabular-nums">
                        تعداد: {toPersianDigits(item.quantity)}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-[#0F7B33] tabular-nums">
                    {formatToman(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">آدرس</span>
                <span className="font-medium text-slate-800 text-left max-w-[220px]">
                  {selectedOrder.addressLine}
                </span>
              </div>
              {selectedOrder.deliveryMapUrl && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">موقعیت روی نقشه</span>
                  <a
                    href={selectedOrder.deliveryMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#0F7B33] hover:underline"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>مشاهده لوکیشن تحویل</span>
                  </a>
                </div>
              )}
              {(selectedOrder.deliveryDateLabel || selectedOrder.deliveryDateJalali) && (
                <div className="flex justify-between">
                  <span className="text-slate-500">تاریخ تحویل (شمسی)</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {selectedOrder.deliveryDateLabel ||
                      toPersianDigits(selectedOrder.deliveryDateJalali || '')}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">بازه زمانی تحویل</span>
                <span className="font-bold text-slate-800">
                  {selectedOrder.deliveryWindowLabel}
                </span>
              </div>
              {selectedOrder.deliveryCode && selectedOrder.status !== 'cancelled' && (
                <div className="flex items-center justify-between bg-[#E9F5EC] border border-[#CBE5D2] rounded-xl px-3 py-2 my-1">
                  <div>
                    <span className="font-extrabold text-[#0F7B33] block">کد تحویل ۴ رقمی</span>
                    <span className="text-[10px] text-slate-600">
                      هنگام تحویل سفارش به پیک ارائه دهید
                    </span>
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono text-base font-black text-[#0F7B33] tracking-widest bg-white px-2.5 py-1 rounded-lg border border-[#CBE5D2]"
                  >
                    {toPersianDigits(selectedOrder.deliveryCode)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">روش پرداخت</span>
                <span className="font-bold text-slate-800">
                  {selectedOrder.paymentMethodTitle}
                </span>
              </div>
              {selectedOrder.substitutionPolicy && (
                <div className="flex justify-between">
                  <span className="text-slate-500">سیاست جایگزینی کالا</span>
                  <span className="font-bold text-slate-800">
                    {getSubstitutionPolicyLabel(selectedOrder.substitutionPolicy)}
                  </span>
                </div>
              )}
              {selectedOrder.isOtherRecipient &&
                (selectedOrder.recipientName || selectedOrder.recipientPhone) && (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">تحویل‌گیرنده سفارش</span>
                    <span className="font-bold text-slate-800 text-left">
                      {selectedOrder.recipientName || 'شخص دیگر'}
                      {selectedOrder.recipientPhone ? (
                        <span dir="ltr" className="mr-1.5 font-mono text-[11px] text-slate-600">
                          ({selectedOrder.recipientPhone})
                        </span>
                      ) : null}
                    </span>
                  </div>
                )}
              {(selectedOrder.courierName || sanitizeSafeTelPhone(selectedOrder.courierPhone)) && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">پیک سفارش</span>
                  <div className="inline-flex items-center gap-2">
                    <span className="font-bold text-slate-800">
                      {selectedOrder.courierName || 'پیک زبیلو'}
                    </span>
                    {(() => {
                      const tel = sanitizeSafeTelPhone(selectedOrder.courierPhone);
                      return tel ? (
                        <a
                          href={`tel:${tel}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EBF4FF] text-[#1D63B8] font-bold hover:underline"
                        >
                          <PhoneCall className="w-3 h-3" />
                          <span>تماس</span>
                        </a>
                      ) : null;
                    })()}
                  </div>
                </div>
              )}
              {selectedOrder.gatewayTrackingNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500">کد رهگیری شاپرک</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-800">
                    {selectedOrder.gatewayTrackingNumber}
                  </span>
                </div>
              )}
              {selectedOrder.gatewayTransId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">شناسه تراکنش درگاه</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-800">
                    {selectedOrder.gatewayTransId}
                  </span>
                </div>
              )}
              {selectedOrder.gatewayBank && (
                <div className="flex justify-between">
                  <span className="text-slate-500">بانک صادرکننده</span>
                  <span className="font-bold text-slate-800">
                    {selectedOrder.gatewayBank}
                  </span>
                </div>
              )}
              {selectedOrder.gatewayCardNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500">شماره کارت</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-800">
                    {selectedOrder.gatewayCardNumber}
                  </span>
                </div>
              )}
              {typeof selectedOrder.bundleDiscountAmount === 'number' &&
                selectedOrder.bundleDiscountAmount > 0 && (
                  <div className="flex justify-between text-[#0F7B33]">
                    <span>تخفیف ترکیبی پکیج</span>
                    <span className="font-bold tabular-nums">
                      - {formatToman(selectedOrder.bundleDiscountAmount)}
                    </span>
                  </div>
                )}
              {typeof selectedOrder.walletUsed === 'number' && selectedOrder.walletUsed > 0 && (
                <div className="flex justify-between text-[#0F7B33]">
                  <span>کسر از کیف پول زبیلو</span>
                  <span className="font-bold tabular-nums">
                    - {formatToman(selectedOrder.walletUsed)}
                  </span>
                </div>
              )}
              {typeof selectedOrder.cashbackEarned === 'number' &&
                selectedOrder.cashbackEarned > 0 && (
                  <div className="flex justify-between text-[#0F7B33]">
                    <span>کش‌بک پاداش این سفارش</span>
                    <span className="font-bold tabular-nums">
                      + {formatToman(selectedOrder.cashbackEarned)}
                    </span>
                  </div>
                )}
              <div className="flex justify-between pt-2 border-t border-slate-100 text-sm">
                <span className="font-extrabold text-slate-900">مبلغ کل</span>
                <span className="font-black text-[#0F7B33] tabular-nums">
                  {formatToman(selectedOrder.totalAmount)}
                </span>
              </div>
            </div>

            {onReorderOrder && selectedOrder.items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const res = onReorderOrder(selectedOrder);
                  if (!res.ok && res.message) {
                    setOrderActionFeedback((prev) => ({
                      ...prev,
                      [selectedOrder.id]: res.message!,
                    }));
                  }
                  setSelectedOrder(null);
                }}
                className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#0A5F26] transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>خرید مجدد همه اقلام این سفارش</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
