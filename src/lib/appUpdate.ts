import {
  APP_VERSION,
  buildMyketStoreLinks,
  evaluateAppUpdate,
  normalizeSemVerString,
  type AppUpdateConfig,
  type AppUpdateEvaluation,
} from './storeLogic';
import { getAppVersionConfig, isNativeCapacitorRuntime } from './zabiloApi';

const DISMISSED_UPDATE_KEY = 'zabilo_dismissed_update_version_v1';

interface NativeUpdateBridge {
  getInstalledVersion?: () => string;
  openMyketStore?: (rawUrlOrPkg?: string) => boolean;
}

export type InAppUpdateProgressStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'installing'
  | 'reloading'
  | 'redirected'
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

export function hasNativeStoreRedirect(): boolean {
  return typeof getNativeUpdateBridge()?.openMyketStore === 'function';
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
    isNativeAndroid: isNativeCapacitorRuntime() || hasNativeStoreRedirect(),
  };
}

export function openMyketStoreUpdate(storeUrl?: string | null): boolean {
  const links = buildMyketStoreLinks(storeUrl);
  if (typeof window === 'undefined') return false;

  const bridge = getNativeUpdateBridge();
  if (bridge?.openMyketStore) {
    try {
      return Boolean(bridge.openMyketStore(links.webUrl));
    } catch {
      // Fallback below
    }
  }

  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (inIframe && typeof document !== 'undefined') {
    const anchor = document.createElement('a');
    anchor.href = links.webUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  }

  try {
    window.location.assign(links.webUrl);
    return true;
  } catch {
    return false;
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
