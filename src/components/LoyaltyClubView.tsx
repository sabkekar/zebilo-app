import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Crown,
  Gift,
  HelpCircle,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_LOYALTY_CONFIG,
  formatNumericFa,
  formatToman,
  getLoyaltyTxTypeMeta,
  toPersianDigits,
  type AppProduct,
  type LoyaltyCampaign,
  type LoyaltyConfig,
  type LoyaltyMission,
  type LoyaltyReward,
  type LoyaltyRewardRedemption,
  type LoyaltySummaryResponse,
  type LoyaltyTierInfo,
  type LoyaltyTransaction,
} from '../lib/storeLogic';
import {
  getLoyaltyMissions,
  getLoyaltyRewards,
  getLoyaltySummary,
  getLoyaltyTiers,
  getMyLoyaltyRewards,
  redeemLoyaltyReward,
} from '../lib/zabiloApi';
import { LoyaltyMissionsTab } from './loyalty/LoyaltyMissionsTab';
import { LoyaltyRewardsTab } from './loyalty/LoyaltyRewardsTab';
import { SmartRecommendationsShelf } from './SmartRecommendationsShelf';
import { LoyaltyTiersTab } from './loyalty/LoyaltyTiersTab';
import { LoyaltyPhase3Tab } from './loyalty/LoyaltyPhase3Tab';

interface LoyaltyClubViewProps {
  userName: string;
  walletBalance: number;
  remoteLoyaltyConfig?: LoyaltyConfig;
  initialSummary?: LoyaltySummaryResponse | null;
  onSummaryUpdated?: (summary: LoyaltySummaryResponse) => void;
  onBack: () => void;
  onOpenWallet?: () => void;
  products?: AppProduct[];
  cartQuantities?: Record<number, number>;
  onChangeCartQty?: (product: AppProduct, delta: number) => void;
  onOpenProduct?: (product: AppProduct) => void;
}

