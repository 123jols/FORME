/* FORME service worker. Caches the app shell and the public assets a visitor has used.
   Never caches: /api, shared or public profile pages, signed media, anything cross-origin, anything but GET.
   Share to FORME (POST /share from the app list of the phone) is kept here until the page has read it: src/lib/share.ts. */
const VERSION = "v4";
const SHELL = `forme-shell-${VERSION}`;
const ASSETS = "forme-assets-v1";
const PAGES = ["/", "/wardrobe", "/studio", "/lookbook", "/profile", "/body", "/compare", "/discover", "/breakdown", "/photoshoot", "/calendar", "/pack", "/budget", "/wishlist", "/style-dna", "/settings", "/import", "/offline"];
const PRIVATE = /^\/(api|s|u|auth)(\/|$)/;
const ASSET_LIMIT = 220;
// Shared with src/lib/share.ts.
const SHARE = "forme-share";
const SHARE_TYPES = ["image/jpeg", "image/png", "image/webp"], SHARE_FILES = 10, SHARE_BYTES = 25_000_000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => Promise.allSettled(PAGES.map((p) => c.add(new Request(p, { credentials: "omit" }))))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("forme-") && k !== SHELL && k !== ASSETS && k !== SHARE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const cacheable = (r) => r.ok && r.status === 200 && r.type === "basic" && !/no-store|private/.test(r.headers.get("cache-control") || "");

async function put(name, request, response) {
  const cache = await caches.open(name);
  await cache.put(request, response);
  if (name !== ASSETS) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - ASSET_LIMIT)).map((k) => cache.delete(k)));
}

/** Hashed build files never change. */
async function cacheFirst(event) {
  const hit = await caches.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (cacheable(res)) event.waitUntil(put(ASSETS, event.request, res.clone()));
  return res;
}

/** Garments, body and fabrics: instant from cache, refreshed behind. */
async function staleWhileRevalidate(event) {
  const hit = await caches.match(event.request);
  const refresh = fetch(event.request).then(async (res) => {
    if (cacheable(res)) await put(ASSETS, event.request, res.clone());
    return res;
  });
  if (!hit) return refresh;
  event.waitUntil(refresh.catch(() => undefined));
  return hit;
}

async function page(request, url) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(SHELL);
    return (await cache.match(url.pathname)) || (await cache.match("/offline")) || Response.error();
  }
}

/** Any site can post a form here, so this only lays things ready. The page shows them and the person decides. */
async function shared(request) {
  let to = "/shop";
  try {
    const form = await request.formData();
    const text = ["url", "text", "title"].map((k) => form.get(k)).filter((v) => typeof v === "string" && v.trim()).join("\n").slice(0, 4000);
    const files = form.getAll("files").filter((f) => typeof f !== "string" && SHARE_TYPES.includes(f.type) && f.size > 0 && f.size <= SHARE_BYTES).slice(0, SHARE_FILES);
    if (/(^|[\s/.])(pinterest\.[a-z.]{2,6}\/|pin\.it\/)/i.test(text)) to = "/import";
    if (!text && !files.length) return Response.redirect(`${to}?shared=missed`, 303);
    await caches.delete(SHARE);
    const cache = await caches.open(SHARE);
    await Promise.all(files.map((f, i) => cache.put(`/share/${i}`, new Response(f, { headers: { "content-type": f.type } }))));
    await cache.put("/share/list", Response.json({ at: Date.now(), text, files: files.length }));
    return Response.redirect(`${to}?shared=1`, 303);
  } catch {
    return Response.redirect(`${to}?shared=missed`, 303);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === "POST" && request.mode === "navigate" && url.origin === self.location.origin && url.pathname === "/share") return event.respondWith(shared(request));
  if (request.method !== "GET" || url.origin !== self.location.origin || PRIVATE.test(url.pathname) || request.headers.has("range")) return;
  if (request.mode === "navigate") event.respondWith(page(request, url));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(event));
  else if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) event.respondWith(staleWhileRevalidate(event));
});
