import React from 'react';
import { CheckCircle2, Clock, Sparkles, Target } from 'lucide-react';
import { formatNumericFa, toPersianDigits, type LoyaltyMission } from '../../lib/storeLogic';

interface LoyaltyMissionsTabProps {
  enabled: boolean;
  missions: LoyaltyMission[];
  loading: boolean;
  error?: string | null;
}

const CATEGORY_LABEL: Record<string, string> = {
  once: 'یک‌باره',
  daily: 'روزانه',
  weekly: 'هفتگی',
  monthly: 'ماهانه',
  seasonal: 'فصلی',
  exclusive: 'ویژه',
};

function formatEndDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const LoyaltyMissionsTab: React.FC<LoyaltyMissionsTabProps> = ({
  enabled,
  missions,
  loading,
  error,
}) => {
  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
        در حال دریافت فهرست مأموریت‌ها...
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
          <Target className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold text-slate-800">مأموریت‌ها و چالش‌ها غیرفعال است</p>
        <p className="text-[11px] text-slate-500">
          به‌زودی چالش‌های جدید برای دریافت امتیاز اضافه در این بخش فعال خواهد شد.
        </p>
      </div>
    );
  }
  if (missions.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] mx-auto flex items-center justify-center">
          <Sparkles className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold text-slate-800">در حال حاضر مأموریت فعالی وجود ندارد</p>
        <p className="text-[11px] text-slate-500">
          چالش‌های خرید و دعوت دوستان به‌محض تعریف توسط مدیریت اینجا نمایش داده می‌شوند.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#EFF7F1] border border-emerald-200/70 px-3.5 py-2.5 text-[11px] text-[#0B6328] font-bold">
        پیشرفت و پاداش تمام مأموریت‌ها به‌صورت خودکار و امن توسط سرور پس از تکمیل سفارش ثبت می‌شود.
      </div>
      {missions.map((m) => (
        <div
          key={m.id}
          className={`bg-white rounded-3xl border p-4 space-y-3 ${
            m.isCompleted ? 'border-emerald-200 bg-[#F9FCFA]' : 'border-slate-200/80'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {CATEGORY_LABEL[m.category] || m.category}
                </span>
                {m.isCompleted && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    <CheckCircle2 className="w-3 h-3" /> تکمیل شده
                  </span>
                )}
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{m.title}</h3>
              {m.description && (
                <p className="text-[11px] text-slate-600 leading-relaxed">{m.description}</p>
              )}
            </div>
            <div className="shrink-0 text-center rounded-2xl bg-amber-50 border border-amber-200 px-3 py-1.5">
              <p className="text-xs font-black text-amber-800 tabular-nums">
                +{formatNumericFa(m.rewardPoints)}
              </p>
              <p className="text-[9px] font-bold text-amber-700">امتیاز</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
              <span className="text-slate-600">
                پیشرفت: {formatNumericFa(m.progressValue)} از {formatNumericFa(m.targetValue)}
              </span>
              <span className="text-[#0F7B33]">{toPersianDigits(m.progressPercent)}٪</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  m.isCompleted ? 'bg-[#0F7B33]' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(m.progressValue > 0 ? 5 : 0, m.progressPercent))}%` }}
              />
            </div>
          </div>

          {m.endsAt && (
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <Clock className="w-3 h-3" />
              <span>مهلت تا {formatEndDate(m.endsAt)}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
