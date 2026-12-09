import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  APP_VERSION,
  extractPushNotificationPayload,
  type PushNotificationData,
  type PushNotificationItem,
} from './storeLogic';
import {
  getCachedPushToken,
  getOrCreatePushDeviceId,
  getPushConsent,
  prependLocalPushNotification,
  registerPushDevice,
  setCachedPushToken,
  setPushConsent,
  trackPushNotificationOpen,
  unregisterPushDevice,
} from './zabiloApi';

declare global {
  interface Window {
    ZabiloNativePush?: {
      hasFirebaseConfigured?: () => boolean;
      consumePendingPushLaunch?: () => string;
      consumePendingPaymentReturn?: () => string;
      requestNotificationPermission?: () => void;
      openExternalUrl?: (url: string) => boolean;
      subscribeToTopic?: (topic: string) => boolean;
      showLocalNotification?: (title: string, body: string, dataJson: string) => boolean;
    };
  }
}

export const ZABILO_PUSH_CHANNEL_ID = 'zabilo_general_notifications';
export const ZABILO_DEFAULT_TOPIC = 'zabilo_all_users';

export interface PushInitCallbacks {
  getPhone: () => string;
  onForegroundNotification: (item: PushNotificationItem) => void;
  onNotificationTap: (payload: PushNotificationData) => void;
}

let activeToken = '';
let listenersBound = false;
let lastHandledTapSignature = '';
let lastHandledTapAt = 0;

function getRuntimePlatform(): 'android' | 'ios' | 'web' {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android') return 'android';
    if (p === 'ios') return 'ios';
  } catch {
    // Ignore platform detection fallback
  }
  return 'web';
}

export function isNativeFirebaseConfigured(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.ZabiloNativePush?.hasFirebaseConfigured?.());
  } catch {
    return false;
  }
}

export function openExternalPushUrl(url: string): void {
  if (typeof window === 'undefined' || !url) return;
  if (Capacitor.isNativePlatform()) {
    const openedNative = window.ZabiloNativePush?.openExternalUrl?.(url);
    if (openedNative) return;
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
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return;
  }
  window.location.assign(url);
}

function buildItemFromPayload(
  payload: PushNotificationData,
  fallbackId?: number
): PushNotificationItem {
  const numId = Number(payload.notification_id || fallbackId || Date.now());
  return {
    id: Number.isFinite(numId) && numId > 0 ? numId : Date.now(),
    title: payload.title || 'اعلان جدید زبیلو',
    body: payload.body || '',
    ...(payload.image ? { image: payload.image } : {}),
    data: payload,
    created_at: new Date().toISOString(),
    read: false,
  };
}

async function ensureNativePushRegistered(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !isNativeFirebaseConfigured() || !getPushConsent()) {
    return;
  }
  try {
    const perm = await PushNotifications.checkPermissions();
    let receive = perm.receive;
    if (receive === 'prompt' || receive === 'prompt-with-rationale') {
      const reqPerm = await PushNotifications.requestPermissions();
      receive = reqPerm.receive;
    }
    if (receive === 'granted') {
      await PushNotifications.register();
      window.ZabiloNativePush?.subscribeToTopic?.(ZABILO_DEFAULT_TOPIC);
    }
  } catch {
    // Ignore transient Play Services unavailability
  }
}

export async function syncPushRegistration(phone?: string): Promise<void> {
  if (!getPushConsent()) return;
  const token = activeToken || getCachedPushToken();
  if (!token) {
    if (Capacitor.isNativePlatform() && isNativeFirebaseConfigured()) {
      await ensureNativePushRegistered();
    }
    return;
  }
  await registerPushDevice({
    fcmToken: token,
    deviceId: getOrCreatePushDeviceId(),
    phone: phone || '',
    platform: getRuntimePlatform(),
    appVersion: APP_VERSION,
    topic: ZABILO_DEFAULT_TOPIC,
  });
}

