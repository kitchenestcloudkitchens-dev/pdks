// ============================================================
// PDKS — Service Worker
// Strateji: app shell için cache-first, API çağrıları network-only
// ============================================================

var CACHE_NAME    = 'pdks-v1';
var SHELL_ASSETS  = [
  '/',
  '/index.html',
  '/app.js',
  '/style.css',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

// ── Install: app shell'i önbelleğe al ────────────────────────

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(SHELL_ASSETS);
    })
  );
  self.skipWaiting();
});

// ── Activate: eski önbellekleri temizle ─────────────────────

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(key) { return key !== CACHE_NAME; })
            .map(function(key) { return caches.delete(key); })
      );
    })
  );
  self.clients.claim();
});

// ── Fetch: app shell için cache-first, diğerleri network ────

self.addEventListener('fetch', function(event) {
  var url = new URL(event.request.url);

  // Google Apps Script ve harici URL'ler: doğrudan ağa git
  if (url.origin !== self.location.origin) {
    return; // tarayıcının varsayılan davranışına bırak
  }

  // App shell varlıkları: cache-first
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(response) {
        // Başarılı yanıtları önbelleğe ekle
        if (response && response.status === 200 && response.type === 'basic') {
          var toCache = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, toCache);
          });
        }
        return response;
      });
    })
  );
});