type ClubTab = 'overview' | 'tiers' | 'missions' | 'rewards' | 'phase3' | 'history';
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
  products,
  cartQuantities,
  onChangeCartQty,
  onOpenProduct,
}) => {
  const [activeTab, setActiveTab] = useState<ClubTab>('overview');
  const [summary, setSummary] = useState<LoyaltySummaryResponse | null>(initialSummary || null);
  const [filter, setFilter] = useState<HistoryFilter>('');
  const [loading, setLoading] = useState<boolean>(!initialSummary);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Phase 2 tab data
  const [tierInfo, setTierInfo] = useState<LoyaltyTierInfo | null>(initialSummary?.tier ?? null);
  const [tiersLoading, setTiersLoading] = useState(false);
  const [missionsEnabled, setMissionsEnabled] = useState(false);
  const [missions, setMissions] = useState<LoyaltyMission[]>([]);
  const [missionsLoading, setMissionsLoading] = useState(false);
  const [rewardsEnabled, setRewardsEnabled] = useState(false);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [myRewards, setMyRewards] = useState<LoyaltyRewardRedemption[]>([]);
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [tabError, setTabError] = useState<string | null>(null);

  const loadSummary = async (selectedFilter: HistoryFilter, isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getLoyaltySummary(selectedFilter);
      setSummary(data);
      if (data.tier) setTierInfo(data.tier);
      if (data.ok && selectedFilter === '') {
        onSummaryUpdated?.(data);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadTiers = async () => {
    setTiersLoading(true);
    setTabError(null);
    try {
      const data = await getLoyaltyTiers();
      setTierInfo(data);
    } catch {
      setTabError('عدم دریافت اطلاعات سطوح عضویت.');
    } finally {
      setTiersLoading(false);
    }
  };

  const loadMissions = async () => {
    setMissionsLoading(true);
    setTabError(null);
    try {
      const data = await getLoyaltyMissions();
      setMissionsEnabled(Boolean(data.enabled));
      setMissions(data.missions || []);
    } catch {
      setTabError('عدم دریافت فهرست مأموریت‌ها.');
    } finally {
      setMissionsLoading(false);
    }
  };

  const loadRewards = async () => {
    setRewardsLoading(true);
    setTabError(null);
    try {
      const [rewRes, mineRes] = await Promise.all([getLoyaltyRewards(), getMyLoyaltyRewards()]);
      setRewardsEnabled(Boolean(rewRes.enabled));
      setRewards(rewRes.rewards || []);
      setMyRewards(mineRes.redemptions || []);
    } catch {
      setTabError('عدم دریافت فروشگاه جوایز.');
    } finally {
      setRewardsLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary(filter, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  useEffect(() => {
    setTabError(null);
    if (activeTab === 'tiers') void loadTiers();
    if (activeTab === 'missions') void loadMissions();
    if (activeTab === 'rewards') void loadRewards();
  }, [activeTab]);

  const handleRefresh = () => {
    void loadSummary(filter, true);
    if (activeTab === 'tiers') void loadTiers();
    if (activeTab === 'missions') void loadMissions();
    if (activeTab === 'rewards') void loadRewards();
  };

  const handleRedeemReward = async (rewardId: number) => {
    const idemKey = `ui_${rewardId}_${Date.now()}`;
    const res = await redeemLoyaltyReward(rewardId, idemKey);
    if (res.ok) {
      await Promise.all([loadSummary('', true), loadRewards()]);
    }
    return res;
  };

  const config = summary?.config?.enabled
    ? summary.config
    : remoteLoyaltyConfig || summary?.config || DEFAULT_LOYALTY_CONFIG;
  const account = summary?.account;
  const pointsBalance = account?.pointsBalance ?? 0;
  const estimatedDiscount = summary?.estimatedDiscountToman ?? 0;
  const transactions: LoyaltyTransaction[] = summary?.transactions || [];
  const activeCampaigns: LoyaltyCampaign[] = summary?.activeCampaigns || [];
  const separateWallet =
    typeof summary?.walletBalanceSeparate === 'number'
      ? summary.walletBalanceSeparate
      : walletBalance;

  const currentTier = tierInfo?.currentTier;
  const nextTier = tierInfo?.nextTier;

  const navTabs: Array<{ id: ClubTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'مرور کلی', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'tiers', label: 'سطح عضویت', icon: <Crown className="w-3.5 h-3.5" /> },
    { id: 'missions', label: 'مأموریت‌ها', icon: <Target className="w-3.5 h-3.5" /> },
    { id: 'rewards', label: 'جوایز', icon: <Gift className="w-3.5 h-3.5" /> },
    { id: 'phase3', label: 'گردونه و جوایز ویژه', icon: <Trophy className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'تاریخچه', icon: <History className="w-3.5 h-3.5" /> },
  ];

  const faqs = [
    {
      q: 'امتیاز خرید چه زمانی به حساب من اضافه می‌شود؟',
      a: 'امتیاز هر سفارش فقط پس از تکمیل نهایی و تحویل سفارش (وضعیت Completed) محاسبه و به‌صورت خودکار در حساب باشگاه شما ثبت می‌شود.',
    },
    {
      q: 'آیا امتیاز باشگاه مشتریان همان موجودی کیف پول است؟',
      a: 'خیر. امتیاز باشگاه مشتریان کاملاً مستقل از موجودی کیف پول تومانی و کش‌بک است. در زمان ثبت سفارش می‌توانید به‌دلخواه از امتیاز، کیف پول یا هر دو استفاده کنید.',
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
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/70">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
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
                امتیاز، سطوح عضویت، مأموریت‌ها و فروشگاه جوایز
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="w-9 h-9 rounded-full bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0 hover:bg-[#E1F1E6] transition"
            aria-label="بروزرسانی"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Phase 2 Navigation Tabs */}
        <div className="px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              data-testid={`loyalty-tab-${t.id}`}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold whitespace-nowrap transition shrink-0 ${
                activeTab === t.id
                  ? 'bg-[#0F7B33] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Hero Summary Card (always visible on Overview) */}
        {activeTab === 'overview' && (
          <>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#0F7B33] via-[#138A3C] to-[#0B6328] text-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-white/15 px-2.5 py-1 rounded-full">
                      <Award className="w-3.5 h-3.5" />
                      <span>{userName || 'عضو زبیلو'}</span>
                    </span>
                    {currentTier && tierInfo?.enabled && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full border border-white/30"
                        style={{ backgroundColor: currentTier.colorHex || 'rgba(255,255,255,0.2)' }}
                      >
                        <Crown className="w-3 h-3" />
                        <span>سطح {currentTier.name}</span>
                      </span>
                    )}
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

              {tierInfo?.enabled && nextTier && (
                <button
                  type="button"
                  onClick={() => setActiveTab('tiers')}
                  className="mt-3 w-full text-right rounded-2xl bg-white/10 hover:bg-white/15 p-2.5 space-y-1.5 transition"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>پیشرفت تا سطح {nextTier.name}</span>
                    <span className="tabular-nums">{toPersianDigits(tierInfo.progressPercent)}٪</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-300 transition-all"
                      style={{ width: `${Math.min(100, Math.max(4, tierInfo.progressPercent))}%` }}
                    />
                  </div>
                </button>
              )}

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

            {/* Phase 2 Quick Access Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('missions')}
                className="bg-white rounded-3xl border border-slate-200/80 p-3.5 text-right hover:border-emerald-300 transition flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-1.5">
                    <Target className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-extrabold text-slate-900">مأموریت‌ها</p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    {summary?.missionsSummary?.enabled
                      ? `${toPersianDigits(summary.missionsSummary.completed)} از ${toPersianDigits(summary.missionsSummary.total)} تکمیل`
                      : 'دریافت امتیاز اضافه'}
                  </p>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rewards')}
                className="bg-white rounded-3xl border border-slate-200/80 p-3.5 text-right hover:border-emerald-300 transition flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-1.5">
                    <Gift className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-extrabold text-slate-900">فروشگاه جوایز</p>
                  <p className="text-[10px] text-slate-500">کد تخفیف و هدایا</p>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>

            {/* Active Bonus Campaigns Preview */}
            {activeCampaigns.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-extrabold text-slate-900">کمپین‌های تشویقی فعال</h2>
                </div>
                <div className="space-y-2">
                  {activeCampaigns.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">{c.name}</p>
                        {c.description && (
                          <p className="text-[11px] text-slate-600 line-clamp-2">{c.description}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-black px-2.5 py-1 tabular-nums">
                        {c.bonusMultiplier > 1
                          ? `${toPersianDigits(c.bonusMultiplier)}× امتیاز`
                          : `+${formatNumericFa(c.bonusFixedPoints)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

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

            {/* Smart CRM Recommendations (auto-hidden when disabled or empty) */}
            <SmartRecommendationsShelf
              placement="loyalty"
              title="پیشنهادهای ویژه برای اعضای باشگاه"
              products={products}
              cartQuantities={cartQuantities}
              onChangeCartQty={onChangeCartQty}
              onOpenProduct={onOpenProduct}
            />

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
          </>
        )}

        {activeTab === 'tiers' && (
          <LoyaltyTiersTab tierInfo={tierInfo} loading={tiersLoading} error={tabError} />
        )}

        {activeTab === 'missions' && (
          <LoyaltyMissionsTab
            enabled={missionsEnabled}
            missions={missions}
            loading={missionsLoading}
            error={tabError}
          />
        )}

        {activeTab === 'rewards' && (
          <LoyaltyRewardsTab
            enabled={rewardsEnabled}
            pointsBalance={pointsBalance}
            rewards={rewards}
            myRewards={myRewards}
            loading={rewardsLoading}
            error={tabError}
            onRedeem={handleRedeemReward}
          />
        )}

        {activeTab === 'phase3' && (
          <LoyaltyPhase3Tab
            onPointsBalanceChange={(nextBal) => {
              setSummary((prev) =>
                prev && prev.account && prev.account.pointsBalance !== nextBal
                  ? { ...prev, account: { ...prev.account, pointsBalance: nextBal } }
                  : prev
              );
            }}
          />
        )}

        {activeTab === 'history' && (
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
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pb-4">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>تمامی محاسبات امتیاز، سطح عضویت و جوایز به‌صورت امن در سرور انجام می‌شود</span>
        </div>
      </div>
    </div>
  );
};
