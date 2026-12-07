import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Headphones,
  Hourglass,
  MapPin,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatToman,
  toPersianDigits,
  type AppOrder,
  type OrderStatus,
} from '../lib/storeLogic';
import { ProductVisual, ZabiloBasketBadgeIcon } from './ZabiloVisuals';

interface OrdersViewProps {
  orders: AppOrder[];
  cartUnits: number;
  initialFilter?: OrderStatus | 'all';
  onOpenCart: () => void;
  onSyncOrderToWp: (orderId: string) => Promise<void>;
  onRefreshOrders: () => void;
}

const FILTER_TABS: Array<{ id: OrderStatus | 'all'; label: string }> = [
  { id: 'all', label: 'همه سفارش‌ها' },
  { id: 'processing', label: 'در حال پردازش' },
  { id: 'shipping', label: 'در حال ارسال' },
  { id: 'completed', label: 'تکمیل شده' },
  { id: 'cancelled', label: 'لغو شده' },
];

function getStatusBadge(status: OrderStatus) {
  switch (status) {
    case 'completed':
      return {
        label: 'تکمیل شده',
        cls: 'bg-[#E9F5EC] text-[#0F7B33]',
        Icon: CheckCircle2,
      };
    case 'shipping':
      return {
        label: 'در حال ارسال',
        cls: 'bg-[#EBF4FF] text-[#1D63B8]',
        Icon: Truck,
      };
    case 'processing':
      return {
        label: 'در حال پردازش',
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
  onOpenCart,
  onSyncOrderToWp,
  onRefreshOrders,
}) => {
  const [filter, setFilter] = useState<OrderStatus | 'all'>(initialFilter);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AppOrder | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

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

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <ZabiloBasketBadgeIcon count={cartUnits} onClick={onOpenCart} />

        <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
          سفارش‌های من
        </h1>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefreshOrders}
            aria-label="بروزرسانی وضعیت سفارش‌ها"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-600 hover:bg-white"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="جستجو در سفارش‌ها"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-700 hover:bg-white"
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

            return (
              <article
                key={order.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs"
              >
                {/* Top row: Order number + status */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 tabular-nums">
                      شماره سفارش: {toPersianDigits(order.orderNumber)}
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {order.createdAtLabel}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold shrink-0 ${badge.cls}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{badge.label}</span>
                  </span>
                </div>

                {/* Middle row: Price + Thumbnails OR Cancel note */}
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#C6E2CE] text-[11px] sm:text-xs font-bold text-[#0F7B33] hover:bg-[#EFF7F1] whitespace-nowrap transition"
                    >
                      <span>مشاهده جزئیات</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {order.status === 'cancelled' ? (
                    <div className="flex-1 max-w-[230px] rounded-2xl bg-[#FFF4F4] border border-[#FDE2E2] p-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#D9382E]">
                          سفارش شما لغو شده است.
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          در صورت نیاز با پشتیبانی تماس بگیرید.
                        </p>
                      </div>
                      <Headphones className="w-5 h-5 text-[#D9382E] shrink-0" />
                    </div>
                  ) : (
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
                  )}
                </div>

                {/* Footer row: Delivery time + Payment */}
                {order.status !== 'cancelled' && (
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0F7B33]" />
                      <span>زمان تحویل: {order.deliveryWindowLabel}</span>
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#0F7B33]" />
                      <span>{order.paymentMethodTitle}</span>
                    </div>
                  </div>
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
              <div className="flex justify-between">
                <span className="text-slate-500">روش پرداخت</span>
                <span className="font-bold text-slate-800">
                  {selectedOrder.paymentMethodTitle}
                </span>
              </div>
              {typeof selectedOrder.walletUsed === 'number' && selectedOrder.walletUsed > 0 && (
                <div className="flex justify-between text-[#0F7B33]">
                  <span>کسر از کیف پول زبیلو</span>
                  <span className="font-bold tabular-nums">
                    - {formatToman(selectedOrder.walletUsed)}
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
          </div>
        </div>
      )}
    </div>
  );
};
