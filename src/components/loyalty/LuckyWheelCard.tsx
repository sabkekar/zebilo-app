import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Gift,
  History,
  Info,
  Loader2,
  Lock,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  canSpinWheel,
  computeWheelTargetAngle,
  type WheelPrizeSegment,
  type WheelViewModel,
} from '../../lib/loyaltyPhase3Logic';
import { formatNumericFa, toPersianDigits } from '../../lib/storeLogic';
import { spinLoyaltyWheel } from '../../lib/zabiloApi';

interface SpinHistoryRow {
  spin_uid: string;
  prize_label: string;
  prize_type: string;
  prize_value: number;
  coupon_code: string | null;
  created_at: string;
}

interface LuckyWheelCardProps {
  wheel: WheelViewModel;
  pointsBalance: number;
  history: SpinHistoryRow[];
  onSpinComplete: (payload: { pointsBalance?: number; ticketsRemaining?: number }) => void;
}

const SLICE_FALLBACK_COLORS = [
  '#0F7B33',
  '#16A34A',
  '#0284C7',
  '#D97706',
  '#7C3AED',
  '#059669',
  '#EA580C',
  '#475569',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function shortenLabel(label: string): string {
  const clean = label.trim();
  if (clean.length <= 13) return clean;
  return `${clean.slice(0, 12)}…`;
}

function formatDateFa(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const LuckyWheelCard: React.FC<LuckyWheelCardProps> = ({
  wheel,
  pointsBalance,
  history,
  onSpinComplete,
}) => {
  const [angle, setAngle] = useState(0);
  const [requesting, setRequesting] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    prizeLabel: string;
    prizeType: string;
    prizeValue: number;
    couponCode?: string | null;
    message?: string;
  } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const prizes: WheelPrizeSegment[] = wheel.prizes || [];
  const sliceCount = Math.max(2, prizes.length);
  const sliceAngle = 360 / sliceCount;

  const eligibility = useMemo(
    () =>
      canSpinWheel({
        eligible: wheel.eligible,
        ticketsRemaining: wheel.ticketsRemaining,
        spinCostPoints: wheel.spinCostPoints,
        pointsBalance,
      }),
    [wheel.eligible, wheel.ticketsRemaining, wheel.spinCostPoints, pointsBalance]
  );

  const isBusy = requesting || animating;

  const handleSpin = async (usePoints: boolean) => {
    if (isBusy || prizes.length === 0) return;
    setErrorMsg(null);
    setResult(null);
    setRequesting(true);

    const idempotencyKey = `whl_${wheel.id}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    try {
      const res = await spinLoyaltyWheel(wheel.id, { idempotencyKey, usePoints });
      setRequesting(false);

      if (!res.ok || typeof res.prizeIndex !== 'number') {
        setErrorMsg(res.message || 'چرخش گردونه ناموفق بود. لطفاً دوباره تلاش کنید.');
        return;
      }

      const targetAngle = computeWheelTargetAngle(res.prizeIndex, prizes.length, angle, 5);
      setAnimating(true);
      setAngle(targetAngle);

      if (spinTimerRef.current) {
        window.clearTimeout(spinTimerRef.current);
      }
      spinTimerRef.current = window.setTimeout(() => {
        setAnimating(false);
        setResult({
          prizeLabel: res.prizeLabel || 'جایزه',
          prizeType: res.prizeType || 'no_win',
          prizeValue: res.prizeValue || 0,
          couponCode: res.couponCode,
          message: res.message,
        });
        onSpinComplete({
          pointsBalance: res.pointsBalance,
          ticketsRemaining: res.ticketsRemaining,
        });
      }, 4300);
    } catch {
      setRequesting(false);
      setErrorMsg('ارتباط با سرور برای چرخش گردونه برقرار نشد.');
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-4 overflow-hidden"
      data-testid="lucky-wheel-card"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-sm font-extrabold text-slate-900">{wheel.title}</h3>
            {wheel.isVipOnly && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                ویژه VIP
              </span>
            )}
          </div>
          {wheel.description && (
            <p className="text-[11px] text-slate-500 leading-relaxed">{wheel.description}</p>
          )}
        </div>
        <div className="shrink-0 rounded-2xl bg-[#EFF7F1] border border-emerald-200/70 px-3 py-1.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[#0F7B33]">
            <Ticket className="w-3.5 h-3.5" />
            <span className="text-sm font-black tabular-nums" data-testid="wheel-tickets-count">
              {toPersianDigits(wheel.ticketsRemaining)}
            </span>
          </div>
          <p className="text-[9px] font-bold text-emerald-800">شانس رایگان</p>
        </div>
      </div>

      {/* Transparent VIP Boost Note */}
      {wheel.vipBoostPercent > 0 && wheel.vipBoostNote && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200/80 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-900">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed font-medium">{wheel.vipBoostNote}</p>
        </div>
      )}

      {/* Wheel SVG */}
      {prizes.length < 2 ? (
        <div className="py-8 text-center rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
          <Gift className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-600">جوایز این گردونه هنوز پیکربندی نشده است.</p>
        </div>
      ) : (
        <div className="relative flex flex-col items-center justify-center pt-3 pb-1">
          {/* Top Pointer */}
          <div className="relative z-20 -mb-3 drop-shadow-md">
            <div
              className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-rose-600"
              aria-hidden="true"
            />
          </div>

          {/* Outer Rim & Rotating Disk */}
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full p-2 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-lg">
            <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 relative">
              <svg
                viewBox="0 0 300 300"
                className="w-full h-full"
                style={{
                  transform: `rotate(${angle}deg)`,
                  transition: animating
                    ? 'transform 4200ms cubic-bezier(0.17, 0.67, 0.14, 0.99)'
                    : 'none',
                }}
              >
                {prizes.map((p, idx) => {
                  const start = idx * sliceAngle;
                  const end = (idx + 1) * sliceAngle;
                  const mid = start + sliceAngle / 2;
                  const fill = p.colorHex || SLICE_FALLBACK_COLORS[idx % SLICE_FALLBACK_COLORS.length];
                  const rad = ((mid - 90) * Math.PI) / 180;
                  const textX = 150 + 96 * Math.cos(rad);
                  const textY = 150 + 96 * Math.sin(rad);
                  return (
                    <g key={p.id || idx}>
                      <path
                        d={buildSlicePath(150, 150, 150, start, end)}
                        fill={p.inStock ? fill : '#94A3B8'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={textX}
                        y={textY}
                        fill="#FFFFFF"
                        fontSize={sliceCount > 8 ? '9.5' : '11'}
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${mid + 90}, ${textX}, ${textY})`}
                      >
                        {shortenLabel(p.label)}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Center Hub Button */}
              <button
                type="button"
                onClick={() => void handleSpin(wheel.ticketsRemaining <= 0)}
                disabled={isBusy || !eligibility.allowed}
                data-testid="lucky-wheel-spin-btn"
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-white border-4 border-[#0F7B33] shadow-md flex flex-col items-center justify-center text-[#0F7B33] font-black text-xs hover:scale-105 active:scale-95 transition disabled:opacity-60 disabled:hover:scale-100"
              >
                {isBusy ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : !eligibility.allowed ? (
                  <Lock className="w-5 h-5 text-slate-400" />
                ) : (
                  <span>بچرخان</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {prizes.length >= 2 && (
        <div className="space-y-2">
          {wheel.ticketsRemaining > 0 && wheel.eligible ? (
            <button
              type="button"
              onClick={() => void handleSpin(false)}
              disabled={isBusy}
              className="w-full py-3 rounded-2xl bg-[#0F7B33] hover:bg-[#0C662A] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{animating ? 'گردونه در حال چرخش است...' : 'در حال دریافت نتیجه از سرور...'}</span>
                </>
              ) : (
                <>
                  <Ticket className="w-4 h-4" />
                  <span>چرخش با شانس رایگان ({toPersianDigits(wheel.ticketsRemaining)} باقیمانده)</span>
                </>
              )}
            </button>
          ) : wheel.spinCostPoints > 0 && wheel.eligible ? (
            <button
              type="button"
              onClick={() => void handleSpin(true)}
              disabled={isBusy || pointsBalance < wheel.spinCostPoints}
              className="w-full py-3 rounded-2xl bg-[#0F7B33] hover:bg-[#0C662A] text-white text-xs font-extrabold flex items-center justify-center gap-2 transition disabled:bg-slate-200 disabled:text-slate-500"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{animating ? 'گردونه در حال چرخش است...' : 'در حال بررسی...'}</span>
                </>
              ) : (
                <span>
                  چرخش با {formatNumericFa(wheel.spinCostPoints)} امتیاز
                  {pointsBalance < wheel.spinCostPoints ? ' (موجودی امتیاز کافی نیست)' : ''}
                </span>
              )}
            </button>
          ) : (
            <div className="rounded-2xl bg-slate-100 px-3.5 py-2.5 text-center text-xs font-bold text-slate-600">
              {eligibility.reason || 'در حال حاضر امکان چرخش این گردونه وجود ندارد.'}
            </div>
          )}
        </div>
      )}

      {/* Error State */}
      {errorMsg && (
        <div
          className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-rose-700"
          data-testid="lucky-wheel-error"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Success Result */}
      {result && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2 ${
            result.prizeType === 'no_win'
              ? 'bg-slate-50 border-slate-200 text-slate-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
          data-testid="lucky-wheel-result"
        >
          <div className="flex items-center gap-2">
            <Gift className={`w-5 h-5 shrink-0 ${result.prizeType === 'no_win' ? 'text-slate-400' : 'text-[#0F7B33]'}`} />
            <div>
              <p className="text-xs font-extrabold">
                {result.prizeType === 'no_win' ? 'این بار شانس با شما نبود!' : `تبریک! برنده «${result.prizeLabel}» شدید`}
              </p>
              {result.message && <p className="text-[11px] opacity-85 mt-0.5">{result.message}</p>}
            </div>
          </div>
          {result.couponCode && (
            <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-emerald-200 px-3 py-2">
              <span className="text-xs font-black tracking-wider text-[#0F7B33]" dir="ltr">
                {result.couponCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(result.couponCode!)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F7B33]"
              >
                {copiedCode === result.couponCode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی کد</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Rules & Transparent Chances Accordion */}
      <div className="border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          className="w-full py-1.5 flex items-center justify-between text-xs font-bold text-slate-700"
        >
          <span>قوانین و احتمال شفاف جوایز</span>
          {showRules ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </button>
        {showRules && (
          <div className="mt-2 space-y-2 text-[11px]">
            <p className="text-slate-500 leading-relaxed">
              قرعه‌کشی به‌صورت کاملاً تصادفی و امن در سرور انجام می‌شود. احتمال واقعی هر جایزه بر اساس موجودی و ضریب شفاف سطح عضویت شما نمایش داده شده است.
            </p>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 overflow-hidden">
              {prizes.map((p, idx) => (
                <div key={p.id || idx} className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/50">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: p.inStock ? p.colorHex || SLICE_FALLBACK_COLORS[idx % SLICE_FALLBACK_COLORS.length] : '#94A3B8' }}
                    />
                    <span className="font-bold text-slate-800 truncate">{p.label}</span>
                    {!p.inStock && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">اتمام موجودی</span>
                    )}
                  </div>
                  <span className="font-extrabold text-[#0F7B33] tabular-nums shrink-0">
                    {toPersianDigits(p.chancePercent)}٪
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Spin History Accordion */}
      {history.length > 0 && (
        <div className="border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="w-full py-1.5 flex items-center justify-between text-xs font-bold text-slate-700"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <span>تاریخچه چرخش‌های من ({toPersianDigits(history.length)})</span>
            </span>
            {showHistory ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>
          {showHistory && (
            <div className="mt-2 divide-y divide-slate-100">
              {history.slice(0, 10).map((row) => (
                <div key={row.spin_uid} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800 truncate">{row.prize_label}</p>
                    <p className="text-[10px] text-slate-400">{formatDateFa(row.created_at)}</p>
                  </div>
                  {row.coupon_code ? (
                    <span className="text-[10px] font-black text-[#0F7B33] bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-0.5 shrink-0" dir="ltr">
                      {row.coupon_code}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">ثبت‌شده</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
