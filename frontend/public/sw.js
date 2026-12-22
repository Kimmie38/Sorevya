/* Sorevya service worker
 *
 * - Makes the site installable and opens instantly from the home screen.
 * - Caches only the public app shell and static assets.
 * - NEVER caches API responses, private media or anything sent with credentials:
 *   private photos must disappear the moment access is revoked (PRD §6.6).
 *
 * Bump VERSION on every deploy that changes cached files.
 */
const VERSION = "v2";
const STATIC_CACHE = `sorevya-static-${VERSION}`;
const PAGE_CACHE = `sorevya-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/brand/sorevya-mark.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/favicon.ico",
];

/** Public pages that are safe to keep for offline viewing. */
const CACHEABLE_PAGES = ["/", "/membership", "/safety", "/spark", "/faq"];

/** Paths that must always go to the network and never be stored. */
const NEVER_CACHE = [/^\/api\//, /^\/media\//, /^\/private\//, /^\/app\//, /^\/admin\//, /\/_next\/data\//];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("sorevya-") && !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  // Called on logout: wipe every cache so nothing from the session remains.
  if (event.data === "CLEAR_CACHES") caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Local development: never serve from cache (dev chunk names are not hashed).
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return;
  if (NEVER_CACHE.some((re) => re.test(url.pathname))) return;
  if (req.headers.get("authorization") || req.headers.get("range")) return;

  // Pages: network first, fall back to a cached public page, then the offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && CACHEABLE_PAGES.includes(url.pathname)) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match(OFFLINE_URL))),
    );
    return;
  }

  // Hashed build assets, icons, fonts and brand images: cache first.
  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/") ||
    /\.(?:woff2?|ttf|otf)$/.test(url.pathname);

  if (isStatic) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && res.type === "basic") {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

/* Push notifications (wired up with the messaging backend). */
self.addEventListener("push", (event) => {
  let data = { title: "Sorevya", body: "You have a new notification", url: "/app" };
  try {
    data = { ...data, ...event.data.json() };
  } catch (_) {
    /* plain payload */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url },
      tag: data.tag,
      renotify: !!data.tag,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => w.url.includes(target));
      return open ? open.focus() : self.clients.openWindow(target);
    }),
  );
});
