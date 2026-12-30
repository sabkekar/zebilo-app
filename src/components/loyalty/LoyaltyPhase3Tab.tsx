import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Cake,
  CalendarDays,
  CalendarHeart,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crown,
  Gift,
  History,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Share2,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  filterUnifiedHistory,
  sortCalendarEvents,
  validateBirthDate,
  type AchievementItem,
  type CalendarEventItem,
  type ChainMissionItem,
  type CommunityChallengeItem,
  type HonoraryBadgeItem,
  type LoyaltyRuleItem,
  type OccasionItem,
  type UnifiedHistoryItem,
  type VipBenefitRow,
  type WheelViewModel,
} from '../../lib/loyaltyPhase3Logic';
import { formatNumericFa, toPersianDigits } from '../../lib/storeLogic';
import {
  claimLoyaltyChallenge,
  claimLoyaltyOccasion,
  getLoyaltyAchievements,
  getLoyaltyBadges,
  getLoyaltyCalendar,
  getLoyaltyPhase3Hub,
  getLoyaltyRulesCenter,
  getLoyaltyUnifiedHistory,
  saveLoyaltyBirthday,
} from '../../lib/zabiloApi';
import { LuckyWheelCard } from './LuckyWheelCard';

interface LoyaltyPhase3TabProps {
  onPointsBalanceChange?: (newBalance: number) => void;
}

type HubData = Awaited<ReturnType<typeof getLoyaltyPhase3Hub>>;

const OCCASION_LABELS: Record<string, string> = {
  nowruz: 'عید نوروز',
  yalda: 'شب یلدا',
  mothers_day: 'روز مادر',
  fathers_day: 'روز پدر',
  customer_day: 'روز مشتری',
  app_anniversary: 'سالگرد اپلیکیشن',
  user_anniversary: 'سالگرد عضویت',
  custom: 'مناسبت ویژه',
};

const VIP_TIER_LABELS: Record<string, string> = {
  bronze: 'برنزی',
  silver: 'نقره‌ای',
  gold: 'طلایی',
  platinum: 'پلاتینیوم',
  diamond: 'الماس',
};

const HISTORY_FILTER_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'earn', label: 'کسب امتیاز' },
  { id: 'spend', label: 'مصرف' },
  { id: 'wheel', label: 'گردونه' },
  { id: 'achievement', label: 'دستاورد' },
  { id: 'birthday', label: 'تولد' },
  { id: 'occasion', label: 'مناسبت' },
  { id: 'referral', label: 'دعوت' },
  { id: 'challenge', label: 'چالش' },
];

