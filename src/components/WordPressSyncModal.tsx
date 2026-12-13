import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { WordPressConfigStatus } from '../lib/storeLogic';
import {
  DEFAULT_WP_SITE_URL,
  getWpConfig,
  getWpPluginSnippet,
  testWpConnection,
} from '../lib/zabiloApi';

interface WordPressSyncModalProps {
  open: boolean;
  onClose: () => void;
  onSynced: () => Promise<void>;
}

export const WordPressSyncModal: React.FC<WordPressSyncModalProps> = ({
  open,
  onClose,
  onSynced,
}) => {
  const [config, setConfig] = useState<WordPressConfigStatus | null>(null);
  const [snippet, setSnippet] = useState('');
  const [showSnippet, setShowSnippet] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    getWpConfig()
      .then((data) => setConfig(data))
      .catch(() => undefined);

    getWpPluginSnippet()
      .then((s) => setSnippet(s))
      .catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const displaySiteUrl = config?.siteUrl || DEFAULT_WP_SITE_URL;

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const data = await testWpConnection();
      setFeedback({ ok: data.ok, text: data.message });
    } catch {
      setFeedback({ ok: false, text: 'خطا در بررسی ارتباط با سایت وردپرسی.' });
    } finally {
      setTesting(false);
    }
  };

  const handleResync = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      await onSynced();
      setFeedback({
        ok: true,
        text: 'اطلاعات محصولات، دسته‌بندی‌ها، بنرها و قوانین ارسال با موفقیت همگام‌سازی شدند.',
      });
    } catch {
      setFeedback({ ok: false, text: 'خطا در همگام‌سازی مجدد فروشگاه.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopySnippet = async () => {
    if (!snippet || !navigator.clipboard) return;
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPlugin = () => {
    if (!snippet) return;
    const blob = new Blob([snippet], { type: 'text/php;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zabilo-wp-bridge.php';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                وضعیت اتصال خودکار فروشگاه و افزونه وردپرس
              </h2>
              <p className="text-xs text-slate-500">
                اتصال پیش‌فرض و ایمن بدون نیاز به وارد کردن کلید توسط کاربر
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security & Default Connection Summary */}
        <div className="rounded-2xl bg-[#EBF7EE] border border-[#CBE5D2] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F7B33]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>اتصال خودکار و امن فعال است</span>
          </div>
          <p className="text-xs text-slate-700 leading-5">
            اپلیکیشن به‌صورت پیش‌فرض و از طریق پل ارتباطی اختصاصی افزونه وردپرس متصل است و هیچ کلید مدیریتی ووکامرس (Consumer Key / Secret) داخل گوشی ذخیره نمی‌شود.
          </p>
          <div className="flex items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 border border-[#D9EDE0]">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Globe className="w-3.5 h-3.5 text-[#0F7B33]" />
              <span>سرور فروشگاه:</span>
            </span>
            <span dir="ltr" className="text-xs font-mono font-bold text-[#0F7B33]">
              {displaySiteUrl}
            </span>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-2xl p-3 text-xs flex items-start gap-2 ${
              feedback.ok
                ? 'bg-[#EBF7EE] text-[#0F7B33]'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-5">{feedback.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={handleTest}
            className="px-4 h-11 rounded-xl border border-[#0F7B33] text-[#0F7B33] text-xs font-bold hover:bg-[#EFF7F1] disabled:opacity-50"
          >
            {testing ? 'در حال بررسی...' : 'بررسی وضعیت اتصال'}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleResync}
            className="flex-1 h-11 rounded-xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>همگام‌سازی مجدد فروشگاه</span>
          </button>
        </div>

        {/* Companion Plugin Download */}
        <div className="rounded-2xl bg-[#F7FAF8] border border-slate-200/80 p-3.5 space-y-2.5 text-xs text-slate-600 leading-5">
          <p className="font-bold text-slate-900">
            افزونه اختصاصی وردپرس زبیلو (نسخه ۲.۰.۰ - با زمان‌بندی شمسی و ماژول پیک):
          </p>
          <p>
            با نصب و فعال‌سازی فایل{' '}
            <code dir="ltr" className="px-1 py-0.5 rounded bg-white border border-slate-200">
              zabilo-wp-bridge.php
            </code>{' '}
            به‌همراه ماژول{' '}
            <code dir="ltr" className="px-1 py-0.5 rounded bg-white border border-slate-200">
              includes/courier.php
            </code>{' '}
            در پوشه{' '}
            <code
              dir="ltr"
              className="inline-block px-1.5 py-0.5 rounded bg-white border border-slate-200"
            >
              wp-content/plugins/zabilo-wp-bridge/
            </code>{' '}
            تمام امکانات شامل کاتالوگ محصولات، بازه‌های زمانی شمسی با ظرفیت هر بازه، کد تحویل ۴ رقمی، نقش پیک و API اختصاصی پیک فعال می‌شوند.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!snippet}
              onClick={handleDownloadPlugin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7B33] text-white font-bold hover:bg-[#0A5F26] disabled:opacity-50 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>دانلود فایل افزونه وردپرس (.php)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSnippet((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-[#0F7B33] font-bold hover:bg-[#EFF7F1] transition"
            >
              <span>{showSnippet ? 'مخفی کردن کد افزونه' : 'مشاهده و کپی کد افزونه'}</span>
            </button>
          </div>

          {showSnippet && snippet && (
            <div className="mt-2 space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copied ? 'کپی شد' : 'کپی کامل کد PHP'}</span>
                </button>
              </div>
              <pre
                dir="ltr"
                className="bg-slate-900 text-slate-100 p-3 rounded-xl text-[11px] overflow-x-auto max-h-56 leading-5"
              >
                {snippet}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
