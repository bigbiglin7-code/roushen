// 离线可用：整套文件按版本缓存，新版装好后由页面提示更新，不会新旧混用。
const V = '73c9c64749';
const FILES = ["./","./index.html","./manifest.webmanifest","./css/app.css","./js/ai.js","./js/app.js","./js/card.js","./js/charts.js","./js/cloud.js","./js/demo.js","./js/engine.js","./js/foods.js","./js/importers.js","./js/import-table.js","./js/import-notes.js","./js/import-chat.js","./js/nutrition.js","./js/pages.js","./js/roast.js","./js/share.js","./js/store.js","./js/template.js","./js/ui.js","./js/zip.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png"];
const NAME = 'roushen-' + V;
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('roushen-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // AI 接口等外部请求一概不碰
  e.respondWith(caches.open(NAME).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
