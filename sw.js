/* MyCampusCircle · Service Worker（OWNER: A5）
   只缓存壳与静态资源，绝不缓存 /api。
   页面 JS/CSS 为零构建原生 ESM，安装时预缓存全部 A5 页面，
   A6 页面在首次访问时由运行时缓存兜底。 */

const CACHE = 'mcc-shell-v3';
/* 相对路径：同时兼容站点根部署与 GitHub Pages 项目子路径（相对 SW 脚本 URL 解析） */
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/pages/home.css',
  './css/pages/explore.css',
  './css/pages/item.css',
  './css/pages/publish.css',
  './css/pages/me.css',
  './css/pages/verify.css',
  './css/pages/notifications.css',
  './js/app.js',
  './js/core/api.js',
  './js/core/router.js',
  './js/core/store.js',
  './js/core/ui.js',
  './js/core/icons.js',
  './js/pages/home.js',
  './js/pages/explore.js',
  './js/pages/item.js',
  './js/pages/publish.js',
  './js/pages/me.js',
  './js/pages/verify.js',
  './js/pages/notifications.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 单个资源缺失不应阻断整个 SW 安装（例如回收包尚未合并的页面）
      .then((cache) =>
        Promise.all(
          ASSETS.map((url) =>
            cache.add(url).catch((err) => {
              console.warn('[mcc-sw] precache skipped:', url, err && err.message);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }

  // 静态资源 network-first：开发/迭代期始终拿到最新代码，离线时回退缓存
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
