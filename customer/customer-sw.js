/* This cache contains public application assets only, never orders or tokens. */
importScripts('customer-config.js');
const CACHE = `dutt-customer-${self.DUTT_CUSTOMER_CONFIG.release}`;
const ROOT = new URL('./', self.location).pathname;
const core = ['./', 'index.html', 'customer-shell.css', 'customer-runtime.js', 'customer-config.js', 'flutter_bootstrap.js', 'flutter.js', 'main.dart.js', 'manifest.json', 'icons/Icon-192.png', 'icons/Icon-512.png'];
// Persist only an enabled/disabled bit, not an account identifier or token.
function pushSession(write) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dutt-customer-push-session', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('session');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('session', write === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('session');
      const operation = write === undefined ? store.get('enabled') : store.put(write === true, 'enabled');
      tx.oncomplete = () => { db.close(); resolve(operation.result === true); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  });
}
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(core))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('dutt-customer-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', event => {
  if (event.data?.type === 'activate-customer-update') self.skipWaiting();
  if (event.data?.type === 'customer-push-session') event.waitUntil(pushSession(event.data.enabled).then(() => event.ports[0]?.postMessage('saved')));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.headers.has('authorization') || url.origin !== self.location.origin || !url.pathname.startsWith(ROOT)) return;
  const relative = url.pathname.slice(ROOT.length);
  if (relative !== '' && !core.includes(relative) && !['assets/', 'canvaskit/', 'icons/'].some(prefix => relative.startsWith(prefix))) return;
  if (event.request.mode !== 'navigate' && !/\.(?:js|css|json|png|woff2?|ttf|wasm)$/.test(url.pathname)) return;
  if (url.search || url.pathname.includes('/__')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(event.request);
    if (saved) return saved;
    const response = await fetch(event.request);
    if (response.ok && response.type === 'basic' && !/no-store/i.test(response.headers.get('cache-control') || '')) await cache.put(event.request, response.clone());
    return response;
  })());
});
self.addEventListener('push', event => event.waitUntil((async () => {
  if (!(await pushSession())) return;
  let payload; try { payload = event.data?.json(); } catch { return; }
  if (!payload) return;
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const visible = clients.filter(client => new URL(client.url).pathname.startsWith(ROOT) && client.visibilityState === 'visible');
  if (visible.length) { for (const client of visible) client.postMessage({ isFirebaseMessaging: true, messageType: 'push-received', ...payload }); return; }
  const notification = payload.notification || {};
  await self.registration.showNotification(notification.title || payload.data?.title || 'DUTT', {
    body: notification.body || payload.data?.body || '', icon: `${ROOT}icons/Icon-192.png`,
    tag: payload.fcmMessageId || payload.messageId, data: { ...(payload.data || {}), duttCustomer: true }
  });
})()));
self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.notification.data?.duttCustomer !== true) return;
  event.waitUntil((async () => {
    if (!(await pushSession())) return;
    const url = new URL(ROOT, self.location.origin);
    const data = event.notification.data;
    for (const key of ['orderId', 'action', 'type']) if (typeof data[key] === 'string') url.searchParams.set(key, data[key]);
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).origin === url.origin && new URL(client.url).pathname.startsWith(ROOT));
    if (existing) { await existing.focus(); existing.postMessage({ type: 'dutt-customer-notification', payload: data }); }
    else await self.clients.openWindow(url.href);
  })());
});
