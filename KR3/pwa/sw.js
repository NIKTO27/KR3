const CACHE_NAME = 'gamestore-shell-v3';
const DYNAMIC_CACHE_NAME = 'gamestore-dynamic-v1';

const ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/config.js',
  '/styles.css',
  '/manifest.json',
  '/content/home.html',
  '/content/about.html',
  '/content/games.html',
  '/data/games.json',
  '/icons/favicon.ico',
  '/icons/favicon-16x16.png',
  '/icons/favicon-32x32.png',
  '/icons/favicon-48x48.png',
  '/icons/favicon-64x64.png',
  '/icons/favicon-128x128.png',
  '/icons/favicon-256x256.png',
  '/icons/favicon-512x512.png',
  '/icons/icon-152x152.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== DYNAMIC_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Пути, которые SW никогда не кэширует — всегда идут в сеть
const NETWORK_ONLY = ['/subscribe', '/unsubscribe', '/snooze', '/api/', '/socket.io/'];

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Запросы к другим origin-ам (CDN и т.п.) — не трогаем
  if (url.origin !== self.location.origin) return;

  // Не-GET запросы (POST и т.д.) — всегда в сеть, без кэша
  if (event.request.method !== 'GET') return;

  // API и служебные маршруты — всегда в сеть
  if (NETWORK_ONLY.some((p) => url.pathname.startsWith(p))) return;

  // Динамические страницы контента — Network First с fallback на кэш
  if (url.pathname.startsWith('/content/')) {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          const resClone = networkRes.clone();
          caches.open(DYNAMIC_CACHE_NAME).then((cache) => {
            cache.put(event.request, resClone);
          });
          return networkRes;
        })
        .catch(
          () =>
            caches
              .match(event.request)
              .then((cached) => cached || caches.match('/content/home.html'))
        )
    );
    return;
  }

  // Всё остальное — Cache First (статика App Shell)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(DYNAMIC_CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'GameStore', body: '', reminderId: null };
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data.body = event.data.text();
    }
  }
  const options = {
    body: data.body,
    icon: '/icons/favicon-128x128.png',
    badge: '/icons/favicon-48x48.png',
    data: { reminderId: data.reminderId },
  };
  if (data.reminderId) {
    options.actions = [{ action: 'snooze', title: 'Отложить на 5 минут' }];
  }
  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;

  if (action === 'snooze') {
    const reminderId = notification.data?.reminderId;
    event.waitUntil(
      fetch(`/snooze?reminderId=${reminderId}`, { method: 'POST' })
        .then(() => notification.close())
        .catch((err) => console.error('Snooze failed:', err))
    );
    return;
  }

  notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) return clientList[0].focus();
      return clients.openWindow('/');
    })
  );
});
