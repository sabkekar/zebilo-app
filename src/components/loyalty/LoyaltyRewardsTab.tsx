import React, { useState } from 'react';
import { Check, Copy, Gift, Loader2, Lock, Sparkles, Tag } from 'lucide-react';
import {
  formatNumericFa,
  formatToman,
  toPersianDigits,
  type LoyaltyReward,
  type LoyaltyRewardRedemption,
} from '../../lib/storeLogic';

interface LoyaltyRewardsTabProps {
  enabled: boolean;
  pointsBalance: number;
  rewards: LoyaltyReward[];
  myRewards: LoyaltyRewardRedemption[];
  loading: boolean;
  error?: string | null;
  onRedeem: (rewardId: number) => Promise<{
    ok: boolean;
    message?: string;
    redemption?: LoyaltyRewardRedemption | null;
  }>;
}

const REWARD_TYPE_LABEL: Record<string, string> = {
  coupon_fixed: 'کد تخفیف نقدی',
  coupon_percent: 'کد تخفیف درصدی',
  free_shipping: 'ارسال رایگان',
  gift_product: 'محصول هدیه',
  bonus_points: 'امتیاز هدیه',
  vip_offer: 'پیشنهاد ویژه VIP',
};

function formatRewardValue(r: LoyaltyReward): string {
  if (r.rewardType === 'coupon_percent') return `${toPersianDigits(r.valuePercent)}٪ تخفیف`;
  if (r.rewardType === 'free_shipping') return 'ارسال رایگان سفارش';
  if (r.rewardType === 'bonus_points') return `${formatNumericFa(r.valueAmount)} امتیاز هدیه`;
  if (r.rewardType === 'coupon_fixed') return formatToman(r.valueAmount);
  return r.title;
}

export const LoyaltyRewardsTab: React.FC<LoyaltyRewardsTabProps> = ({
  enabled,
  pointsBalance,
  rewards,
  myRewards,
  loading,
  error,
  onRedeem,
}) => {
  const [confirmReward, setConfirmReward] = useState<LoyaltyReward | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleConfirmRedeem = async () => {
    if (!confirmReward || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onRedeem(confirmReward.id);
      if (res.ok) {
        setFeedback({
          ok: true,
          text: res.redemption?.couponCode
            ? `جایزه با موفقیت فعال شد! کد تخفیف شما: ${res.redemption.couponCode}`
            : 'جایزه با موفقیت دریافت و در لیست جوایز من ثبت شد.',
        });
        setConfirmReward(null);
      } else {
        setFeedback({ ok: false, text: res.message || 'خطا در دریافت جایزه. لطفاً دوباره تلاش کنید.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
        در حال دریافت فروشگاه جوایز...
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
  if (!enabled) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
          <Gift className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold text-slate-800">فروشگاه جوایز غیرفعال است</p>
        <p className="text-[11px] text-slate-500">
          همچنان می‌توانید از امتیازهای خود برای تخفیف مستقیم در سبد خرید استفاده کنید.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Available Rewards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-slate-900">جوایز قابل دریافت</h2>
          <span className="text-[11px] font-bold text-[#0F7B33] tabular-nums">
            موجودی شما: {formatNumericFa(pointsBalance)} امتیاز
          </span>
        </div>

        {rewards.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
            در حال حاضر جایزه‌ای در فروشگاه تعریف نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {rewards.map((r) => {
              const affordable = r.canAfford ?? pointsBalance >= r.pointsCost;
              const tierOk = r.tierEligible ?? true;
              const canClaim = r.inStock && affordable && tierOk;

              return (
                <div
                  key={r.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0">
                        <Tag className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {REWARD_TYPE_LABEL[r.rewardType] || r.rewardType}
                          </span>
                          {!r.isUnlimitedStock && (
                            <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                              موجودی: {formatNumericFa(r.stockRemaining)}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900">{r.title}</h3>
                        <p className="text-[11px] text-[#0F7B33] font-bold">{formatRewardValue(r)}</p>
                        {r.description && (
                          <p className="text-[11px] text-slate-500 leading-relaxed">{r.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-center rounded-2xl bg-sky-50 border border-sky-200 px-3 py-1.5">
                      <p className="text-xs font-black text-sky-800 tabular-nums">
                        {formatNumericFa(r.pointsCost)}
                      </p>
                      <p className="text-[9px] font-bold text-sky-700">امتیاز</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <div className="text-[10px] text-slate-500">
                      {!tierOk ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                          <Lock className="w-3 h-3" /> نیازمند سطح بالاتر (رتبه {toPersianDigits(r.minTierRank)})
                        </span>
                      ) : !r.inStock ? (
                        <span className="text-rose-600 font-bold">ناموجود</span>
                      ) : r.minOrderAmount > 0 ? (
                        <span>حداقل سفارش: {formatToman(r.minOrderAmount)}</span>
                      ) : (
                        <span>اعتبار کد: {toPersianDigits(r.couponExpiryDays)} روز</span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={() => {
                        setFeedback(null);
                        setConfirmReward(r);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                        canClaim
                          ? 'bg-[#0F7B33] text-white hover:bg-[#0B6328]'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {!tierOk ? 'نیازمند سطح بالاتر' : !r.inStock ? 'ناموجود' : affordable ? 'دریافت جایزه' : 'امتیاز ناکافی'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* My Claimed Rewards */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0F7B33]" />
          <h3 className="text-sm font-extrabold text-slate-900">جوایز دریافت‌شده من</h3>
        </div>
        {myRewards.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">هنوز جایزه‌ای دریافت نکرده‌اید.</p>
        ) : (
          <div className="space-y-2">
            {myRewards.map((item) => (
              <div
                key={item.redemptionUid}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{item.rewardTitle}</p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    هزینه: {formatNumericFa(item.pointsSpent)} امتیاز
                  </p>
                </div>
                {item.couponCode ? (
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.couponCode!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs font-black text-[#0F7B33] shrink-0"
                    dir="ltr"
                  >
                    {copiedCode === item.couponCode ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{item.couponCode}</span>
                  </button>
                ) : (
                  <span className="text-[10px] font-bold text-slate-600 px-2 py-1 rounded-full bg-white border border-slate-200">
                    {item.status === 'fulfilled' ? 'اعمال شد' : 'در حال پیگیری'}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Dialog before spending points */}
      {confirmReward && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="reward-redeem-confirm-modal"
        >
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-4 shadow-xl" dir="rtl">
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900">تأیید دریافت جایزه</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                آیا مطمئن هستید که می‌خواهید{' '}
                <strong className="text-slate-900">{formatNumericFa(confirmReward.pointsCost)} امتیاز</strong>{' '}
                برای دریافت <strong>«{confirmReward.title}»</strong> کسر شود؟
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmRedeem()}
                className="flex-1 py-2.5 rounded-xl bg-[#0F7B33] hover:bg-[#0B6328] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>تأیید و دریافت</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmReward(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
