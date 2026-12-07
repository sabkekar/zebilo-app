import {
  APP_VERSION,
  evaluateAppUpdate,
  normalizeSemVerString,
  sanitizeSafeUpdateUrl,
  type AppUpdateConfig,
  type AppUpdateEvaluation,
} from './storeLogic';
import { getAppVersionConfig, isNativeCapacitorRuntime } from './zabiloApi';

const DISMISSED_UPDATE_KEY = 'zabilo_dismissed_update_version_v1';

interface NativeUpdateBridge {
  getInstalledVersion?: () => string;
  downloadAndInstallApk?: (apkUrl: string) => boolean;
  cancelApkDownload?: () => boolean;
  openInstallPermissionSettings?: () => void;
}

export type InAppUpdateProgressStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'needs_permission'
  | 'installing'
  | 'reloading'
  | 'cancelled'
  | 'error';

export interface InAppUpdateProgress {
  status: InAppUpdateProgressStatus;
  progress: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

function getNativeUpdateBridge(): NativeUpdateBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (
    window as unknown as {
      ZabiloNativeUpdate?: NativeUpdateBridge;
    }
  ).ZabiloNativeUpdate;
  return bridge ?? null;
}

export function getInstalledAppVersion(): string {
  const bridge = getNativeUpdateBridge();
  if (bridge?.getInstalledVersion) {
    try {
      const raw = bridge.getInstalledVersion();
      if (raw) {
        const parsed = JSON.parse(raw) as { versionName?: string };
        if (parsed.versionName) {
          return normalizeSemVerString(parsed.versionName, APP_VERSION);
        }
      }
    } catch {
      // Fallback to bundled APP_VERSION
    }
  }
  return APP_VERSION;
}

export function hasNativeApkInstaller(): boolean {
  return typeof getNativeUpdateBridge()?.downloadAndInstallApk === 'function';
}

export function getDismissedUpdateVersion(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(DISMISSED_UPDATE_KEY) || '';
  } catch {
    return '';
  }
}

export function dismissUpdateVersion(version: string): void {
  if (typeof window === 'undefined' || !version) return;
  try {
    window.localStorage.setItem(DISMISSED_UPDATE_KEY, version);
  } catch {
    // Ignore storage error
  }
}

export async function checkServiceWorkerUpdateAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    isNativeCapacitorRuntime() ||
    !('serviceWorker' in navigator)
  ) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return false;
    await reg.update().catch(() => undefined);
    return Boolean(reg.waiting);
  } catch {
    return false;
  }
}

export interface FullUpdateCheckResult {
  evaluation: AppUpdateEvaluation;
  swUpdateAvailable: boolean;
  isNativeAndroid: boolean;
}

export async function checkForAppUpdate(
  remoteUpdateOverride?: Partial<AppUpdateConfig> | null
): Promise<FullUpdateCheckResult> {
  const currentVersion = getInstalledAppVersion();
  const [config, swUpdateAvailable] = await Promise.all([
    remoteUpdateOverride
      ? Promise.resolve(remoteUpdateOverride)
      : getAppVersionConfig().catch(() => undefined),
    checkServiceWorkerUpdateAvailable(),
  ]);

  const evaluation = evaluateAppUpdate(currentVersion, config, {
    swUpdateAvailable,
    dismissedVersion: getDismissedUpdateVersion(),
  });

  return {
    evaluation,
    swUpdateAvailable,
    isNativeAndroid: isNativeCapacitorRuntime() || hasNativeApkInstaller(),
  };
}

export function cancelInAppApkDownload(): void {
  try {
    getNativeUpdateBridge()?.cancelApkDownload?.();
  } catch {
    // Ignore cancel errors
  }
}

export function openAndroidInstallSettings(): void {
  try {
    getNativeUpdateBridge()?.openInstallPermissionSettings?.();
  } catch {
    // Ignore
  }
}

export async function applyWebInAppUpdate(
  onProgress: (state: InAppUpdateProgress) => void
): Promise<void> {
  onProgress({
    status: 'downloading',
    progress: 35,
    message: 'در حال دریافت فایل‌های نسخه جدید...',
  });

  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => undefined);
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  onProgress({
    status: 'installing',
    progress: 78,
    message: 'در حال بروزرسانی حافظه برنامه...',
  });

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    } catch {
      // Ignore cache cleanup failure
    }
  }

  onProgress({
    status: 'reloading',
    progress: 100,
    message: 'نسخه جدید آماده شد، در حال بارگذاری مجدد...',
  });

  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  }
}

export function startNativeApkUpdate(
  apkUrl: string,
  onProgress: (state: InAppUpdateProgress) => void
): () => void {
  const safeUrl = sanitizeSafeUpdateUrl(apkUrl);
  const bridge = getNativeUpdateBridge();

  if (!safeUrl || !bridge?.downloadAndInstallApk) {
    onProgress({
      status: 'error',
      progress: 0,
      message: 'لینک دانلود نسخه جدید معتبر نیست یا نصب درون‌برنامه‌ای در دسترس نیست.',
    });
    return () => {};
  }

  const handleProgressEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{
      status?: string;
      progress?: number;
      downloadedBytes?: number;
      totalBytes?: number;
      message?: string;
    }>).detail;
    if (!detail) return;

    const rawStatus = String(detail.status || 'downloading');
    let mappedStatus: InAppUpdateProgressStatus = 'downloading';
    if (rawStatus === 'needs_permission') mappedStatus = 'needs_permission';
    else if (rawStatus === 'installing') mappedStatus = 'installing';
    else if (rawStatus === 'cancelled') mappedStatus = 'cancelled';
    else if (rawStatus === 'error') mappedStatus = 'error';

    onProgress({
      status: mappedStatus,
      progress: Math.max(0, Math.min(100, Number(detail.progress || 0))),
      downloadedBytes: Number(detail.downloadedBytes || 0),
      totalBytes: Number(detail.totalBytes || 0),
      message: detail.message,
    });
  };

  window.addEventListener('zabilo-update-progress', handleProgressEvent);

  onProgress({
    status: 'downloading',
    progress: 2,
    message: 'در حال اتصال به سرور برای دریافت نسخه جدید...',
  });

  const started = bridge.downloadAndInstallApk(safeUrl);
  if (!started) {
    window.removeEventListener('zabilo-update-progress', handleProgressEvent);
    onProgress({
      status: 'error',
      progress: 0,
      message: 'امکان شروع دانلود نسخه جدید وجود نداشت. لطفاً دوباره تلاش کنید.',
    });
    return () => {};
  }

  return () => {
    window.removeEventListener('zabilo-update-progress', handleProgressEvent);
  };
}
