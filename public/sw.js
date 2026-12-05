/* Machiavelli Bourse service worker.
 * - Static assets (/_next/static, /brand, fonts): cache first (they are content-hashed).
 * - Company logos with ?v=: cache first.
 * - Pages: network first; the last good copy, then an offline page, when the network fails.
 * - API calls: never cached (prices, accounts and payments must be live).
 */
const VERSION = "v1";
const STATIC = `mb-static-${VERSION}`;
const PAGES = `mb-pages-${VERSION}`;
const LOGOS = `mb-logos-${VERSION}`;
const OFFLINE = { ar: "/offline", en: "/en/offline" };
const MAX_PAGES = 40;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll([OFFLINE.ar, OFFLINE.en])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mb-") && !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function cacheFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}

async function page(req) {
  const c = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") { c.put(req, res.clone()); trim(PAGES, MAX_PAGES); }
    return res;
  } catch {
    const url = new URL(req.url);
    return (await c.match(req)) || (await c.match(url.pathname.startsWith("/en") ? OFFLINE.en : OFFLINE.ar)) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    if (url.hostname === "fonts.gstatic.com") e.respondWith(cacheFirst(req, STATIC));
    return;
  }
  if (url.pathname.startsWith("/api/logos/") && url.searchParams.has("v")) return e.respondWith(cacheFirst(req, LOGOS));
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/") || url.pathname === "/icon.svg") {
    return e.respondWith(cacheFirst(req, STATIC));
  }
  if (req.mode === "navigate") e.respondWith(page(req));
});
