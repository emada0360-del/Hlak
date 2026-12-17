/* pwa.js — تثبيت التطبيق على الآيفون (إضافة للشاشة الرئيسية) + إشعارات الويب
   يُحمَّل فقط عند فتح الصفحة من المتصفح، وليس داخل تطبيق الأندرويد/الآيفون. */
(function () {
  'use strict';
  var DB = 'https://halk-64ee9-default-rtdb.europe-west1.firebasedatabase.app';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var role = /barber/i.test(location.pathname) ? 'barber' : 'customer';
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var dm = function (m) { try { return window.matchMedia && matchMedia('(display-mode: ' + m + ')').matches; } catch (e) { return false; } };
  // الدفع (Push) على الآيفون يظهر فقط داخل تطبيق الشاشة الرئيسية، فوجوده علامة موثوقة أنك داخل التطبيق المثبّت
  var hasPush = ('Notification' in window) && ('serviceWorker' in navigator) && ('PushManager' in window);
  var standalone = navigator.standalone === true || dm('standalone') || dm('fullscreen') || dm('minimal-ui') || (isIOS && hasPush);
  var iosV = (function () { var m = ua.match(/OS (\d+)[_.](\d+)/); return m ? [+m[1], +m[2]] : [0, 0]; })();
  var iosOld = iosV[0] > 0 && (iosV[0] < 16 || (iosV[0] === 16 && iosV[1] < 4));
  var base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  var tid = null;

  window.PWA = { role: role, isIOS: isIOS, standalone: standalone, hasPush: hasPush };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function phone() { return (ls('ph') || '').replace(/\D/g, ''); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  var STY = 'position:fixed;left:10px;right:10px;z-index:9998;direction:rtl;font:500 14px/1.6 Tajawal,system-ui,sans-serif;color:#1c2420;background:#fff;border:1px solid #e2dccf;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.14);padding:12px 14px;';
  var BOT = 'bottom:calc(env(safe-area-inset-bottom,0px) + 78px);';

  // ---------- service worker ----------
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register(base + 'sw.js').catch(function () {}); } catch (e) {} }

  // ---------- شريط "ثبّت التطبيق" على الآيفون ----------
  function installBanner(force) {
    if (!isIOS || standalone) return;
    var dis = +ls('pwa_dis') || 0;
    if (!force && Date.now() - dis < 3 * 864e5) return;
    var old = document.getElementById('pwa-install'); if (old) old.remove();
    var inApp = /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Line\/|Snapchat|Telegram/i.test(ua);
    var msg = inApp
      ? 'لتثبيت التطبيق افتح هذا الرابط من متصفح <b>Safari</b>، ثم اضغط زر المشاركة ⬆︎ واختر <b>إضافة إلى الشاشة الرئيسية</b>.'
      : 'ثبّت التطبيق على جوالك: اضغط زر المشاركة <b>⬆︎</b> في الأسفل ثم اختر <b>إضافة إلى الشاشة الرئيسية</b>.';
    var b = el('<div id="pwa-install" style="' + STY + BOT + '"><div style="display:flex;gap:10px;align-items:center"><img src="' + base + 'icon-' + role + '-192.png" width="44" height="44" style="border-radius:10px;flex:none" alt=""><div style="flex:1">' + msg + '</div></div><div style="margin-top:8px;display:flex;gap:8px;justify-content:flex-end">' + (inApp ? '<button id="pwa-cp" style="border:0;background:#14403a;color:#fff;border-radius:10px;padding:7px 14px;font:inherit">نسخ الرابط</button>' : '') + '<button id="pwa-x" style="border:1px solid #e2dccf;background:#fff;border-radius:10px;padding:7px 14px;font:inherit">لاحقاً</button></div></div>');
    document.body.appendChild(b);
    b.querySelector('#pwa-x').onclick = function () { ls('pwa_dis', String(Date.now())); b.remove(); };
    var cp = b.querySelector('#pwa-cp');
    if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(location.href); cp.textContent = 'تم النسخ ✅'; } catch (e) {} };
  }

  // ---------- إشعارات الويب (FCM) ----------
  function okCfg(c) { return c && c.apiKey && c.appId && c.vapidKey && c.messagingSenderId ? c : null; }
  function cfg() {
    return fetch(DB + '/settings/webpush.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (c) {
      c = okCfg(c); if (c) return c;
      return fetch(base + 'webpush-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(okCfg).catch(function () { return null; });
    });
  }
  function loadJs(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  function getToken(c, ask) {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return Promise.resolve(null);
    if (Notification.permission === 'denied') return Promise.resolve(null);
    var p = Notification.permission === 'granted' ? Promise.resolve('granted') : (ask ? Notification.requestPermission() : Promise.resolve('default'));
    return p.then(function (perm) {
      if (perm !== 'granted') return null;
      var ready = (window.firebase && firebase.messaging) ? Promise.resolve() : loadJs(SDK + 'firebase-app-compat.js').then(function () { return loadJs(SDK + 'firebase-messaging-compat.js'); });
      return ready.then(function () {
        if (!firebase.apps.length) firebase.initializeApp({ apiKey: c.apiKey, projectId: c.projectId, messagingSenderId: c.messagingSenderId, appId: c.appId });
        return navigator.serviceWorker.register(base + 'sw.js').then(function () { return navigator.serviceWorker.ready; });
      }).then(function (reg) { return firebase.messaging().getToken({ vapidKey: c.vapidKey, serviceWorkerRegistration: reg }); });
    });
  }
  function put(ph, tok) { return fetch(DB + '/tokens/' + role + '/' + ph + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tok) }); }
  function del(ph) { return fetch(DB + '/tokens/' + role + '/' + ph + '.json', { method: 'DELETE' }); }
  function register(c, ask) {
    var ph = phone(); if (!ph) return Promise.resolve(false);
    return getToken(c, ask).then(function (t) { if (!t) return false; return put(ph, t).then(function () { ls('pwa_tok', ph + ':' + t); return true; }); }).catch(function () { return false; });
  }
  function pushButton(c) {
    if (document.getElementById('pwa-push')) return;
    var b = el('<button id="pwa-push" style="' + STY + BOT + 'left:50%;right:auto;transform:translateX(-50%);width:auto;background:#14403a;color:#fff;border:0;border-radius:99px;padding:10px 20px;font:700 14px Tajawal,system-ui,sans-serif">🔔 تفعيل الإشعارات</button>');
    document.body.appendChild(b);
    b.onclick = function () { register(c, true).then(function (ok) { if (ok) { b.textContent = 'تم تفعيل الإشعارات ✅'; setTimeout(function () { b.remove(); }, 2000); } else if ('Notification' in window && Notification.permission === 'denied') { b.textContent = 'الإشعارات محظورة من إعدادات الجوال'; } }); };
  }
  function watch(c) {
    var last = phone();
    function sync() {
      var cur = phone();
      if (cur !== last) { if (last && !cur) { del(last).catch(function () {}); ls('pwa_tok', null); } last = cur; }
      if (!cur) { var x = document.getElementById('pwa-push'); if (x) x.remove(); return; }
      if (!hasPush) return;
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { if (!(ls('pwa_tok') || '').startsWith(cur + ':')) register(c, false).then(function () { PWA.fill && PWA.fill(); }); }
      else if (typeof Notification !== 'undefined' && Notification.permission === 'default') pushButton(c);
    }
    sync(); tid = setInterval(sync, 4000);
  }


  // ---------- بطاقة الإشعارات بتبويب "حسابي" (تشرح الحالة دائماً) ----------
  var CFG; // undefined = جاري التحقق، null = غير مفعّلة من الإدارة
  function ctx() { return 'iOS ' + (iosV[0] ? iosV[0] + '.' + iosV[1] : '؟') + ' · تطبيق مثبّت: ' + (standalone ? 'نعم' : 'لا') + ' · دعم الدفع: ' + (hasPush ? 'نعم' : 'لا') + ' · الإذن: ' + (('Notification' in window) ? Notification.permission : 'غير متاح') + ' · الإعداد: ' + (CFG ? 'موجود' : CFG === null ? 'ناقص' : '…'); }
  function nstate() {
    if (!isIOS || !phone()) return null;
    if (!standalone) return { m: 'لتفعيل الإشعارات ثبّت التطبيق أولاً: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية» (وخلّ خيار Open as Web App مفعّلاً)، ثم افتحه من الأيقونة.', b: 'كيف أثبّت؟', f: function () { PWA.showInstall(); } };
    if (!hasPush) return { m: iosOld ? 'جوالك ما يدعم إشعارات التطبيقات المثبّتة. يلزم iOS 16.4 أو أحدث.' : 'الإشعارات غير متاحة بهذه النسخة. احذف أيقونة التطبيق من الشاشة وأعد إضافتها من Safari، وخلّ خيار Open as Web App مفعّلاً.' };
    if (CFG === undefined) return { m: 'جاري التحقق…' };
    if (!CFG) return { m: 'الإدارة لم تفعّل إشعارات الآيفون بعد.' };
    var pm = Notification.permission;
    if (pm === 'denied') return { m: 'الإشعارات محظورة لهذا التطبيق. افتح إعدادات الآيفون ثم الإشعارات ثم اسم التطبيق وفعّلها.' };
    if (pm === 'granted') return (ls('pwa_tok') || '').indexOf(phone() + ':') === 0 ? { ok: 1, m: '✅ الإشعارات مفعّلة على هذا الجهاز.' } : { m: 'الإذن ممنوح، جاري ربط هذا الجهاز بالإشعارات…', b: 'إعادة الربط', f: function () { register(CFG, true).then(fill); } };
    return { m: 'فعّل الإشعارات حتى توصلك تنبيهات الحجوزات حتى لو التطبيق مغلق.', b: '🔔 تفعيل الإشعارات', f: function () { register(CFG, true).then(function () { fill(); }); } };
  }
  function fill() {
    var h = document.getElementById('pwa-notif'); if (!h) return;
    var st = nstate();
    if (!st) { h.innerHTML = ''; h.removeAttribute('data-sig'); return; }
    var sig = st.m + '|' + (st.b || '') + '|' + ctx();
    if (h.getAttribute('data-sig') === sig) return;
    h.setAttribute('data-sig', sig);
    h.innerHTML = '<div class="card"><b>🔔 الإشعارات</b><div class="mu" style="margin:6px 0 ' + (st.b ? '10' : '4') + 'px">' + st.m + '</div>' + (st.b ? '<button class="btn" id="pwa-nb">' + st.b + '</button>' : '') + '<div class="mu" style="font-size:11px;direction:rtl;margin-top:8px;opacity:.7">' + ctx() + '</div></div>';
    var b = h.querySelector('#pwa-nb'); if (b && st.f) b.onclick = st.f;
  }
  var ft = null;
  function sched() { clearTimeout(ft); ft = setTimeout(fill, 60); }
  window.PWA.fill = fill;

  // ---------- التحديث التلقائي: عند الرجوع للتطبيق نفحص هل تغيّرت الصفحة على GitHub ----------
  var curHash = null, hiddenAt = 0;
  function hashStr(t) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
        return Array.prototype.slice.call(new Uint8Array(b), 0, 8).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    }
    return Promise.resolve(String(t.length));
  }
  function pageHash() {
    return fetch(location.href.replace(/[?#].*$/, ''), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) { return t ? hashStr(t) : null; }).catch(function () { return null; });
  }
  function doReload() { if (window.PWA && window.PWA._reload) return window.PWA._reload(); location.reload(); }
  function updateBanner() {
    if (document.getElementById('pwa-upd')) return;
    var b = el('<div id="pwa-upd" style="' + STY + BOT + 'display:flex;align-items:center;gap:10px"><div style="flex:1">🔄 يوجد تحديث جديد للتطبيق</div><button style="border:0;background:#14403a;color:#fff;border-radius:10px;padding:7px 14px;font:inherit">تحديث الآن</button></div>');
    b.querySelector('button').onclick = doReload;
    document.body.appendChild(b);
  }
  function checkUpdate(auto) {
    if (!curHash) return;
    pageHash().then(function (h) {
      if (!h || h === curHash) return;
      var a = document.activeElement, typing = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
      if (auto && !typing) doReload(); else updateBanner();
    });
  }
  function watchUpdates() {
    pageHash().then(function (h) { curHash = h; });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      // رجع للتطبيق بعد غياب: نحدّث تلقائياً (للتطبيق المثبّت) أو نعرض شريط تحديث (بالمتصفح)
      if (hiddenAt && Date.now() - hiddenAt > 20000) checkUpdate(standalone);
    });
    setInterval(function () { if (document.visibilityState === 'visible') checkUpdate(false); }, 20 * 60 * 1000);
  }

  // ---------- السحب للرجوع داخل التطبيق المثبّت (الآيفون ما فيه زر رجوع) ----------
  function backGesture() {
    try { history.pushState({ pwa: 1 }, '', location.href); } catch (e) { return; }
    window.addEventListener('popstate', function () {
      try { if (window.goBack) window.goBack(); } catch (e) {}
      try { history.pushState({ pwa: 1 }, '', location.href); } catch (e) {}
    });
  }

  window.PWA.showInstall = function () { ls('pwa_dis', null); installBanner(true); };

  function start() {
    installBanner();
    watchUpdates();
    if (standalone) backGesture();
    if (isIOS || standalone) {
      cfg().then(function (c) { CFG = c || null; if (c && hasPush) watch(c); fill(); });
      try { new MutationObserver(sched).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
      setInterval(fill, 3000); fill();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 1200); });
  else setTimeout(start, 1200);
})();
