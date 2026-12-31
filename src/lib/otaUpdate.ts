import {
  APP_VERSION,
  compareSemVer,
  normalizeSemVerString,
} from './storeLogic';
import { DEFAULT_WP_SITE_URL, isNativeCapacitorRuntime } from './zabiloApi';

export interface OtaManifest {
  ok?: boolean;
  enabled: boolean;
  version: string;
  url: string;
  sha256: string;
  sizeBytes?: number;
  minNativeVersion?: string;
  notes?: string;
  updatedAt?: string;
}

export interface NativeOtaState {
  activeVersion: string;
  nativeVersion: string;
  nativeVersionCode: number;
  pendingVersion: string;
  rolledBackVersion: string;
  isOtaActive: boolean;
}

export interface OtaStatusEventDetail {
  status: 'downloading' | 'verifying' | 'extracting' | 'ready' | 'error' | 'idle';
  version?: string;
  progress?: number;
  message?: string;
}

export interface OtaEvaluationResult {
  shouldDownload: boolean;
  reason: string;
  targetVersion: string;
}

interface NativeOtaBridge {
  getOtaState?: () => string;
  confirmBundleReady?: () => boolean;
  downloadAndStageBundle?: (url: string, version: string, sha256: string) => boolean;
  applyPendingUpdateNow?: () => boolean;
  resetToBuiltinBundle?: () => boolean;
}

const SAFE_SHA256_RE = /^[a-f0-9]{64}$/;
const SAFE_SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export function isValidOtaHttpsUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' || !parsed.hostname) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function evaluateOtaUpdate(
  manifest: Partial<OtaManifest> | null | undefined,
  state: Partial<NativeOtaState> | null | undefined
): OtaEvaluationResult {
  if (!manifest || !manifest.enabled) {
    return { shouldDownload: false, reason: 'disabled', targetVersion: '' };
  }
  const targetVersion = String(manifest.version || '').trim().replace(/^v/, '');
  if (!SAFE_SEMVER_RE.test(targetVersion)) {
    return { shouldDownload: false, reason: 'invalid_version', targetVersion: '' };
  }
  if (!isValidOtaHttpsUrl(manifest.url)) {
    return { shouldDownload: false, reason: 'invalid_url', targetVersion: '' };
  }
  const sha = String(manifest.sha256 || '').trim().toLowerCase();
  if (!SAFE_SHA256_RE.test(sha)) {
    return { shouldDownload: false, reason: 'invalid_sha256', targetVersion: '' };
  }

  const nativeVersion = normalizeSemVerString(state?.nativeVersion, APP_VERSION);
  const activeVersion = state?.activeVersion
    ? normalizeSemVerString(state.activeVersion, nativeVersion)
    : nativeVersion;
  const pendingVersion = state?.pendingVersion
    ? normalizeSemVerString(state.pendingVersion, '')
    : '';
  const rolledBackVersion = String(state?.rolledBackVersion || '').trim().replace(/^v/, '');

  if (manifest.minNativeVersion) {
    const minNat = normalizeSemVerString(manifest.minNativeVersion, '1.0.0');
    if (compareSemVer(nativeVersion, minNat) < 0) {
      return { shouldDownload: false, reason: 'native_too_old', targetVersion };
    }
  }

  if (rolledBackVersion && compareSemVer(targetVersion, rolledBackVersion) === 0) {
    return { shouldDownload: false, reason: 'rolled_back', targetVersion };
  }

  if (pendingVersion && compareSemVer(targetVersion, pendingVersion) <= 0) {
    return { shouldDownload: false, reason: 'already_staged', targetVersion };
  }

  const currentEffective =
    compareSemVer(activeVersion, nativeVersion) >= 0 ? activeVersion : nativeVersion;
  if (compareSemVer(targetVersion, currentEffective) <= 0) {
    return { shouldDownload: false, reason: 'up_to_date', targetVersion };
  }

  return { shouldDownload: true, reason: 'update_available', targetVersion };
}

function getNativeOtaBridge(): NativeOtaBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { ZabiloNativeOta?: NativeOtaBridge }).ZabiloNativeOta;
  return bridge ?? null;
}

export function hasNativeOtaSupport(): boolean {
  const bridge = getNativeOtaBridge();
  return Boolean(bridge && typeof bridge.downloadAndStageBundle === 'function');
}

export function readNativeOtaState(): NativeOtaState | null {
  const bridge = getNativeOtaBridge();
  if (!bridge?.getOtaState) return null;
  try {
    const raw = bridge.getOtaState();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NativeOtaState>;
    return {
      activeVersion: String(parsed.activeVersion || ''),
      nativeVersion: normalizeSemVerString(parsed.nativeVersion, APP_VERSION),
      nativeVersionCode: Number(parsed.nativeVersionCode || 0),
      pendingVersion: String(parsed.pendingVersion || ''),
      rolledBackVersion: String(parsed.rolledBackVersion || ''),
      isOtaActive: Boolean(parsed.isOtaActive),
    };
  } catch {
    return null;
  }
}

export function confirmNativeOtaReady(): void {
  const bridge = getNativeOtaBridge();
  if (bridge?.confirmBundleReady) {
    try {
      bridge.confirmBundleReady();
    } catch {
      // Non-fatal
    }
  }
}

export function applyPendingOtaNow(): boolean {
  const bridge = getNativeOtaBridge();
  if (!bridge?.applyPendingUpdateNow) return false;
  try {
    return Boolean(bridge.applyPendingUpdateNow());
  } catch {
    return false;
  }
}

export async function fetchOtaManifest(): Promise<OtaManifest | null> {
  try {
    const res = await fetch(`${DEFAULT_WP_SITE_URL}/wp-json/zabilo/v1/app-ota/manifest`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<OtaManifest>;
    if (!data || typeof data.enabled !== 'boolean') return null;
    return {
      ok: Boolean(data.ok),
      enabled: data.enabled,
      version: String(data.version || ''),
      url: String(data.url || ''),
      sha256: String(data.sha256 || ''),
      sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
      minNativeVersion: data.minNativeVersion ? String(data.minNativeVersion) : undefined,
      notes: data.notes ? String(data.notes) : undefined,
      updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export async function checkAndStageOtaInBackground(
  onStatus?: (detail: OtaStatusEventDetail) => void
): Promise<OtaEvaluationResult> {
  if (!isNativeCapacitorRuntime() || !hasNativeOtaSupport()) {
    return { shouldDownload: false, reason: 'not_native', targetVersion: '' };
  }
  const state = readNativeOtaState();
  if (state?.pendingVersion) {
    onStatus?.({
      status: 'ready',
      version: state.pendingVersion,
      progress: 100,
    });
    return {
      shouldDownload: false,
      reason: 'already_staged',
      targetVersion: state.pendingVersion,
    };
  }

  const manifest = await fetchOtaManifest();
  const evalResult = evaluateOtaUpdate(manifest, state);
  if (!evalResult.shouldDownload || !manifest) {
    return evalResult;
  }

  const bridge = getNativeOtaBridge();
  if (bridge?.downloadAndStageBundle) {
    bridge.downloadAndStageBundle(
      manifest.url.trim(),
      evalResult.targetVersion,
      manifest.sha256.trim().toLowerCase()
    );
  }
  return evalResult;
}
