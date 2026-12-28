import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Gift,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_LOYALTY_CONFIG,
  formatNumericFa,
  formatToman,
  getLoyaltyTxTypeMeta,
  toPersianDigits,
  type LoyaltyConfig,
  type LoyaltySummaryResponse,
  type LoyaltyTransaction,
} from '../lib/storeLogic';
import { getLoyaltySummary } from '../lib/zabiloApi';

interface LoyaltyClubViewProps {
  userName: string;
  walletBalance: number;
  remoteLoyaltyConfig?: LoyaltyConfig;
  initialSummary?: LoyaltySummaryResponse | null;
  onSummaryUpdated?: (summary: LoyaltySummaryResponse) => void;
  onBack: () => void;
  onOpenWallet?: () => void;
}

type HistoryFilter = '' | 'earned' | 'spent' | 'revoked';

function formatPersianDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatPersianDateOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const LoyaltyClubView: React.FC<LoyaltyClubViewProps> = ({
  userName,
  walletBalance,
  remoteLoyaltyConfig,
  initialSummary,
  onSummaryUpdated,
  onBack,
  onOpenWallet,
}) => {
  const [summary, setSummary] = useState<LoyaltySummaryResponse | null>(initialSummary || null);
  const [filter, setFilter] = useState<HistoryFilter>('');
  const [loading, setLoading] = useState<boolean>(!initialSummary);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadData = async (selectedFilter: HistoryFilter, isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getLoyaltySummary(selectedFilter);
      setSummary(data);
      if (data.ok && selectedFilter === '') {
        onSummaryUpdated?.(data);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData(filter, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const config = summary?.config?.enabled
    ? summary.config
    : remoteLoyaltyConfig || summary?.config || DEFAULT_LOYALTY_CONFIG;
  const account = summary?.account;
  const pointsBalance = account?.pointsBalance ?? 0;
  const estimatedDiscount = summary?.estimatedDiscountToman ?? 0;
  const transactions: LoyaltyTransaction[] = summary?.transactions || [];
  const separateWallet =
    typeof summary?.walletBalanceSeparate === 'number'
      ? summary.walletBalanceSeparate
      : walletBalance;

  const faqs = [
    {
      q: 'امتیاز خرید چه زمانی به حساب من اضافه می‌شود؟',
      a: 'امتیاز هر سفارش فقط پس از تکمیل نهایی و تحویل سفارش (وضعیت Completed) محاسبه و به‌صورت خودکار در حساب باشگاه شما ثبت می‌شود.',
    },
    {
      q: 'آیا امتیاز باشگاه مشتریان همان موجودی کیف پول است؟',
      a: 'خیر. امتیاز باشگاه مشتریان کاملاً مستقل از موجودی کیف پول تومانی و کش‌بک است. می‌توانید در زمان ثبت سفارش به‌دلخواه از امتیاز، کیف پول یا هر دو استفاده کنید.',
    },
    {
      q: 'اگر سفارشم لغو یا مرجوع شود چه اتفاقی می‌افتد؟',
      a: 'در صورت لغو سفارش، امتیاز مصرف‌شده به حساب شما برگردانده می‌شود و اگر سفارشی پس از دریافت امتیاز مرجوع شود (کامل یا جزئی)، امتیاز دریافتی متناسب با مبلغ بازپرداخت اصلاح خواهد شد.',
    },
    {
      q: 'آیا امتیازها تاریخ انقضا دارند؟',
      a:
        config.pointsExpiryDays > 0
          ? `بله، مهلت استفاده از هر امتیاز دریافتی ${toPersianDigits(config.pointsExpiryDays)} روز پس از ثبت آن است.`
          : 'در حال حاضر امتیازهای باشگاه مشتریان زبیلو بدون محدودیت زمانی هستند.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F8F6] pb-28" dir="rtl" data-testid="loyalty-club-view">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/70 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 shrink-0 transition"
            aria-label="بازگشت"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 truncate">
              {config.clubTitle || 'باشگاه مشتریان زبیلو'}
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              امتیاز خرید، تخفیف نقدی و تاریخچه تراکنش‌ها
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData(filter, true)}
          disabled={refreshing}
          className="w-9 h-9 rounded-full bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0 hover:bg-[#E1F1E6] transition"
          aria-label="بروزرسانی"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Hero Summary Card */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#0F7B33] via-[#138A3C] to-[#0B6328] text-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/15 px-2.5 py-1 rounded-full">
                <Award className="w-3.5 h-3.5" />
                <span>{userName || 'عضو زبیلو'}</span>
              </div>
              <p className="text-xs text-emerald-100 pt-1">موجودی امتیاز باشگاه شما</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black tabular-nums" data-testid="loyalty-points-balance">
                  {formatNumericFa(pointsBalance)}
                </span>
                <span className="text-sm font-bold text-emerald-100">امتیاز</span>
              </div>
              <p className="text-[11px] text-emerald-50/90 tabular-nums">
                ارزش تخفیف تقریبی: <strong className="text-white">{formatToman(estimatedDiscount)}</strong>
              </p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-7 h-7 text-amber-300" />
            </div>
          </div>

          {!config.enabled && (
            <div className="mt-3 rounded-2xl bg-amber-400/20 border border-amber-200/40 px-3 py-2 text-[11px] font-bold text-amber-50">
              باشگاه مشتریان در حال حاضر در حالت آماده‌سازی است. پس از فعال‌سازی توسط مدیریت، امتیاز خریدهای تکمیل‌شده اینجا نمایش داده می‌شود.
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-white/15 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-white/10 p-2.5">
              <p className="text-[10px] text-emerald-100">خرید واجد شرایط</p>
              <p className="text-sm font-extrabold tabular-nums mt-0.5">
                {formatToman(account?.qualifyingSpent ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 p-2.5">
              <p className="text-[10px] text-emerald-100">سفارش‌های تکمیل‌شده</p>
              <p className="text-sm font-extrabold tabular-nums mt-0.5">
                {toPersianDigits(account?.qualifyingOrders ?? 0)} سفارش
              </p>
            </div>
          </div>
        </div>

        {/* Strict Separation Notice: Wallet Balance beside Loyalty Points */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900">موجودی کیف پول (حساب جداگانه)</p>
              <p className="text-[11px] text-slate-500">
                کیف پول تومانی و کش‌بک با امتیاز باشگاه ادغام نمی‌شوند
              </p>
            </div>
          </div>
          <div className="text-left shrink-0">
            <p className="text-sm font-black text-[#0F7B33] tabular-nums">
              {formatToman(separateWallet)}
            </p>
            {onOpenWallet && (
              <button
                type="button"
                onClick={onOpenWallet}
                className="text-[11px] font-bold text-[#0F7B33] underline-offset-2 hover:underline"
              >
                مشاهده کیف پول
              </button>
            )}
          </div>
        </div>

        {/* Earning & Redemption Rules Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#0F7B33]" />
            <h2 className="text-sm font-extrabold text-slate-900">قوانین فعلی امتیازدهی و مصرف</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-2xl bg-[#F7FBF8] border border-emerald-100 p-3 space-y-1">
              <p className="font-bold text-[#0F7B33]">نرخ دریافت امتیاز</p>
              <p className="text-slate-700 leading-relaxed tabular-nums">
                به ازای هر <strong>{formatToman(config.earnAmountStepToman)}</strong> خرید واجد شرایط،{' '}
                <strong>{toPersianDigits(config.earnPointsPerStep)} امتیاز</strong> دریافت می‌کنید.
              </p>
              {config.minOrderAmountToman > 0 && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  حداقل مبلغ سفارش: {formatToman(config.minOrderAmountToman)}
                </p>
              )}
              {config.maxPointsPerOrder > 0 && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  سقف امتیاز هر سفارش: {formatNumericFa(config.maxPointsPerOrder)} امتیاز
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3 space-y-1">
              <p className="font-bold text-sky-800">نرخ تبدیل به تخفیف</p>
              <p className="text-slate-700 leading-relaxed tabular-nums">
                هر <strong>{formatNumericFa(config.redeemPointsStep)} امتیاز</strong> معادل{' '}
                <strong>{formatToman(config.redeemTomanPerStep)}</strong> تخفیف مستقیم روی سفارش است.
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                حداقل مصرف: {formatNumericFa(config.minRedeemPoints)} امتیاز
                {config.maxRedeemPercentOfOrder > 0 && config.maxRedeemPercentOfOrder < 100
                  ? ` · سقف ${toPersianDigits(config.maxRedeemPercentOfOrder)}٪ سفارش`
                  : ''}
              </p>
              {config.maxRedeemTomanPerOrder > 0 && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  سقف تخفیف هر سفارش: {formatToman(config.maxRedeemTomanPerOrder)}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {config.pointsExpiryDays > 0
                ? `مدت اعتبار هر امتیاز دریافتی: ${toPersianDigits(config.pointsExpiryDays)} روز پس از تکمیل سفارش`
                : 'امتیازهای باشگاه مشتریان بدون تاریخ انقضا هستند.'}
            </span>
          </div>
        </div>

        {/* Points History Ledger */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-extrabold text-slate-900">تاریخچه تراکنش‌های امتیاز</h2>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: '', label: 'همه' },
                  { id: 'earned', label: 'دریافتی' },
                  { id: 'spent', label: 'مصرف‌شده' },
                  { id: 'revoked', label: 'لغو/اصلاح' },
                ] as Array<{ id: HistoryFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id || 'all'}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[#0F7B33] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F7B33]" />
              <span>در حال دریافت تاریخچه امتیازها...</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-slate-700">هنوز تراکنش امتیازی ثبت نشده است</p>
              <p className="text-[11px] text-slate-500">
                پس از تکمیل اولین سفارش واجد شرایط، امتیاز شما در اینجا ثبت خواهد شد.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.map((tx) => {
                const meta = getLoyaltyTxTypeMeta(tx.type);
                const isPositive = tx.points >= 0;
                return (
                  <div key={tx.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {tx.orderId ? (
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            سفارش #{toPersianDigits(tx.orderId)}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs font-bold text-slate-800 leading-snug">{tx.reason}</p>
                      <div className="flex items-center gap-3 text-[10px] text-slate-400 flex-wrap">
                        <span>{formatPersianDateTime(tx.createdAt)}</span>
                        {tx.expiresAt && tx.type === 'earn' && (
                          <span>اعتبار تا {formatPersianDateOnly(tx.expiresAt)}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-left shrink-0 space-y-0.5">
                      <p className={`text-sm font-black tabular-nums ${meta.signClass}`} dir="ltr">
                        {isPositive ? '+' : ''}
                        {formatNumericFa(tx.points)}
                      </p>
                      {tx.discountToman && tx.discountToman > 0 ? (
                        <p className="text-[10px] text-sky-700 font-bold tabular-nums">
                          تخفیف {formatToman(tx.discountToman)}
                        </p>
                      ) : null}
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        مانده: {formatNumericFa(tx.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* FAQ */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2">
          <div className="flex items-center gap-2 pb-1">
            <HelpCircle className="w-4 h-4 text-[#0F7B33]" />
            <h2 className="text-sm font-extrabold text-slate-900">سوالات متداول باشگاه مشتریان</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <button
                  key={item.q}
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full text-right py-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                  {isOpen && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">{item.a}</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pb-4">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>تمامی محاسبات امتیاز و تخفیف به‌صورت امن در سرور انجام می‌شود</span>
        </div>
        <div className="sr-only">
          <CheckCircle2 />
        </div>
      </div>
    </div>
  );
};
