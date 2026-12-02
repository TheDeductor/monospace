/*
 * Monospace service worker.
 *
 * Goal: make the installed app open with no network connection.
 * It caches the *application shell* only (HTML documents + JS/CSS/fonts/icons).
 * User data is never cached here — notes, tasks and file blobs live in
 * IndexedDB, which is the source of truth and works offline by itself.
 *
 * Bump CACHE_VERSION whenever the caching strategy changes; old caches are
 * deleted on activate.
 */

const CACHE_VERSION = "v1";
const CACHE = `monospace-${CACHE_VERSION}`;

// Documents worth having ready for the first offline launch.
const PRECACHE_ROUTES = ["/", "/dashboard", "/planner", "/settings", "/offline.html"];

// Files referenced by the app shell that should be cache-first.
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/pdf.worker"];
const STATIC_EXACT = ["/manifest.json", "/favicon.ico", "/offline.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);

      // Cache each route independently: one failure must not abort the install.
      await Promise.all(
        PRECACHE_ROUTES.map(async (route) => {
          try {
            const response = await fetch(route, { cache: "reload" });
            if (!response || !response.ok) return;
            await cache.put(route, response.clone());
            const html = await response.text();
            if (html.includes("<html")) await warmStaticAssets(cache, html);
          } catch {
            /* offline or route unavailable during install — ignore */
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith("monospace-") && name !== CACHE).map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/**
 * Pull the hashed /_next/static URLs out of a prerendered document so the
 * first offline launch does not need to fetch them on demand.
 */
async function warmStaticAssets(cache, html) {
  const urls = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let match;
  while ((match = re.exec(html)) !== null) urls.add(match[1]);
  await Promise.all(
    Array.from(urls)
      .slice(0, 60)
      .map((url) => cache.add(url).catch(() => {}))
  );
}

function isStatic(url) {
  return STATIC_EXACT.includes(url.pathname) || STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

function isPrivate(url) {
  // Never cache API routes or anything outside this origin.
  return url.origin !== self.location.origin || url.pathname.startsWith("/api/");
}

async function cacheFirst(request, cacheKey) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(cacheKey);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) cache.put(cacheKey, response.clone()).catch(() => {});
  return response;
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(cacheKey, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (isPrivate(url)) return;

  // Page loads: fresh HTML when online, the last good copy when not.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const response = await fetch(request);
          if (response && response.ok) cache.put(url.pathname, response.clone()).catch(() => {});
          return response;
        } catch {
          const cached = (await cache.match(url.pathname)) || (await cache.match("/dashboard")) || (await cache.match("/"));
          return (
            cached ||
            new Response("You are offline and this page has not been cached yet.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }
      })()
    );
    return;
  }

  // Client-side navigations (Next.js RSC payloads) — fresh, cached as a fallback.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    event.respondWith(networkFirst(request, request));
    return;
  }

  if (isStatic(url)) {
    event.respondWith(cacheFirst(request, request));
    return;
  }

  // Everything else same-origin (fonts, images in /public): serve cached, refresh in background.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
          return response;
        })
        .catch(() => null);
      return cached || (await network) || new Response("", { status: 504 });
    })()
  );
});
