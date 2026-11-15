/*
 * InhaAssist service worker: lets the app install on a phone and keep working
 * with weak or no campus Wi-Fi. Only runs when the app is served over http(s).
 *
 * - App files and Leaflet: cached on install, served from cache, refreshed in the
 *   background (stale-while-revalidate), so a new version shows on the next visit.
 * - Map tiles: cached as you view them (max 400), so places you have looked at
 *   still show offline.
 */
var VERSION = "inhaassist-v6";
var APP_FILES = [
  "./", "index.html", "styles.css", "src/app.js", "src/search.js", "src/route.js", "src/courses.js", "data/buildings.js", "data/paths.js", "data/courses.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"
];
// Best effort: if the CDN is unreachable at install time the app still installs
// and falls back to its offline campus sketch.
var CDN_FILES = [
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"
];
var TILE_CACHE = "inhaassist-tiles", MAX_TILES = 400;

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(APP_FILES).then(function () {
      return Promise.all(CDN_FILES.map(function (u) { return c.add(u).catch(function () {}); }));
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION && k !== TILE_CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isTile(url) {
  return /arcgisonline\.com\/.*\/tile\//.test(url) || /tile\.openstreetmap\.org/.test(url);
}

function trimTiles() {
  return caches.open(TILE_CACHE).then(function (c) {
    return c.keys().then(function (keys) {
      if (keys.length <= MAX_TILES) return;
      return Promise.all(keys.slice(0, keys.length - MAX_TILES).map(function (k) { return c.delete(k); }));
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = req.url;

  if (isTile(url)) {
    e.respondWith(caches.open(TILE_CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) { c.put(req, res.clone()); trimTiles(); }
          return res;
        });
      });
    }));
    return;
  }

  var sameOrigin = url.indexOf(self.location.origin) === 0;
  if (!sameOrigin && url.indexOf("cdnjs.cloudflare.com/ajax/libs/leaflet/") < 0) return;

  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var refresh = fetch(req).then(function (res) {
        if (res && res.ok) c.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || refresh;
    });
  }));
});
