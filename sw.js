/*
 * InhaAssist service worker: lets the app install on a phone and keep working
 * with weak or no campus Wi-Fi. Only runs when the app is served over http(s).
 *
 * - App files: network first, so a new version shows on the very next load; the
 *   cached copy is used only when the network is down (offline on campus).
 * - Leaflet from the CDN: cached on install and served from cache.
 * - Map tiles: cached as you view them (max 400), so places you have looked at
 *   still show offline.
 * - Class reminders: tapping a reminder notification opens the app on the Schedule tab.
 */
var VERSION = "inhaassist-v22";
var APP_FILES = [
  "./", "index.html", "styles.css", "src/app.js", "src/search.js", "src/route.js", "src/courses.js", "src/reminders.js", "src/nav.js", "src/timetable.js", "src/planner.js", "src/indoor.js", "src/voice.js", "src/weather.js", "src/campuslife.js", "src/board.js", "data/board-config.js", "src/cloud.js", "src/cloud-client.js", "data/cloud-config.js", "data/buildings.js", "data/indoor.js", "data/paths.js", "data/courses.js", "data/professors.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png",
  "icons/apple-touch-icon.png", "assets/logo.svg",
  "assets/fonts/barlow-latin-400-normal.woff2", "assets/fonts/barlow-latin-500-normal.woff2",
  "assets/fonts/barlow-latin-600-normal.woff2", "assets/fonts/barlow-latin-700-normal.woff2",
  "assets/fonts/barlow-condensed-latin-600-normal.woff2", "assets/fonts/barlow-condensed-latin-700-normal.woff2"
];
// Best effort: if the CDN is unreachable at install time the app still installs
// and falls back to its offline campus sketch.
var CDN_FILES = [
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"
];
// Floor maps for "Directions inside" (photos of the escape-plan signs): fetched in the
// background at install so they also work offline inside the buildings.
var FLOOR_MAPS = ["B6-B9-2F", "B6-B9-3F", "B6-B9-4F", "B6-B9-5F", "B6-B9-6F", "B6-7F", "B7-2F", "B7-3F", "B7-4F",
  "B7-5F", "B7-6F", "CCE-2F", "CCE-3F",
  "B60-1F", "B60-2F", "B60-3F", "B60-4F", "B60-5F", "B60-6F", "B60-7F", "B60-8F", "B60-9F", "B60-10F", "B60-11F",
  "B60-12F", "B60-13F", "B60-14F", "B5-1F", "B5S-3F", "LIB-1F", "LIB-2F", "LIB-3F", "LIB-4F", "LIB-5F"].map(function (k) { return "assets/floors/" + k + ".jpg"; });
var TILE_CACHE = "inhaassist-tiles", MAX_TILES = 400;

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    // cache: "reload" skips the browser's HTTP cache, so the offline copy is the current file
    return c.addAll(APP_FILES.map(function (u) { return new Request(u, { cache: "reload" }); })).then(function () {
      return Promise.all(CDN_FILES.concat(FLOOR_MAPS).map(function (u) { return c.add(u).catch(function () {}); }));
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

  // Leaflet never changes at a fixed version: cache first.
  if (!sameOrigin) {
    e.respondWith(caches.open(VERSION).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && res.ok) c.put(req, res.clone());
          return res;
        });
      });
    }));
    return;
  }

  // App files: network first, cache only as the offline fallback.
  e.respondWith(caches.open(VERSION).then(function (c) {
    var fresh = req.mode === "navigate" ? fetch(req) : fetch(new Request(req.url, { cache: "no-cache", credentials: "same-origin" }));
    return fresh.then(function (res) {
      if (res && res.ok) c.put(req, res.clone());
      return res;
    }).catch(function () {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return c.match("index.html").then(function (page) { return page || Response.error(); });
        return Response.error();
      });
    });
  }));
});

// Tapping a class reminder brings InhaAssist to the front on the Schedule tab.
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0 && "focus" in list[i]) {
        if (list[i].navigate) list[i].navigate(self.registration.scope + "#schedule").catch(function () {});
        return list[i].focus();
      }
    }
    return self.clients.openWindow(self.registration.scope + "#schedule");
  }));
});
