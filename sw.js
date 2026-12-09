/* Service worker de la app de Limpieza.
   - La página (index.html) se pide siempre primero a internet: así cada actualización subida a GitHub llega sola.
     Si no hay señal, se abre la última versión guardada.
   - Íconos y fuentes se guardan en el celular para abrir rápido.
   - Las llamadas a Apps Script y las fotos de Drive NO pasan por aquí (van directo). */
const VERSION = '20261209-121653';
const CACHE = 'limpieza-' + VERSION;
const CORE = ['./', './manifest.json', './icon-192.png', './badge-96.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('limpieza-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === location.origin) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./').then(r => r || caches.match(req))));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })));
  }
});

// Notificaciones push: llegan aunque la app esté cerrada o el celular bloqueado.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { titulo: 'Limpieza', cuerpo: e.data ? e.data.text() : '' }; }
  const titulo = d.titulo || 'Limpieza · Jardines de Vicuña Mackenna';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.cuerpo || '', tag: d.etiqueta || undefined, renotify: !!d.etiqueta,
    icon: 'icon-192.png', badge: 'badge-96.png', vibrate: [200, 100, 200], requireInteraction: true, timestamp: Date.now(), data: { ir: d.etiqueta || '' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // Al tocarla se abre la app justo donde corresponde (el aviso para responder, la pauta, los pedidos de ayuda…).
  const ir = (e.notification.data && e.notification.data.ir) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) { if ('focus' in w) { try { w.postMessage({ tipo: 'ir', ir }); } catch (_) {} return w.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow('./' + (ir ? '?ir=' + encodeURIComponent(ir) : '')) : undefined;
  }));
});
