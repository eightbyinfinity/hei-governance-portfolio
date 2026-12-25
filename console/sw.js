// Service worker: makes the console installable on phones and tablets, and lets it open without a network.
// It keeps only the console's own screens (HTML, scripts, styles, icons). It never stores answers from the
// server (/api/), so no institutional or personal data is left on a device. Screens are fetched fresh when the
// server can be reached, so an update shows at once; the stored copy is used only when it cannot.
const CACHE = "console-shell-v15-2";

self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("/") : Response.error()))));
});
