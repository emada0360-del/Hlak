// Service worker: تثبيت الصفحة + عمل بدون إنترنت + إشعارات الدفع
var CACHE = 'halak-v2';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// الصفحات: الشبكة أولاً (دائماً أحدث نسخة) وإذا بطيئة أو لا يوجد إنترنت نستخدم النسخة المحفوظة
async function netFirst(url) {
  var cache = await caches.open(CACHE);
  var net = fetch(url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    if (res && res.ok) cache.put(url, res.clone());
    return res;
  });
  var timeout = new Promise(function (r) { setTimeout(function () { r(null); }, 4000); });
  try {
    var first = await Promise.race([net.catch(function () { return null; }), timeout]);
    if (first) return first;
    var cached = await cache.match(url);
    if (cached) return cached;
    return await net;
  } catch (e) {
    var c = await cache.match(url);
    return c || Response.error();
  }
}

// الملفات الثابتة (أيقونات، pwa.js): من الذاكرة فوراً وتتحدث بالخلفية
async function swr(url) {
  var cache = await caches.open(CACHE);
  var hit = await cache.match(url);
  var net = fetch(url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    if (res && res.ok) cache.put(url, res.clone());
    return res;
  }).catch(function () { return null; });
  return hit || (await net) || Response.error();
}

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (u.origin !== self.location.origin) return;           // Firebase والخطوط وغيرها: المتصفح يتصرف
  u.hash = '';
  var url = u.href;
  if (r.mode === 'navigate' || /\.html$/.test(u.pathname) || /webpush-config\.json$/.test(u.pathname) || /\/$/.test(u.pathname)) {
    e.respondWith(netFirst(url));
  } else if (/\.(png|webmanifest|js)$/.test(u.pathname)) {
    e.respondWith(swr(url));
  }
});

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { try { d = { notification: { body: e.data.text() } }; } catch (y) {} }
  var n = d.notification || {}, data = d.data || {};
  var role = data.role === 'barber' ? 'barber' : 'customer';
  var opts = { body: n.body || data.body || '', icon: 'icon-' + role + '-192.png', badge: 'icon-' + role + '-192.png', dir: 'rtl', lang: 'ar', data: data };
  if (data.tag) opts.tag = data.tag;
  e.waitUntil(self.registration.showNotification(n.title || data.title || 'حلاق', opts));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var role = (e.notification.data || {}).role === 'barber' ? 'barber' : 'customer';
  var url = self.registration.scope + role + '.html';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if ('focus' in cs[i]) return cs[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
