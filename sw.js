/* Lightweight zero-build service worker for Family Home PWA shell. */
const CACHE_NAME = "family-home-v2-shell-27";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon.svg",
  "./js/sling.js",
  "./js/ics.js",
  "./js/imports.js",
  "./js/budget.js",
  "./js/sync.js",
  "./css/tokens.css",
  "./css/layout.css",
  "./css/components.css",
  "./css/views.css",
  "./css/picks.css",
  "./css/clock.css",
  "./css/theme.css",
  "./css/mobile.css"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {});
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function (res) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); }).catch(function () {});
      return res;
    }).catch(function () {
      return caches.match(req);
    })
  );
});
