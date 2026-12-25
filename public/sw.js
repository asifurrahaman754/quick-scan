/* Question Scanner service worker.
 * Placeholders are filled in by scripts/build-sw.mjs after `next build`.
 * - App shell: precached on install, served cache-first.
 * - OCR files (/ocr/<version>/): written to the cache by the page, which can show
 *   download progress; this worker only reads them.
 */
const SHELL_CACHE = "qs-shell-" + "__SHELL_VERSION__";
const PRECACHE_URLS = ["__PRECACHE_URLS__"];

const scoped = (url) => new URL(url, self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((u) => new Request(scoped(u), { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("qs-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const shell = await caches.open(SHELL_CACHE);
        const cached = await shell.match(url.origin + url.pathname);
        if (cached) return cached;
        try {
          return await fetch(request);
        } catch {
          return (await shell.match(scoped("./"))) ?? Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      if (!hit) return fetch(request);
      // A worker takes its location from the response URL, and the cached URL lacks the query
      // that Next's worker bootstrap reads. A rebuilt response has no URL, so the browser
      // uses the requested one.
      return request.destination === "worker" ? new Response(hit.body, { headers: hit.headers }) : hit;
    }),
  );
});