function formatDateFa(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatRewardShort(type: string, value: number): string {
  if (type === 'points' || type === 'bonus_points') return `${formatNumericFa(value)} امتیاز`;
  if (type === 'coupon_percent') return `${toPersianDigits(value)}٪ تخفیف`;
  if (type === 'coupon_fixed') return `${formatNumericFa(value)} تومان تخفیف`;
  if (type === 'free_shipping') return 'ارسال رایگان';
  if (type === 'free_spin') return `${toPersianDigits(value)} شانس گردونه`;
  return 'جایزه ویژه';
}

export const LoyaltyPhase3Tab: React.FC<LoyaltyPhase3TabProps> = ({ onPointsBalanceChange }) => {
  const [hub, setHub] = useState<HubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedWheelIdx, setSelectedWheelIdx] = useState(0);

  // Birthday form state
  const [calType, setCalType] = useState<'jalali' | 'gregorian'>('jalali');
  const [bYear, setBYear] = useState('');
  const [bMonth, setBMonth] = useState('');
  const [bDay, setBDay] = useState('');
  const [savingDob, setSavingDob] = useState(false);
  const [dobFeedback, setDobFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Claim states
  const [claimingOccasionId, setClaimingOccasionId] = useState<number | null>(null);
  const [claimingChallengeId, setClaimingChallengeId] = useState<number | null>(null);
  const [actionBanner, setActionBanner] = useState<{ ok: boolean; text: string; code?: string | null } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Extended Phase 3 state (Achievements, Badges, Calendar, History, Rules Center)
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [badges, setBadges] = useState<HonoraryBadgeItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [historyItems, setHistoryItems] = useState<UnifiedHistoryItem[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>('all');
  const [rulesList, setRulesList] = useState<LoyaltyRuleItem[]>([]);
  const [openRuleKey, setOpenRuleKey] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getLoyaltyPhase3Hub();
      setHub(data);
      if (data.birthday) {
        setCalType(data.birthday.calendar_type === 'gregorian' ? 'gregorian' : 'jalali');
        setBYear(String(data.birthday.birth_year));
        setBMonth(String(data.birthday.birth_month));
        setBDay(String(data.birthday.birth_day));
      }
      if (typeof data.pointsBalance === 'number') {
        onPointsBalanceChange?.(data.pointsBalance);
      }

      const [achRes, badgeRes, calRes, histRes, rulesRes] = await Promise.all([
        data.config.achievementsEnabled ? getLoyaltyAchievements() : Promise.resolve({ ok: true, enabled: false, items: [] }),
        data.config.badgesEnabled ? getLoyaltyBadges() : Promise.resolve({ ok: true, enabled: false, items: [] }),
        data.config.calendarEnabled ? getLoyaltyCalendar() : Promise.resolve({ ok: true, enabled: false, events: [] }),
        getLoyaltyUnifiedHistory('all', 40),
        getLoyaltyRulesCenter(),
      ]);
      setAchievements(achRes.items || []);
      setBadges(badgeRes.items || []);
      setCalendarEvents(sortCalendarEvents(calRes.events || []));
      setHistoryItems(histRes.items || []);
      setRulesList(rulesRes.rules || []);
    } catch {
      setError('دریافت اطلاعات بخش گردونه و جوایز ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [onPointsBalanceChange]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveBirthday = async (e: React.FormEvent) => {
    e.preventDefault();
    setDobFeedback(null);
    const y = Number(bYear);
    const m = Number(bMonth);
    const d = Number(bDay);
    const check = validateBirthDate(y, m, d, calType);
    if (!check.valid) {
      setDobFeedback({ ok: false, text: check.message || 'تاریخ تولد نامعتبر است.' });
      return;
    }
    setSavingDob(true);
    try {
      const res = await saveLoyaltyBirthday({ year: y, month: m, day: d, calendarType: calType });
      setDobFeedback({
        ok: res.ok,
        text: res.message || (res.ok ? 'تاریخ تولد با موفقیت ثبت شد.' : 'ثبت تاریخ تولد ناموفق بود.'),
      });
      if (res.ok) await loadHub();
    } finally {
      setSavingDob(false);
    }
  };

  const handleClaimOccasion = async (occasion: OccasionItem) => {
    if (claimingOccasionId !== null) return;
    setClaimingOccasionId(occasion.id);
    setActionBanner(null);
    try {
      const res = await claimLoyaltyOccasion(occasion.id);
      setActionBanner({
        ok: res.ok,
        text: res.message || (res.ok ? `هدیه «${occasion.title}» با موفقیت دریافت شد.` : 'دریافت هدیه ناموفق بود.'),
        code: res.couponCode,
      });
      if (res.ok) await loadHub();
    } finally {
      setClaimingOccasionId(null);
    }
  };

  const handleClaimChallenge = async (ch: CommunityChallengeItem) => {
    if (claimingChallengeId !== null) return;
    setClaimingChallengeId(ch.id);
    setActionBanner(null);
    try {
      const res = await claimLoyaltyChallenge(ch.id);
      setActionBanner({
        ok: res.ok,
        text: res.message || (res.ok ? `پاداش چالش «${ch.title}» ثبت شد.` : 'دریافت پاداش ناموفق بود.'),
      });
      if (res.ok) await loadHub();
    } finally {
      setClaimingChallengeId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-10 flex flex-col items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#0F7B33]" />
        <span>در حال بارگذاری گردونه شانس و جوایز ویژه...</span>
      </div>
    );
  }

  if (error || !hub) {
    return (
      <div className="bg-rose-50 rounded-3xl border border-rose-200 p-6 text-center space-y-3">
        <p className="text-xs font-bold text-rose-700">{error || 'اطلاعات در دسترس نیست.'}</p>
        <button
          type="button"
          onClick={() => void loadHub()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const cfg = hub.config;
  const anyEnabled =
    cfg.wheelEnabled ||
    cfg.birthdayEnabled ||
    cfg.occasionsEnabled ||
    cfg.chainMissionsEnabled ||
    cfg.challengesEnabled ||
    cfg.advReferralEnabled ||
    cfg.vipEnabled ||
    cfg.achievementsEnabled ||
    cfg.badgesEnabled ||
    cfg.calendarEnabled;

  const filteredHistory = filterUnifiedHistory(historyItems, historyFilter);

  const renderRulesAccordion = () =>
    rulesList.length > 0 ? (
      <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-2.5" data-testid="loyalty-rules-center">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#0F7B33]" />
          <h3 className="text-sm font-extrabold text-slate-900">مرکز قوانین باشگاه مشتریان</h3>
        </div>
        <div className="space-y-1.5">
          {rulesList.map((rule) => {
            const isOpen = openRuleKey === rule.key;
            return (
              <div key={rule.key} className="rounded-2xl border border-slate-200/80 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenRuleKey(isOpen ? null : rule.key)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right bg-slate-50/60 hover:bg-slate-50 transition"
                >
                  <span className="text-xs font-extrabold text-slate-800">{rule.title}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <p className="px-3.5 py-3 text-[11px] text-slate-600 leading-relaxed bg-white border-t border-slate-100">
                    {rule.body}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    ) : null;

  if (!anyEnabled) {
    return (
      <div className="space-y-4">
        <div
          className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2.5"
          data-testid="loyalty-phase3-empty"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] mx-auto flex items-center justify-center">
            <Sparkles className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-extrabold text-slate-900">گردونه شانس و جوایز ویژه به‌زودی</h3>
          <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
            امکانات جدید باشگاه مشتریان شامل گردونه شانس، دستاوردها، نشان‌های افتخار، پاداش تولد، مأموریت‌های زنجیره‌ای و تقویم رویدادها پس از فعال‌سازی توسط مدیریت در این بخش نمایش داده می‌شوند.
          </p>
        </div>
        {renderRulesAccordion()}
      </div>
    );
  }

  const wheels: WheelViewModel[] = hub.wheels || [];
  const activeWheel = wheels[selectedWheelIdx] || wheels[0] || null;
  const chainMissions: ChainMissionItem[] = hub.chainMissions || [];
  const challenges: CommunityChallengeItem[] = hub.challenges || [];
  const occasions: OccasionItem[] = hub.occasions || [];
  const vipTiers: VipBenefitRow[] = hub.allVipTiers || [];

  return (
    <div className="space-y-4" data-testid="loyalty-phase3-hub">
      {/* Global Feedback Banner */}
      {actionBanner && (
        <div
          className={`rounded-2xl border px-3.5 py-3 text-xs font-bold space-y-2 ${
            actionBanner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <p>{actionBanner.text}</p>
          {actionBanner.code && (
            <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-emerald-200 px-3 py-1.5">
              <span className="font-black text-[#0F7B33]" dir="ltr">{actionBanner.code}</span>
              <button
                type="button"
                onClick={() => void handleCopy('banner', actionBanner.code!)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F7B33]"
              >
                {copiedKey === 'banner' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'banner' ? 'کپی شد' : 'کپی'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 1. Lucky Wheel */}
      {cfg.wheelEnabled && (
        <section className="space-y-2.5">
          {wheels.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {wheels.map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSelectedWheelIdx(idx)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 transition ${
                    idx === selectedWheelIdx
                      ? 'bg-[#0F7B33] text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {w.title}
                </button>
              ))}
            </div>
          )}
          {activeWheel ? (
            <LuckyWheelCard
              wheel={activeWheel}
              pointsBalance={hub.pointsBalance}
              history={hub.spinHistory || []}
              onSpinComplete={() => void loadHub()}
            />
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 text-center text-xs text-slate-500">
              در حال حاضر گردونه فعالی وجود ندارد.
            </div>
          )}
        </section>
      )}

      {/* 2. Special Occasion Rewards */}
      {cfg.occasionsEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarHeart className="w-4 h-4 text-rose-500" />
            <h3 className="text-sm font-extrabold text-slate-900">جوایز مناسبتی</h3>
          </div>
          {occasions.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">در حال حاضر مناسبت فعالی برای دریافت هدیه وجود ندارد.</p>
          ) : (
            <div className="space-y-2.5">
              {occasions.map((occ) => {
                const claimed = Boolean(occ.claimed);
                return (
                  <div
                    key={occ.id}
                    className="rounded-2xl border border-rose-100 bg-rose-50/40 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-rose-700 border border-rose-200">
                          {OCCASION_LABELS[occ.occasion_kind] || 'مناسبت'}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 truncate">{occ.title}</span>
                      </div>
                      {occ.description && <p className="text-[11px] text-slate-600">{occ.description}</p>}
                      <p className="text-[11px] font-bold text-[#0F7B33]">
                        هدیه: {formatRewardShort(occ.reward_type, occ.reward_value)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={claimed || claimingOccasionId === occ.id}
                      onClick={() => void handleClaimOccasion(occ)}
                      className={`shrink-0 px-3.5 py-2 rounded-xl text-[11px] font-extrabold transition ${
                        claimed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#0F7B33] hover:bg-[#0C662A] text-white'
                      }`}
                    >
                      {claimed ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          دریافت شد
                        </span>
                      ) : claimingOccasionId === occ.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        'دریافت هدیه'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. Chain Missions */}
      {cfg.chainMissionsEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-violet-600" />
            <h3 className="text-sm font-extrabold text-slate-900">مأموریت‌های زنجیره‌ای</h3>
          </div>
          {chainMissions.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">مأموریت زنجیره‌ای فعالی ثبت نشده است.</p>
          ) : (
            <div className="space-y-3">
              {chainMissions.map((m) => (
                <div key={m.id} className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">{m.title}</h4>
                      {m.description && <p className="text-[11px] text-slate-500 mt-0.5">{m.description}</p>}
                    </div>
                    <span className="shrink-0 text-[10px] font-black px-2 py-1 rounded-full bg-violet-100 text-violet-800">
                      پاداش نهایی: {formatRewardShort(m.finalRewardType, m.finalRewardValue)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {m.steps.map((s) => {
                      const done = m.completedSteps.includes(s.stepOrder) || m.isCompleted;
                      const isCurrent = !done && s.stepOrder === m.currentStepOrder;
                      const pct = done
                        ? 100
                        : isCurrent
                          ? Math.min(100, Math.round((m.stepProgress / Math.max(1, s.targetValue)) * 100))
                          : 0;
                      return (
                        <div key={s.stepOrder} className="rounded-xl bg-white border border-slate-100 p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {done ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B33] shrink-0" />
                              ) : isCurrent ? (
                                <span className="w-3.5 h-3.5 rounded-full border-2 border-violet-600 shrink-0" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                              )}
                              <span className={`font-bold truncate ${done ? 'text-[#0F7B33]' : isCurrent ? 'text-slate-900' : 'text-slate-400'}`}>
                                مرحله {toPersianDigits(s.stepOrder)}: {s.title}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-slate-500 shrink-0 tabular-nums">
                              +{formatNumericFa(s.stepPoints)} امتیاز
                            </span>
                          </div>
                          {(isCurrent || done) && (
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${done ? 'bg-[#0F7B33]' : 'bg-violet-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Community Challenges */}
      {cfg.challengesEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-extrabold text-slate-900">چالش‌های گروهی زبیلو</h3>
          </div>
          {challenges.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">چالش گروهی فعالی در حال اجرا نیست.</p>
          ) : (
            <div className="space-y-2.5">
              {challenges.map((ch) => (
                <div key={ch.id} className="rounded-2xl border border-sky-100 bg-sky-50/40 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">{ch.title}</h4>
                      {ch.description && <p className="text-[11px] text-slate-600 mt-0.5">{ch.description}</p>}
                    </div>
                    <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800">
                      {formatRewardShort(ch.rewardType, ch.rewardValue)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                      <span>
                        {formatNumericFa(ch.currentValue)} از {formatNumericFa(ch.goalValue)}
                      </span>
                      <span>{toPersianDigits(ch.progressPercent)}٪</span>
                    </div>
                    <div className="h-2 rounded-full bg-white border border-sky-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-600 transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, ch.progressPercent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums pt-0.5">
                      <span>شرکت‌کنندگان: {toPersianDigits(ch.participantsCount)} نفر</span>
                      <span>سهم شما: {formatNumericFa(ch.myContribution)}</span>
                    </div>
                  </div>
                  {ch.isCompleted && (
                    <button
                      type="button"
                      disabled={ch.myClaimed || claimingChallengeId === ch.id}
                      onClick={() => void handleClaimChallenge(ch)}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold transition ${
                        ch.myClaimed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#0F7B33] hover:bg-[#0C662A] text-white'
                      }`}
                    >
                      {ch.myClaimed
                        ? 'پاداش این چالش دریافت شده است'
                        : claimingChallengeId === ch.id
                          ? 'در حال ثبت...'
                          : 'دریافت پاداش چالش گروهی'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. Birthday Rewards */}
      {cfg.birthdayEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Cake className="w-4 h-4 text-pink-500" />
            <h3 className="text-sm font-extrabold text-slate-900">پاداش تولد مشتری</h3>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            تاریخ تولد خود را ثبت کنید تا در سالروز تولدتان هدیه ویژه سطح عضویت شما فعال شود. (تغییر تاریخ تولد دارای محدودیت ضد سوءاستفاده است.)
          </p>
          <form onSubmit={(e) => void handleSaveBirthday(e)} className="space-y-2.5">
            <div className="flex gap-2">
              {(
                [
                  { id: 'jalali', label: 'تقویم شمسی' },
                  { id: 'gregorian', label: 'تقویم میلادی' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCalType(opt.id)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    calType === opt.id
                      ? 'bg-[#EFF7F1] border-[#0F7B33] text-[#0F7B33]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                inputMode="numeric"
                placeholder={calType === 'jalali' ? 'سال (۱۳۷۲)' : 'سال (1993)'}
                value={bYear}
                onChange={(e) => setBYear(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-center focus:outline-none focus:border-[#0F7B33]"
                required
              />
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={12}
                placeholder="ماه (۱ تا ۱۲)"
                value={bMonth}
                onChange={(e) => setBMonth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-center focus:outline-none focus:border-[#0F7B33]"
                required
              />
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                placeholder="روز (۱ تا ۳۱)"
                value={bDay}
                onChange={(e) => setBDay(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-center focus:outline-none focus:border-[#0F7B33]"
                required
              />
            </div>
            <button
              type="submit"
              disabled={savingDob}
              className="w-full py-2.5 rounded-xl bg-[#0F7B33] hover:bg-[#0C662A] text-white text-xs font-extrabold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {savingDob && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{hub.birthday ? 'بروزرسانی تاریخ تولد' : 'ثبت تاریخ تولد'}</span>
            </button>
            {dobFeedback && (
              <p className={`text-[11px] font-bold ${dobFeedback.ok ? 'text-[#0F7B33]' : 'text-rose-600'}`}>
                {dobFeedback.text}
              </p>
            )}
          </form>
        </section>
      )}

      {/* 6. Advanced Referral */}
      {cfg.advReferralEnabled && hub.referral && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#0F7B33]" />
            <h3 className="text-sm font-extrabold text-slate-900">دعوت پیشرفته از دوستان</h3>
          </div>
          <div className="rounded-2xl bg-[#EFF7F1] border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-emerald-800">کد اختصاصی دعوت شما</p>
              <p className="text-base font-black text-[#0F7B33] tracking-wider" dir="ltr">
                {hub.referral.code}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy('ref-code', hub.referral!.code)}
                className="px-3 py-2 rounded-xl bg-white border border-emerald-200 text-[#0F7B33] text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                {copiedKey === 'ref-code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'ref-code' ? 'کپی شد' : 'کد'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('ref-link', hub.referral!.shareUrl)}
                className="px-3 py-2 rounded-xl bg-[#0F7B33] text-white text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                {copiedKey === 'ref-link' ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'ref-link' ? 'کپی شد' : 'لینک'}</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-slate-50 p-2.5">
              <p className="text-sm font-black text-slate-900 tabular-nums">
                {toPersianDigits(hub.referral.invitedCount)}
              </p>
              <p className="text-[10px] text-slate-500">دعوت‌شده</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-2.5">
              <p className="text-sm font-black text-[#0F7B33] tabular-nums">
                {toPersianDigits(hub.referral.successCount)}
              </p>
              <p className="text-[10px] text-slate-500">موفق</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-2.5">
              <p className="text-sm font-black text-amber-600 tabular-nums">
                {formatNumericFa(hub.referral.earnedPoints)}
              </p>
              <p className="text-[10px] text-slate-500">امتیاز کسب‌شده</p>
            </div>
          </div>
        </section>
      )}

      {/* 7. VIP Benefits */}
      {cfg.vipEnabled && (hub.vipBenefits || vipTiers.length > 0) && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900">مزایای اختصاصی VIP</h3>
          </div>
          <div className="space-y-2">
            {(vipTiers.length > 0 ? vipTiers : hub.vipBenefits ? [hub.vipBenefits] : []).map((tier) => {
              const isMine = hub.vipBenefits?.tier_slug === tier.tier_slug;
              return (
                <div
                  key={tier.tier_slug}
                  className={`rounded-2xl border p-3 space-y-1.5 ${
                    isMine ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50/60 border-slate-200/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      سطح {VIP_TIER_LABELS[tier.tier_slug] || tier.tier_slug}
                    </span>
                    {isMine && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-amber-950">
                        سطح فعلی شما
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-700">
                    {tier.extra_earn_percent > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                        +{toPersianDigits(tier.extra_earn_percent)}٪ امتیاز بیشتر
                      </span>
                    )}
                    {tier.special_discount_percent > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                        {toPersianDigits(tier.special_discount_percent)}٪ تخفیف ویژه
                      </span>
                    )}
                    {tier.free_monthly_wheel_spins > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                        {toPersianDigits(tier.free_monthly_wheel_spins)} شانس رایگان ماهانه
                      </span>
                    )}
                    {Boolean(tier.exclusive_wheel_access) && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                        دسترسی گردونه VIP
                      </span>
                    )}
                    {tier.early_campaign_hours > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                        {toPersianDigits(tier.early_campaign_hours)} ساعت دسترسی زودتر به کمپین
                      </span>
                    )}
                  </div>
                  {tier.spin_boost_transparency_note && (
                    <p className="text-[10px] text-amber-900/90 leading-relaxed flex items-start gap-1 pt-0.5">
                      <Gift className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" />
                      <span>{tier.spin_boost_transparency_note}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. Achievements */}
      {cfg.achievementsEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3" data-testid="loyalty-achievements">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900">دستاوردهای باشگاه مشتریان</h3>
          </div>
          {achievements.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">دستاوردی برای نمایش ثبت نشده است.</p>
          ) : (
            <div className="space-y-2.5">
              {achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    ach.unlocked ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50/60 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {ach.unlocked ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0F7B33] shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <h4 className="text-xs font-extrabold text-slate-900 truncate">{ach.title}</h4>
                      </div>
                      {ach.description && <p className="text-[11px] text-slate-600">{ach.description}</p>}
                    </div>
                    {ach.rewardType !== 'none' && ach.rewardValue > 0 && (
                      <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[#0F7B33]">
                        {formatRewardShort(ach.rewardType, ach.rewardValue)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 tabular-nums">
                      <span>
                        {formatNumericFa(ach.currentValue)} از {formatNumericFa(ach.targetValue)}
                      </span>
                      <span>{toPersianDigits(ach.progressPercent)}٪</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white border border-slate-200/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${ach.unlocked ? 'bg-[#0F7B33]' : 'bg-amber-500'}`}
                        style={{ width: `${Math.min(100, Math.max(0, ach.progressPercent))}%` }}
                      />
                    </div>
                  </div>
                  {ach.couponCode && (
                    <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-emerald-200 px-3 py-1.5">
                      <span className="text-[11px] font-black text-[#0F7B33]" dir="ltr">{ach.couponCode}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(`ach-${ach.id}`, ach.couponCode!)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F7B33]"
                      >
                        {copiedKey === `ach-${ach.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === `ach-${ach.id}` ? 'کپی شد' : 'کپی'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 9. Honorary Badges (Permanent) */}
      {cfg.badgesEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3" data-testid="loyalty-badges">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#0F7B33]" />
              <h3 className="text-sm font-extrabold text-slate-900">نشان‌های افتخار</h3>
            </div>
            <span className="text-[10px] font-bold text-slate-500">ماندگار در پروفایل</span>
          </div>
          {badges.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">نشان افتخاری تعریف نشده است.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {badges.map((bg) => (
                <div
                  key={bg.id}
                  className={`rounded-2xl border p-3 text-center space-y-1.5 ${
                    bg.earned ? 'bg-[#EFF7F1]/70 border-emerald-200' : 'bg-slate-50 border-slate-200/70 opacity-75'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-full mx-auto flex items-center justify-center ${
                      bg.earned ? 'text-white' : 'bg-slate-200 text-slate-500'
                    }`}
                    style={bg.earned ? { backgroundColor: bg.colorHex || '#0F7B33' } : undefined}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-extrabold text-slate-900">{bg.title}</p>
                  {bg.description && <p className="text-[10px] text-slate-500 leading-snug">{bg.description}</p>}
                  <p className={`text-[10px] font-bold ${bg.earned ? 'text-[#0F7B33]' : 'text-slate-400'}`}>
                    {bg.earned ? 'دریافت‌شده (ماندگار)' : 'هنوز کسب نشده'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 10. Events Calendar */}
      {cfg.calendarEnabled && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3" data-testid="loyalty-calendar">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-extrabold text-slate-900">تقویم رویدادها</h3>
          </div>
          {calendarEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">رویداد فعال یا پیش‌رویی در تقویم وجود ندارد.</p>
          ) : (
            <div className="space-y-2">
              {calendarEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-2xl border p-3 flex items-start justify-between gap-2.5 ${
                    ev.status === 'expiring'
                      ? 'bg-amber-50/70 border-amber-200'
                      : ev.status === 'upcoming'
                        ? 'bg-sky-50/60 border-sky-200'
                        : 'bg-slate-50/70 border-slate-200/80'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-extrabold text-[#0F7B33]">{ev.kindLabel}</span>
                    <h4 className="text-xs font-extrabold text-slate-900">{ev.title}</h4>
                    {ev.description && <p className="text-[11px] text-slate-600">{ev.description}</p>}
                  </div>
                  <div className="shrink-0 text-left space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-600 block">
                      {ev.status === 'expiring' ? 'در حال انقضا' : ev.status === 'upcoming' ? 'به‌زودی' : 'فعال'}
                    </span>
                    {(ev.endsAt || ev.startsAt) && (
                      <span className="text-[10px] text-slate-500 block">
                        {formatDateFa(ev.endsAt || ev.startsAt)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 11. Unified Read-Only Activity History */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3" data-testid="loyalty-unified-history">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-extrabold text-slate-900">تاریخچه یکپارچه فعالیت‌ها</h3>
          </div>
          <span className="text-[10px] text-slate-400 font-bold">نمای فقط‌خواندنی</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {HISTORY_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setHistoryFilter(opt.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                historyFilter === opt.id
                  ? 'bg-[#0F7B33] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {filteredHistory.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">موردی در این دسته‌بندی ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredHistory.slice(0, 25).map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                  {item.detail && <p className="text-[11px] text-[#0F7B33] font-bold">{item.detail}</p>}
                </div>
                <div className="shrink-0 text-left space-y-0.5">
                  <p className="text-[10px] font-bold text-slate-600">{item.status}</p>
                  <p className="text-[10px] text-slate-400">{formatDateFa(item.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 12. Rules Center */}
      {renderRulesAccordion()}
    </div>
  );
};
