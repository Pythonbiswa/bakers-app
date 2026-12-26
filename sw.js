'use strict';
// Offline cache for the app's own files only. Never caches or touches other sites.
const V = 'ccb-v14';
const SHARE = 'cc-share';   // things shared from WhatsApp, kept on this phone until the order is saved
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'splash.jpg', 'dashboard.html', 'dashboard.js', 'dashboard.css'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== SHARE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname === new URL('./share', location).pathname) { e.respondWith(takeShare(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
// The phone's Share menu posts here. Nothing goes to the internet: it is stored on the phone and the app opens on the import page.
async function takeShare(req) {
  try {
    const f = await req.formData(), c = await caches.open(SHARE), now = Date.now();
    for (const k of await c.keys()) if (now - Number(new URL(k.url).searchParams.get('t')) > 30 * 60000) await c.delete(k);
    const put = (i, name, body) => c.put('./shared-item?t=' + now + '&i=' + i + '&n=' + encodeURIComponent(name), new Response(body));
    const text = ['title', 'text', 'url'].map(k => f.get(k)).filter(x => typeof x === 'string' && x).join('\n');
    if (text) await put(0, '', text.slice(0, 200000));
    const files = f.getAll('files').filter(x => typeof x !== 'string').slice(0, 60);
    for (let i = 0; i < files.length; i++) await put(i + 1, files[i].name || 'photo.jpg', files[i]);
  } catch (err) { return Response.redirect('./#/import/failed', 303); }
  return Response.redirect('./#/import', 303);
}
