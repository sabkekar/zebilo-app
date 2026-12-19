const CACHE_NAME = 'zabilo-pwa-v20';
const STATIC_ASSETS = ['/', '/manifest.webmanifest', '/favicon.png', '/pwa-192x192.png', '/apple-touch-icon.png'];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.url.includes('/api/')) {
    return;
  }
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'اعلان جدید زبیلو', body: event.data ? event.data.text() : '' };
  }

  const data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  const title = payload.title || data.title || 'زبیلو';
  const body = payload.body || data.body || 'یک پیام جدید از زبیلو دارید.';
  const image = payload.image || data.image || undefined;

  const showPromise = self.registration.showNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/favicon.png',
    ...(image ? { image } : {}),
    dir: 'rtl',
    lang: 'fa-IR',
    data,
  });

  const notifyClientsPromise = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientsList) => {
      for (const client of clientsList) {
        client.postMessage({ type: 'zabilo-push-received', payload: { title, body, data } });
      }
    });

  event.waitUntil(Promise.all([showPromise, notifyClientsPromise]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'zabilo-push-click', payload });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
