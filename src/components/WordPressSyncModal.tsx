import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { WordPressConfigStatus } from '../lib/storeLogic';
import {
  getWpConfig,
  getWpPluginSnippet,
  saveWpConfig,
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
  const [siteUrl, setSiteUrl] = useState('');
  const [consumerKey, setConsumerKey] = useState('');
  const [consumerSecret, setConsumerSecret] = useState('');
  const [mode, setMode] = useState<'live' | 'demo'>('demo');
  const [snippet, setSnippet] = useState('');
  const [showSnippet, setShowSnippet] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    getWpConfig()
      .then((data) => {
        setConfig(data);
        setSiteUrl(data.siteUrl || '');
        setConsumerKey(data.consumerKeyMasked || '');
        setMode(data.mode);
      })
      .catch(() => undefined);

    getWpPluginSnippet()
      .then((s) => setSnippet(s))
      .catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const data = await testWpConnection({
        siteUrl,
        consumerKey: consumerKey.includes('••••') ? undefined : consumerKey,
        consumerSecret: consumerSecret || undefined,
      });
      setFeedback({ ok: data.ok, text: data.message });
    } catch {
      setFeedback({ ok: false, text: 'خطا در تست ارتباط با سایت وردپرسی.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const data = await saveWpConfig({
        mode,
        siteUrl,
        consumerKey,
        consumerSecret,
      });
      if (!data.ok) {
        setFeedback({ ok: false, text: data.message || 'ذخیره تنظیمات ناموفق بود.' });
        setSaving(false);
        return;
      }
      if (data.config) setConfig(data.config);
      await onSynced();
      setFeedback({
        ok: true,
        text:
          mode === 'live'
            ? 'اتصال زنده به وردپرس ذخیره شد و محصولات و سفارش‌ها همگام‌سازی شدند.'
            : 'حالت آزمایشی فعال شد و کاتالوگ فروشگاه بارگذاری گردید.',
      });
    } catch {
      setFeedback({ ok: false, text: 'خطا در ذخیره تنظیمات.' });
    } finally {
      setSaving(false);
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
                اتصال اپلیکیشن به وردپرس و ووکامرس
              </h2>
              <p className="text-xs text-slate-500">
                دریافت محصولات از سایت و ثبت مستقیم سفارش‌ها در ووکامرس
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

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => setMode('demo')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              mode === 'demo'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            حالت دمو (فروشگاه پیش‌فرض)
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              mode === 'live'
                ? 'bg-[#0F7B33] text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            اتصال زنده به سایت وردپرسی
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label
              htmlFor="wp-site-url"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1"
            >
              <Globe className="w-3.5 h-3.5 text-[#0F7B33]" />
              <span>آدرس سایت وردپرسی (دارای ووکامرس)</span>
            </label>
            <input
              id="wp-site-url"
              type="url"
              dir="ltr"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://yourstore.ir"
              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:outline-none focus:border-[#0F7B33]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wc-ck"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#0F7B33]" />
                <span>Consumer Key</span>
              </label>
              <input
                id="wc-ck"
                type="text"
                dir="ltr"
                value={consumerKey}
                onChange={(e) => setConsumerKey(e.target.value)}
                placeholder="ck_xxxxxxxxxxxxxxxx"
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-xs font-mono focus:outline-none focus:border-[#0F7B33]"
              />
            </div>

            <div>
              <label
                htmlFor="wc-cs"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#0F7B33]" />
                <span>Consumer Secret</span>
              </label>
              <input
                id="wc-cs"
                type="password"
                dir="ltr"
                value={consumerSecret}
                onChange={(e) => setConsumerSecret(e.target.value)}
                placeholder={config?.hasSecret ? '•••••••• (ذخیره شده)' : 'cs_xxxxxxxxxxxxxxxx'}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-xs font-mono focus:outline-none focus:border-[#0F7B33]"
              />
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

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              className="px-4 h-11 rounded-xl border border-[#0F7B33] text-[#0F7B33] text-xs font-bold hover:bg-[#EFF7F1] disabled:opacity-50"
            >
              {testing ? 'در حال تست...' : 'تست اتصال به ووکامرس'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${saving ? 'animate-spin' : ''}`} />
              <span>ذخیره و همگام‌سازی فروشگاه</span>
            </button>
          </div>
        </form>

        {/* Guide & Companion Plugin */}
        <div className="rounded-2xl bg-[#F7FAF8] border border-slate-200/80 p-3.5 space-y-2.5 text-xs text-slate-600 leading-5">
          <p className="font-bold text-slate-900">
            راهنمای دریافت کلید REST API و نصب افزونه اختصاصی وردپرس:
          </p>
          <p>
            ۱. در پیشخوان وردپرس: <strong>ووکامرس ← پیکربندی ← پیشرفته ← REST API</strong>{' '}
            کلید <strong>Read/Write</strong> بسازید و در بالا وارد کنید.
          </p>
          <p>
            ۲. برای مدیریت <strong>بنرهای اپ، قوانین زمان تحویل، ارسال پیامک با فراز اس‌ام‌اس و رفع CORS</strong>، فایل افزونه{' '}
            <code dir="ltr" className="px-1 py-0.5 rounded bg-white border border-slate-200">
              zabilo-wp-bridge.php
            </code>{' '}
            را دانلود و در پوشه{' '}
            <code dir="ltr" className="px-1 py-0.5 rounded bg-white border border-slate-200">
              wp-content/plugins/zabilo-wp-bridge/
            </code>{' '}
            قرار داده و فعال کنید.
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