export async function initializePushNotifications(
  callbacks: PushInitCallbacks
): Promise<() => void> {
  if (typeof window === 'undefined') return () => undefined;

  const handleActionPayload = (raw: unknown) => {
    const payload = extractPushNotificationPayload(raw);
    if (!payload) return;

    const sig = `${payload.notification_id || ''}|${payload.type || ''}|${payload.target_id || ''}|${payload.url || ''}|${payload.title || ''}`;
    const now = Date.now();
    if (sig === lastHandledTapSignature && now - lastHandledTapAt < 3000) {
      return;
    }
    lastHandledTapSignature = sig;
    lastHandledTapAt = now;

    if (payload.notification_id) {
      void trackPushNotificationOpen(payload.notification_id);
    }
    callbacks.onNotificationTap(payload);
  };

  const handleNativePushEvent = (event: Event) => {
    const customEvent = event as CustomEvent<unknown>;
    handleActionPayload(customEvent.detail);
  };

  const handleServiceWorkerMessage = (event: MessageEvent) => {
    const msg = event.data as { type?: string; payload?: unknown } | undefined;
    if (msg?.type === 'zabilo-push-click') {
      handleActionPayload(msg.payload);
    } else if (msg?.type === 'zabilo-push-received') {
      const payload = extractPushNotificationPayload(msg.payload);
      if (!payload) return;
      const item = buildItemFromPayload(payload);
      prependLocalPushNotification(item);
      callbacks.onForegroundNotification(item);
    }
  };

  const handleVisibilityResume = () => {
    if (document.visibilityState === 'visible' && getPushConsent()) {
      if (!activeToken) {
        void ensureNativePushRegistered();
      } else {
        void syncPushRegistration(callbacks.getPhone());
      }
    }
  };

  window.addEventListener('zabilo-push-action', handleNativePushEvent);
  document.addEventListener('visibilitychange', handleVisibilityResume);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
  }

  // Consume launch payload if app was cold-started from a terminated notification tap
  try {
    const pendingJson = window.ZabiloNativePush?.consumePendingPushLaunch?.();
    if (pendingJson && pendingJson.trim()) {
      const parsed = JSON.parse(pendingJson) as unknown;
      setTimeout(() => handleActionPayload(parsed), 50);
    }
  } catch {
    // Ignore malformed pending launch JSON
  }

  const isNative = Capacitor.isNativePlatform();
  const hasFirebase = isNativeFirebaseConfigured();

  if (isNative && !listenersBound) {
    listenersBound = true;

    if (!hasFirebase) {
      try {
        window.ZabiloNativePush?.requestNotificationPermission?.();
      } catch {
        // Ignore Android 13 permission bridge fallback
      }
    } else {
      try {
        if (getRuntimePlatform() === 'android') {
          await PushNotifications.createChannel({
            id: ZABILO_PUSH_CHANNEL_ID,
            name: 'اعلان‌ها و سفارش‌های زبیلو',
            description: 'اطلاع‌رسانی وضعیت سفارش‌ها، تخفیف‌ها و محصولات جدید',
            importance: 4,
            visibility: 1,
            sound: 'default',
            vibration: true,
          }).catch(() => undefined);
        }

        await PushNotifications.addListener('registration', (token) => {
          activeToken = token.value;
          setCachedPushToken(token.value);
          window.ZabiloNativePush?.subscribeToTopic?.(ZABILO_DEFAULT_TOPIC);
          if (getPushConsent()) {
            void registerPushDevice({
              fcmToken: token.value,
              deviceId: getOrCreatePushDeviceId(),
              phone: callbacks.getPhone(),
              platform: getRuntimePlatform(),
              appVersion: APP_VERSION,
              topic: ZABILO_DEFAULT_TOPIC,
            });
          }
        });

        await PushNotifications.addListener('registrationError', () => {
          // Will retry on next resume or toggle
        });

        await PushNotifications.addListener('pushNotificationReceived', (notification) => {
          const payload = extractPushNotificationPayload({
            title: notification.title,
            body: notification.body,
            data: notification.data,
          });
          if (!payload) return;
          const item = buildItemFromPayload(payload);
          prependLocalPushNotification(item);
          callbacks.onForegroundNotification(item);
        });

        await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          handleActionPayload({
            title: action.notification.title,
            body: action.notification.body,
            data: action.notification.data,
          });
        });

        await ensureNativePushRegistered();
      } catch {
        // Non-fatal fallback if Firebase Play Services unavailable on device
      }
    }
  }

  // Re-sync existing token when authenticated user phone changes
  if (getPushConsent() && (activeToken || getCachedPushToken())) {
    void syncPushRegistration(callbacks.getPhone());
  }

  return () => {
    window.removeEventListener('zabilo-push-action', handleNativePushEvent);
    document.removeEventListener('visibilitychange', handleVisibilityResume);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
    }
  };
}

export async function setCustomerPushConsent(
  enabled: boolean,
  phone?: string
): Promise<{ ok: boolean; enabled: boolean; message?: string }> {
  setPushConsent(enabled);

  if (!enabled) {
    await unregisterPushDevice();
    return {
      ok: true,
      enabled: false,
      message: 'اعلان‌ها و اطلاع‌رسانی‌ها برای این دستگاه غیرفعال شد.',
    };
  }

  const isNative = Capacitor.isNativePlatform();
  const hasFirebase = isNativeFirebaseConfigured();

  if (isNative) {
    if (!hasFirebase) {
      try {
        window.ZabiloNativePush?.requestNotificationPermission?.();
      } catch {
        // Ignore fallback permission error
      }
      return {
        ok: true,
        enabled: true,
        message:
          'اعلان‌های درون‌برنامه‌ای فعال است؛ برای دریافت اعلان در حالت بسته بودن اپ باید پیکربندی فایربیس در نسخه نصب‌شده فعال باشد.',
      };
    }

    try {
      const req = await PushNotifications.requestPermissions();
      if (req.receive !== 'granted') {
        setPushConsent(false);
        return {
          ok: false,
          enabled: false,
          message: 'مجوز نمایش اعلان در تنظیمات گوشی مسدود شده است.',
        };
      }
      await PushNotifications.register();
      window.ZabiloNativePush?.subscribeToTopic?.(ZABILO_DEFAULT_TOPIC);
    } catch {
      // Continue syncing cached token if available
    }
  } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'denied') {
        setPushConsent(false);
        return {
          ok: false,
          enabled: false,
          message: 'اجازه نمایش اعلان در مرورگر داده نشد.',
        };
      }
    } catch {
      // Ignore browser permission API error
    }
  }

  await syncPushRegistration(phone);
  return {
    ok: true,
    enabled: true,
    message: 'اعلان‌های زبیلو با موفقیت فعال شد.',
  };
}

export async function unregisterPushOnLogout(): Promise<void> {
  await unregisterPushDevice();
}
