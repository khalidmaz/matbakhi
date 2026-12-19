const CACHE = 'matbakhi-v26'; // لازم يطابق CACHE_NO في index.html
const FONT_CACHE = 'matbakhi-fonts-v1';
const SHELL = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'no-cache'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== FONT_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // الخطوط من Google: تُحفظ أول مرة وتشتغل بدون نت بعدها
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // أي طلب لخدمة خارجية (Firebase، Gemini، الوسيط) يروح للشبكة مباشرة
  if (url.origin !== self.location.origin) return;

  // فحص الإصدار الجديد (?u=...) يروح للشبكة دايماً
  if (url.searchParams.has('u')) return;

  // فتح الصفحة (حتى مع ?s= أو ?add=) يرجع ملف التطبيق
  if (req.mode === 'navigate') {
    e.respondWith(
      // no-cache: يتجاوز نسخة المتصفح (GitHub يخليها 10 دقايق) عشان التحديث يوصل على طول
      fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); } return res; })
        .catch(() => caches.match('index.html'))
    );
    return;
  }

  e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req)));
});

// التنبيهات (من 1.5.0): الوسيط يرسل {title, body, tag, url}، والتنبيه لازم ينعرض دائماً (شرط الآيفون)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  const title = typeof d.title === 'string' && d.title ? d.title.slice(0, 60) : 'مطبخي';
  const body = typeof d.body === 'string' ? d.body.slice(0, 200) : '';
  const url = typeof d.url === 'string' && d.url.startsWith('./') ? d.url : './';
  const opt = { body, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'ar', dir: 'rtl', data: { url } };
  if (typeof d.tag === 'string' && d.tag) { opt.tag = d.tag.slice(0, 80); opt.renotify = true; }
  e.waitUntil(self.registration.showNotification(title, opt));
});

// الضغط على التنبيه: يرجع للتطبيق المفتوح (وضع الطبخ يبقى مثل ما هو)، أو يفتحه على الصفحة المناسبة
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
