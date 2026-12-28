import React, { useEffect, useState } from 'react';
import { Bell, Lock, ShieldCheck } from 'lucide-react';
import {
  getCrmNotificationPreferences,
  updateCrmNotificationPreferences,
} from '../lib/zabiloApi';

export const NotificationPreferencesCard: React.FC = () => {
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    getCrmNotificationPreferences()
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setMarketingOptIn(Boolean(res.marketingOptIn));
        }
      })
      .catch(() => {
        // Leave default true cleanly if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async () => {
    const next = !marketingOptIn;
    setMarketingOptIn(next);
    setSaving(true);
    setStatusMsg('');
    const res = await updateCrmNotificationPreferences(next);
    setSaving(false);
    if (res.ok) {
      setMarketingOptIn(Boolean(res.marketingOptIn));
      setStatusMsg(next ? 'دریافت پیشنهادهای تخفیفی فعال شد.' : 'اعلان‌های تبلیغاتی غیرفعال شد.');
    } else {
      setMarketingOptIn(!next);
      setStatusMsg('ذخیره تنظیمات ممکن نشد. دوباره تلاش کنید.');
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="crm-notification-preferences-card"
      className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-extrabold text-slate-900">تنظیمات اعلان‌ها</h3>
            <p className="text-[11px] text-slate-500 leading-5">
              پیشنهادهای خرید، تخفیف‌ها و کمپین‌های ویژه زبیلو
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={marketingOptIn}
          aria-label="دریافت اعلان‌های تبلیغاتی"
          disabled={saving}
          onClick={handleToggle}
          className={`relative w-11 h-6 rounded-full transition shrink-0 ${
            marketingOptIn ? 'bg-[#0F7B33]' : 'bg-slate-300'
          } ${saving ? 'opacity-60' : ''}`}
        >
          <span
            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
              marketingOptIn ? 'left-0.5' : 'right-0.5'
            }`}
          />
        </button>
      </div>

      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-2.5 flex items-center gap-2 text-[11px] text-slate-600">
        <Lock className="w-3.5 h-3.5 text-[#0F7B33] shrink-0" />
        <ShieldCheck className="w-3.5 h-3.5 text-[#0F7B33] shrink-0 hidden sm:block" />
        <span className="leading-4">
          اطلاعیه‌های ضروری <strong>سفارش</strong> و <strong>امنیت حساب</strong> همیشه فعال باقی می‌مانند.
        </span>
      </div>

      {statusMsg && (
        <p role="status" className="text-[11px] font-bold text-[#0F7B33]">
          {statusMsg}
        </p>
      )}
    </div>
  );
};
