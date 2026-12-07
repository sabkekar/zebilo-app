import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import {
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
      requestNotificationPermission?: () => void;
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

export async function syncPushRegistration(phone?: string): Promise<void> {
  if (!getPushConsent()) return;
  const token = activeToken || getCachedPushToken();
  if (!token) return;
  await registerPushDevice({
    fcmToken: token,
    deviceId: getOrCreatePushDeviceId(),
    phone: phone || '',
    platform: getRuntimePlatform(),
    appVersion: '1.0.0',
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

  window.addEventListener('zabilo-push-action', handleNativePushEvent);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
  }

  // Consume launch payload if app was cold-started from a terminated notification tap
  try {
    const pendingJson = window.ZabiloNativePush?.consumePendingPushLaunch?.();
    if (pendingJson && pendingJson.trim()) {
      const parsed = JSON.parse(pendingJson) as unknown;
      setTimeout(() => handleActionPayload(parsed), 150);
    }
  } catch {
    // Ignore malformed pending launch JSON
  }

  const isNative = Capacitor.isNativePlatform();
  const hasFirebase = window.ZabiloNativePush?.hasFirebaseConfigured?.() ?? false;

  if (isNative && !listenersBound) {
    listenersBound = true;
    try {
      window.ZabiloNativePush?.requestNotificationPermission?.();
    } catch {
      // Ignore Android 13 permission bridge fallback
    }

    if (hasFirebase) {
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
          if (getPushConsent()) {
            void registerPushDevice({
              fcmToken: token.value,
              deviceId: getOrCreatePushDeviceId(),
              phone: callbacks.getPhone(),
              platform: getRuntimePlatform(),
              appVersion: '1.0.0',
              topic: ZABILO_DEFAULT_TOPIC,
            });
          }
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

        if (getPushConsent()) {
          const perm = await PushNotifications.checkPermissions();
          let receive = perm.receive;
          if (receive === 'prompt' || receive === 'prompt-with-rationale') {
            const reqPerm = await PushNotifications.requestPermissions();
            receive = reqPerm.receive;
          }
          if (receive === 'granted') {
            await PushNotifications.register();
          }
        }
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
  const hasFirebase = window.ZabiloNativePush?.hasFirebaseConfigured?.() ?? false;

  if (isNative) {
    try {
      window.ZabiloNativePush?.requestNotificationPermission?.();
      if (hasFirebase) {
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
      }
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
