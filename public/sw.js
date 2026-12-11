const SHELL_CACHE = "rangkai-shell-v4";
const STATIC_CACHE = "rangkai-static-v4";
const ACTIVE_CACHES = new Set([SHELL_CACHE, STATIC_CACHE]);
const MAX_STATIC_ENTRIES = 80;

const SHELL_ASSETS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];
const SHELL_ASSET_SET = new Set(SHELL_ASSETS);

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const excess = keys.length - maxEntries;
      await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
    }
  } catch {
    // Ignore storage quota cleanup errors
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !ACTIVE_CACHES.has(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // 1. Immutable hashed Next.js assets (JS chunks, CSS, self-hosted Google Fonts .woff2): Cache-First
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone()).catch(() => undefined);
          void trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES);
        }
        return response;
      })
    );
    return;
  }

  // 2. App shell & page navigation: Network-First with offline cache fallback
  const isNavigation = request.mode === "navigate";
  const isShellAsset = SHELL_ASSET_SET.has(url.pathname);
  if (isNavigation || isShellAsset) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(isNavigation ? "/" : request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const match = await cache.match(isNavigation ? "/" : request);
          return match || Response.error();
        })
    );
  }
});
