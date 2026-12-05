import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileArchive,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';

interface AndroidApkModalProps {
  open: boolean;
  onClose: () => void;
}

export const AndroidApkModal: React.FC<AndroidApkModalProps> = ({
  open,
  onClose,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (!open) return null;

  const liveUrl =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? window.location.origin
      : 'https://ais-pre-pae5ki6idlejlj3onn3lc2-487010142333.europe-west2.run.app';

  const localCommands = `npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug`;

  const copyText = async (text: string, kind: 'url' | 'cmd') => {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(text);
    if (kind === 'url') {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } else {
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EFF7F1] text-[#0F7B33] flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                دریافت خروجی APK اندروید
              </h2>
              <p className="text-xs text-slate-500">
                تبدیل اپلیکیشن زبیلو به فایل نصبی APK با اتصال به وردپرس
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره خروجی APK"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200/70 p-3.5 text-xs text-amber-950 leading-6">
          محیط پیش‌نمایش فعلی فاقد Android SDK و Gradle برای کامپایل مستقیم باینری <code>.apk</code> است؛ اما تمام فایل‌های پیکربندی <strong>PWA</strong>، <strong>Capacitor</strong> (<code>capacitor.config.json</code>) و <strong>GitHub Actions</strong> داخل پروژه آماده شده‌اند تا در چند دقیقه فایل <code>.apk</code> بسازید.
        </div>

        {/* Method 1: PWABuilder */}
        <div className="rounded-2xl border border-[#D4EAD9] bg-[#F7FBF8] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#114222]">
              روش ۱ (سریع‌ترین): ساخت آنلاین APK با PWABuilder
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-6">
            آدرس زیر را کپی کرده و در سایت <strong>PWABuilder</strong> وارد کنید، سپس گزینه <strong>Package For Stores ← Android</strong> را بزنید تا فایل <code>.apk</code> آماده نصب روی گوشی دانلود شود.
          </p>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              dir="ltr"
              aria-label="آدرس اپلیکیشن زبیلو"
              value={liveUrl}
              className="flex-1 h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs font-mono text-slate-700"
            />
            <button
              type="button"
              onClick={() => void copyText(liveUrl, 'url')}
              className="h-10 px-3 rounded-xl bg-white border border-[#CBE5D2] text-[#0F7B33] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'کپی شد' : 'کپی آدرس'}</span>
            </button>
          </div>

          <a
            href="https://www.pwabuilder.com"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 rounded-xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0A5F26] transition"
          >
            <span>باز کردن PWABuilder برای ساخت APK</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* Method 2: GitHub Actions / Capacitor */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3">
          <div className="flex items-center gap-2">
            <FileArchive className="w-4 h-4 text-[#0F7B33]" />
            <h3 className="text-sm font-extrabold text-slate-900">
              روش ۲: بیلد خودکار با Capacitor و GitHub Actions
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-6">
            فایل <code>.github/workflows/build-android-apk.yml</code> و <code>capacitor.config.json</code> در ریشه پروژه ساخته شده‌اند. با انتقال پروژه به GitHub، در تب <strong>Actions</strong> فایل <code>app-debug.apk</code> به‌صورت خودکار ساخته می‌شود. یا در سیستم شخصی خود دستورات زیر را اجرا کنید:
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Terminal className="w-3.5 h-3.5 text-[#0F7B33]" />
                <span>دستورات ساخت محلی با Android Studio / Gradle</span>
              </span>
              <button
                type="button"
                onClick={() => void copyText(localCommands, 'cmd')}
                className="inline-flex items-center gap-1 text-[#0F7B33] font-bold hover:underline"
              >
                {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCmd ? 'کپی شد' : 'کپی دستورات'}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="bg-slate-900 text-slate-100 p-3 rounded-xl text-[11px] overflow-x-auto leading-5"
            >
              {localCommands}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
