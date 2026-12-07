import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { type InAppUpdateProgress } from '../lib/appUpdate';
import { toPersianDigits, type AppUpdateEvaluation } from '../lib/storeLogic';

interface AppUpdateModalProps {
  open: boolean;
  evaluation: AppUpdateEvaluation;
  progress: InAppUpdateProgress;
  isNativeAndroid: boolean;
  onStartUpdate: () => void;
  onCancelDownload: () => void;
  onOpenInstallPermission: () => void;
  onDownloadApkExternal?: (apkUrl: string) => void;
  onDismiss: () => void;
}

function formatMegabytesNumber(bytes?: number): string {
  if (!bytes || bytes <= 0) return '۰.۰';
  const mb = bytes / (1024 * 1024);
  return toPersianDigits(mb.toFixed(1));
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  evaluation,
  progress,
  isNativeAndroid,
  onStartUpdate,
  onCancelDownload,
  onOpenInstallPermission,
  onDownloadApkExternal,
  onDismiss,
}) => {
  if (!open) return null;

  const isBusy =
    progress.status === 'downloading' ||
    progress.status === 'reloading';
  const canDismiss = !evaluation.forceUpdate && !isBusy;
  const pct = Math.max(0, Math.min(100, Math.round(progress.progress || 0)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بروزرسانی نسخه اپلیکیشن زبیلو"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                evaluation.forceUpdate
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-[#EBF7EE] text-[#0F7B33]'
              }`}
            >
              {evaluation.forceUpdate ? (
                <ShieldAlert className="w-6 h-6" />
              ) : (
                <Sparkles className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900">
                {evaluation.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                نسخه فعلی {toPersianDigits(evaluation.currentVersion)} ← نسخه جدید{' '}
                <span className="font-bold text-[#0F7B33]">
                  {toPersianDigits(evaluation.latestVersion)}
                </span>
              </p>
            </div>
          </div>

          {canDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="بستن پنجره بروزرسانی"
              className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Force Update Alert */}
        {evaluation.forceUpdate && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 font-semibold leading-5">
            این بروزرسانی برای ادامه استفاده پایدار و امن از زبیلو ضروری است.
          </div>
        )}

        {/* Release Notes */}
        <div className="rounded-2xl bg-[#F7FAF8] border border-slate-200/80 p-3.5 space-y-1.5">
          <p className="text-xs font-extrabold text-slate-800">تغییرات و بهبودهای نسخه جدید:</p>
          <p className="text-xs text-slate-600 leading-6 whitespace-pre-line">
            {evaluation.releaseNotes}
          </p>
        </div>

        {/* Download / Install Progress */}
        {(isBusy || progress.status === 'installing' || progress.status === 'needs_permission' || progress.status === 'error') && (
          <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5 bg-white">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-800 flex items-center gap-1.5">
                {progress.status === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : progress.status === 'installing' || progress.status === 'reloading' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B33] shrink-0" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-[#0F7B33] animate-spin shrink-0" />
                )}
                <span>
                  {progress.message ||
                    (progress.status === 'downloading'
                      ? 'در حال دانلود نسخه جدید...'
                      : progress.status === 'installing'
                        ? 'در حال آماده‌سازی نصب...'
                        : 'در حال بروزرسانی...')}
                </span>
              </span>
              {progress.status !== 'error' && (
                <span className="text-[#0F7B33] tabular-nums">{toPersianDigits(pct)}٪</span>
              )}
            </div>

            {progress.status !== 'error' && (
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F7B33] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}

            {Boolean(progress.downloadedBytes && progress.totalBytes) && (
              <p className="text-[11px] text-slate-500 text-left tabular-nums">
                {formatMegabytesNumber(progress.downloadedBytes)} از{' '}
                {formatMegabytesNumber(progress.totalBytes)} مگابایت
              </p>
            )}

            {progress.status === 'needs_permission' && (
              <button
                type="button"
                onClick={onOpenInstallPermission}
                className="w-full h-10 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition"
              >
                اعطای مجوز نصب اپلیکیشن در تنظیمات گوشی
              </button>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          {progress.status === 'downloading' && isNativeAndroid ? (
            <button
              type="button"
              onClick={onCancelDownload}
              className="w-full h-11 rounded-2xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition"
            >
              توقف دانلود
            </button>
          ) : (
            <button
              type="button"
              data-testid="start-app-update-btn"
              disabled={isBusy}
              onClick={onStartUpdate}
              className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] disabled:opacity-60 flex items-center justify-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              <span>
                {progress.status === 'installing' && isNativeAndroid
                  ? 'نصب مجدد نسخه جدید'
                  : isNativeAndroid
                    ? 'دانلود و نصب نسخه جدید'
                    : 'بروزرسانی درون‌برنامه‌ای'}
              </span>
            </button>
          )}

          {!isNativeAndroid && evaluation.apkUrl && onDownloadApkExternal && (
            <button
              type="button"
              onClick={() => onDownloadApkExternal(evaluation.apkUrl!)}
              className="w-full h-11 rounded-2xl bg-[#EBF7EE] text-[#0F7B33] text-xs font-bold hover:bg-[#DCEFE2] transition"
            >
              دانلود فایل نصب مستقیم اندروید (APK)
            </button>
          )}

          {canDismiss && (
            <button
              type="button"
              data-testid="dismiss-app-update-btn"
              onClick={onDismiss}
              className="w-full h-10 rounded-2xl text-xs font-semibold text-slate-500 hover:bg-slate-100 transition"
            >
              بعداً یادآوری کن
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
