import React from 'react';
import { Award, CheckCircle2, Crown, Gem, Lock, Shield, Sparkles, Star } from 'lucide-react';
import {
  formatNumericFa,
  formatToman,
  toPersianDigits,
  type LoyaltyTierInfo,
} from '../../lib/storeLogic';

interface LoyaltyTiersTabProps {
  tierInfo: LoyaltyTierInfo | null;
  loading: boolean;
  error?: string | null;
}

function renderTierIcon(icon: string) {
  switch (icon) {
    case 'crown':
      return <Crown className="w-5 h-5" />;
    case 'gem':
      return <Gem className="w-5 h-5" />;
    case 'star':
      return <Star className="w-5 h-5" />;
    case 'shield':
      return <Shield className="w-5 h-5" />;
    default:
      return <Award className="w-5 h-5" />;
  }
}

function metricLabel(metric: string, value: number): string {
  if (metric === 'lifetime_earned') return `${formatNumericFa(value)} امتیاز`;
  if (metric === 'qualifying_orders') return `${toPersianDigits(value)} سفارش`;
  return formatToman(value);
}

function formatDateFa(iso: string | null | undefined): string {
  if (!iso) return '';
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

export const LoyaltyTiersTab: React.FC<LoyaltyTiersTabProps> = ({ tierInfo, loading, error }) => {
  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
        در حال دریافت اطلاعات سطوح عضویت...
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-rose-50 rounded-3xl border border-rose-200 p-6 text-center text-xs text-rose-700 font-bold">
        {error}
      </div>
    );
  }
  if (!tierInfo || !tierInfo.enabled || tierInfo.tiers.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
          <Crown className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold text-slate-800">سیستم سطح‌بندی در حال آماده‌سازی است</p>
        <p className="text-[11px] text-slate-500">
          پس از فعال‌سازی توسط مدیریت، سطح فعلی و مزایای اختصاصی شما در این بخش نمایش داده می‌شود.
        </p>
      </div>
    );
  }

  const current = tierInfo.currentTier;
  const next = tierInfo.nextTier;
  const metric = tierInfo.evaluationMetric;

  return (
    <div className="space-y-4">
      {current && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: current.colorHex || '#0F7B33' }}
              >
                {renderTierIcon(current.icon)}
              </div>
              <div>
                <p className="text-[11px] text-slate-500">سطح فعلی عضویت شما</p>
                <h2 className="text-base font-black text-slate-900">{current.name}</h2>
              </div>
            </div>
            {current.earnBonusPercent > 0 && (
              <div className="rounded-full bg-[#EFF7F1] text-[#0F7B33] text-[11px] font-extrabold px-3 py-1">
                +{toPersianDigits(current.earnBonusPercent)}٪ امتیاز بیشتر
              </div>
            )}
          </div>

          {tierInfo.expiresAt && (
            <p className="text-[11px] text-slate-500">
              اعتبار سطح فعلی تا: <strong className="text-slate-700">{formatDateFa(tierInfo.expiresAt)}</strong>
            </p>
          )}

          {next ? (
            <div className="rounded-2xl bg-[#F7FBF8] border border-emerald-100 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-700">پیشرفت تا سطح {next.name}</span>
                <span className="text-[#0F7B33] tabular-nums">{toPersianDigits(tierInfo.progressPercent)}٪</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-emerald-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F7B33] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(4, tierInfo.progressPercent))}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-600 tabular-nums">
                فقط <strong>{metricLabel(metric, tierInfo.remainingToNext)}</strong> تا ارتقا به سطح{' '}
                <strong>{next.name}</strong> باقی مانده است.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-2 text-xs font-bold text-amber-800">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>تبریک! شما در بالاترین سطح باشگاه مشتریان زبیلو قرار دارید.</span>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900">مقایسه سطوح و مزایا</h3>
        <div className="space-y-2.5">
          {tierInfo.tiers.map((t) => {
            const isCurrent = current?.slug === t.slug;
            const isUnlocked = (current?.rankOrder ?? 1) >= t.rankOrder;
            const threshold =
              metric === 'lifetime_earned'
                ? t.minPoints
                : metric === 'qualifying_orders'
                  ? t.minOrders
                  : t.minSpent;

            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-3.5 transition ${
                  isCurrent
                    ? 'border-[#0F7B33] bg-[#F4FAF6]'
                    : isUnlocked
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200/70 bg-slate-50/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: t.colorHex || '#64748b' }}
                    >
                      {renderTierIcon(t.icon)}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900">{t.name}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-bold bg-[#0F7B33] text-white px-2 py-0.5 rounded-full">
                            سطح فعلی
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {threshold > 0 ? `شرط ورود: ${metricLabel(metric, threshold)}` : 'سطح پایه برای همه اعضا'}
                      </p>
                    </div>
                  </div>
                  {isUnlocked ? (
                    <CheckCircle2 className="w-4 h-4 text-[#0F7B33] shrink-0 mt-1" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                  {t.earnBonusPercent > 0 && (
                    <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      +{toPersianDigits(t.earnBonusPercent)}٪ امتیاز خرید
                    </span>
                  )}
                  {t.exclusiveDiscountPercent > 0 && (
                    <span className="px-2 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      {toPersianDigits(t.exclusiveDiscountPercent)}٪ تخفیف ویژه
                    </span>
                  )}
                  {t.occasionBonusPoints > 0 && (
                    <span className="px-2 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      {formatNumericFa(t.occasionBonusPoints)} امتیاز هدیه ارتقا
                    </span>
                  )}
                  {t.hasExclusiveCampaigns && (
                    <span className="px-2 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                      کمپین‌های اختصاصی
                    </span>
                  )}
                </div>
                {t.specialOffersNote && (
                  <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">{t.specialOffersNote}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
