/* InhaAssist UI. Depends on window.INHA_BUILDINGS and window.InhaSearch. */
(function () {
  // Build number of index.html / styles.css / scripts. If a browser cache hands us an older
  // styles.css than this script, load the matching one (otherwise new screens show unstyled).
  var BUILD = "24";
  (function cssGuard() {
    try {
      var have = getComputedStyle(document.documentElement).getPropertyValue("--build").trim();
      if (have === BUILD) return;
      var link = document.getElementById("app-css");
      if (link) link.href = "styles.css?v=" + BUILD + "&r=" + Date.now();
    } catch (e) { /* very old browser: nothing to do */ }
  })();
  var BUILDINGS = window.INHA_BUILDINGS;
  var S = window.InhaSearch;
  var LIFE = window.InhaLife; // campus life helpers (not "L": that is Leaflet)
  var CLD = window.InhaCloud;  // account rules (src/cloud.js)
  // Accounts on the team's Supabase project; "off" until data/cloud-config.js has its address.
  var cloudCfg = window.INHA_CLOUD || {};
  if (cloudCfg.demo && !cloudCfg.samples && window.INHA_BOARD) cloudCfg.samples = window.INHA_BOARD.samples; // demo board content
  var cloud = window.InhaCloudClient ? window.InhaCloudClient.create(cloudCfg) : { mode: "off" };
  var onSaved = null; // set by the account sync below
  var $ = function (id) { return document.getElementById(id); };

  var CAMPUS_CENTER = [37.4507, 126.6545];
  var current = null; // selected building
  var C = window.InhaCourses, CD = window.INHA_COURSES; // courses (optional: app works without them)
  if (CD && window.INHA_PROFESSORS && !CD.people) CD.people = window.INHA_PROFESSORS.people; // professor offices
  var fallbackRoute = null; // route drawn on the offline sketch
  var fallbackMe = null;    // walker's position on the offline sketch

  // Browser storage for per-phone conveniences (saved places, recent, my classes).
  // It can be unavailable (private mode, blocked site data), so every access is guarded
  // and the app works without it.
  function load(key, fallback) {
    try { var v = localStorage.getItem("inhaassist." + key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem("inhaassist." + key, JSON.stringify(value)); } catch (e) {}
    if (onSaved) onSaved(key);
  }
  function byId(id) { for (var i = 0; i < BUILDINGS.length; i++) if (BUILDINGS[i].id === id) return BUILDINGS[i]; return null; }
  function hasLocation(b) { return b && typeof b.lat === "number" && typeof b.lng === "number"; }
  var PLACED = BUILDINGS.filter(hasLocation); // buildings that can be drawn on the map
  // South-west and north-east corners around all placed buildings (start view).
  var CAMPUS_BOUNDS = PLACED.length ? [
    [Math.min.apply(null, PLACED.map(function (b) { return b.lat; })), Math.min.apply(null, PLACED.map(function (b) { return b.lng; }))],
    [Math.max.apply(null, PLACED.map(function (b) { return b.lat; })), Math.max.apply(null, PLACED.map(function (b) { return b.lng; }))]
  ] : null;
  // Short English label shown on the map, e.g. "2 · Building #2".
  function labelHtml(b) {
    var code = b.sign || b.mapNo;
    return (code ? '<b class="no">' + escapeHtml(String(code)) + "</b>" : "") +
      '<span class="nm">' + escapeHtml(b.shortEn || b.nameEn) + "</span>";
  }
  // A building's sign badge (decorative: the name is always written next to it).
  function signEl(b, extra) {
    var s = document.createElement("span");
    s.className = "sign" + (extra ? " " + extra : "");
    s.setAttribute("aria-hidden", "true");
    s.textContent = b.sign || b.mapNo || "";
    return s;
  }
  // Set once the search UI exists; called when a building is tapped on the map.
  var onMapSelect = function () {};

  // ---------- Map: Leaflet if available, otherwise a simple SVG fallback ----------
  var map = createMap();

  function createMap() {
    var el = $("map");
    if (window.L) {
      var m = L.map(el, { zoomControl: true }).setView(CAMPUS_CENTER, 16);

      // Base maps. Satellite is the default: it covers the campus in full detail, needs no
      // API key and shows no Korean text, so the app's English labels are the only names.
      // (Plain "no-label" maps tried earlier either needed a key or had no data for Korea.)
      var satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19, attribution: "Tiles &copy; Esri"
      });
      var street = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
      });
      satellite.addTo(m);
      L.control.layers({
        "Satellite (English labels)": satellite,
        "Street map (Korean labels)": street
      }, null, { position: "topright" }).addTo(m);
      if (CAMPUS_BOUNDS) m.fitBounds(CAMPUS_BOUNDS, { padding: [12, 12] });

      // If a map service blocks us (e.g. OpenStreetMap answers 403 to pages opened
      // from file://), switch to the next base map instead of showing error tiles.
      var fallbacks = [satellite, street];
      fallbacks.forEach(function (layer, i) {
        var ok = 0, bad = 0;
        layer.on("tileload", function () { ok++; });
        layer.on("tileerror", function () {
          bad++;
          var next = fallbacks[i + 1];
          if (ok === 0 && bad >= 3 && next && m.hasLayer(layer)) {
            m.removeLayer(layer);
            next.addTo(m);
          }
        });
      });

      // English label + dot for every building; tapping one opens its card.
      var labels = {};
      PLACED.forEach(function (b) {
        var dot = L.circleMarker([b.lat, b.lng], {
          radius: 5, color: "#ffffff", weight: 2, fillColor: "#0B2A5B", fillOpacity: 1
        }).addTo(m);
        dot.bindTooltip(labelHtml(b), {
          permanent: true, direction: "top", offset: [0, -4], className: "bldg-label", interactive: true
        });
        dot.on("click", function () { onMapSelect(b); });
        labels[b.id] = dot;
      });
      // Zoomed out: numbers only (full names would overlap); far out: no labels.
      function toggleLabels() {
        var z = m.getZoom();
        el.classList.toggle("labels-off", z < 15);
        el.classList.toggle("labels-compact", z < 17);
        refreshLabels();
      }
      // A label is centred using its width when it opens; after CSS hides or shows
      // the name part, ask Leaflet to centre it again.
      function refreshLabels() {
        Object.keys(labels).forEach(function (id) {
          var t = labels[id].getTooltip && labels[id].getTooltip();
          if (t && t.update) t.update();
        });
      }
      m.on("zoomend", toggleLabels); toggleLabels();

      var NORMAL = { radius: 5, fillColor: "#0B2A5B", color: "#ffffff", weight: 2 }, SELECTED = { radius: 9, fillColor: "#FFC629", color: "#0B2A5B", weight: 3 };
      var meMarker = null, accCircle = null;
      var routeLayers = [];
      return {
        kind: "leaflet",
        refresh: function () { m.invalidateSize(); },
        // The whole campus in view (used when the map moves to the big left area on a laptop).
        home: function () { m.invalidateSize(); if (CAMPUS_BOUNDS) m.fitBounds(CAMPUS_BOUNDS, { padding: [24, 24] }); },
        pin: function (b) {
          // The selected building gets a bigger red dot and a highlighted label (no extra pin,
          // so its English label stays readable).
          Object.keys(labels).forEach(function (id) {
            var on = !!b && id === b.id;
            labels[id].setStyle(on ? SELECTED : NORMAL);
            if (on && labels[id].bringToFront) labels[id].bringToFront();
            var t = labels[id].getTooltip && labels[id].getTooltip();
            var tipEl = t && t.getElement && t.getElement();
            if (tipEl) tipEl.classList.toggle("selected", on);
          });
          refreshLabels();
          if (!hasLocation(b)) {
            if (CAMPUS_BOUNDS) m.fitBounds(CAMPUS_BOUNDS, { padding: [12, 12] }); else m.setView(CAMPUS_CENTER, 16);
            el.setAttribute("data-pinned", ""); return;
          }
          m.setView([b.lat, b.lng], 18);
          el.setAttribute("data-pinned", b.id);
        },
        // Walking route: a white-edged blue line (dashed when it is only the straight
        // line), a start marker, and a view that fits the whole route.
        drawRoute: function (route, startIsMe) {
          this.clearRoute();
          var style = route.viaPaths ? {} : { dashArray: "8 10" };
          routeLayers.push(L.polyline(route.points, { color: "#ffffff", weight: 9, opacity: 0.9 }).addTo(m));
          routeLayers.push(L.polyline(route.points, Object.assign({ color: "#1a73e8", weight: 5, opacity: 1 }, style)).addTo(m));
          var s0 = route.points[0];
          routeLayers.push(L.circleMarker(s0, {
            radius: 8, color: "#ffffff", weight: 3, fillColor: startIsMe ? "#1a73e8" : "#1a7f37", fillOpacity: 1
          }).addTo(m).bindTooltip(startIsMe ? "You are here" : "Start", { direction: "bottom", offset: [0, 6] }));
          m.fitBounds(route.points, { padding: [36, 36], maxZoom: 18 });
          el.setAttribute("data-route", route.viaPaths ? "paths" : "straight");
          if (startIsMe) el.setAttribute("data-me", "on");
        },
        clearRoute: function () {
          routeLayers.forEach(function (l) { l.remove(); });
          routeLayers = [];
          el.removeAttribute("data-route");
        },
        // Live walking: the route still to walk, the walker's dot (with heading) and accuracy circle.
        navUpdate: function (remaining, me, acc, heading, follow) {
          if (routeLayers.length >= 2) {
            routeLayers[0].setLatLngs(remaining); routeLayers[1].setLatLngs(remaining);
            for (var i = 2; i < routeLayers.length; i++) routeLayers[i].remove();
            routeLayers.length = 2;
          }
          if (!meMarker) {
            meMarker = L.marker(me, {
              icon: L.divIcon({ className: "me-icon", html: '<div class="me-dot no-heading"><i></i></div>', iconSize: [22, 22], iconAnchor: [11, 11] }),
              interactive: false, keyboard: false, zIndexOffset: 1000
            }).addTo(m);
            accCircle = L.circle(me, { radius: acc || 10, color: "#1a73e8", weight: 1, fillColor: "#1a73e8", fillOpacity: .12, interactive: false }).addTo(m);
          } else { meMarker.setLatLng(me); accCircle.setLatLng(me); accCircle.setRadius(acc || 10); }
          var dot = meMarker.getElement && meMarker.getElement() && meMarker.getElement().querySelector(".me-dot");
          if (dot) {
            dot.classList.toggle("no-heading", heading == null);
            if (heading != null) dot.querySelector("i").style.transform = "rotate(" + Math.round(heading) + "deg)";
          }
          if (follow) m.setView(me, Math.max(m.getZoom(), 18), { animate: true });
          el.setAttribute("data-nav", "on");
        },
        clearMe: function () {
          if (meMarker) { meMarker.remove(); accCircle.remove(); meMarker = accCircle = null; }
          el.removeAttribute("data-nav");
        },
        onUserMove: function (fn) { m.on("dragstart", fn); }
      };
    }

    // Fallback: plot every building relative to the campus bounding box.
    return {
      kind: "fallback",
      refresh: function () {},
      pin: function (b) {
        var ok = hasLocation(b);
        drawFallback(el, ok ? b : null);
        el.setAttribute("data-pinned", ok ? b.id : "");
      },
      drawRoute: function (route, startIsMe) {
        fallbackRoute = route;
        drawFallback(el, current);
        el.setAttribute("data-route", route.viaPaths ? "paths" : "straight");
        if (startIsMe) el.setAttribute("data-me", "on");
      },
      clearRoute: function () { fallbackRoute = null; el.removeAttribute("data-route"); },
      navUpdate: function (remaining, me) {
        fallbackRoute = { points: remaining, viaPaths: true };
        fallbackMe = me;
        drawFallback(el, current);
        el.setAttribute("data-nav", "on");
      },
      clearMe: function () { fallbackMe = null; drawFallback(el, current); el.removeAttribute("data-nav"); },
      onUserMove: function () {}
    };
  }

  function drawFallback(el, selected) {
    var lats = PLACED.map(function (b) { return b.lat; });
    var lngs = PLACED.map(function (b) { return b.lng; });
    var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
    var minLng = Math.min.apply(null, lngs), maxLng = Math.max.apply(null, lngs);
    var W = 400, H = 300, pad = 60;
    function x(lng) { return pad + (lng - minLng) / (maxLng - minLng || 1) * (W - 2 * pad); }
    function y(lat) { return H - pad - (lat - minLat) / (maxLat - minLat || 1) * (H - 2 * pad); }
    // draw the selected building last so its pin sits on top
    var order = PLACED.filter(function (b) { return !(selected && b.id === selected.id); });
    if (selected && hasLocation(selected)) order.push(selected);
    // Route line on the sketch (scaled like the dots; may run past the edge for far starts)
    var routeSvg = "";
    if (fallbackRoute) {
      var pts = fallbackRoute.points.map(function (q) { return x(q[1]).toFixed(1) + "," + y(q[0]).toFixed(1); }).join(" ");
      routeSvg = '<polyline points="' + pts + '" fill="none" stroke="#1a73e8" stroke-width="4" stroke-linecap="round"' +
        (fallbackRoute.viaPaths ? "" : ' stroke-dasharray="8 8"') + "/>";
    }
    var dots = order.map(function (b) {
      var sel = selected && b.id === selected.id;
      // With many buildings, only the selected one gets a label so text does not overlap.
      if (!sel && PLACED.length > 8) {
        return '<circle data-building="' + b.id + '" cx="' + x(b.lng) + '" cy="' + y(b.lat) +
          '" r="5" fill="#0B2A5B" stroke="#fff" stroke-width="2"/>';
      }
      var code = escapeHtml(String(b.sign || "")), w = Math.max(20, 9 + code.length * 8);
      return '<g data-building="' + b.id + '"' + (sel ? ' data-selected="true"' : "") + ">" +
        (sel
          ? '<rect x="' + (x(b.lng) - w / 2) + '" y="' + (y(b.lat) - 11) + '" width="' + w + '" height="22" rx="6" fill="#0B2A5B" stroke="#FFC629" stroke-width="2"/>' +
            '<text x="' + x(b.lng) + '" y="' + (y(b.lat) + 5) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#FFC629" font-family="Barlow Condensed, system-ui, sans-serif">' + code + "</text>"
          : '<circle cx="' + x(b.lng) + '" cy="' + y(b.lat) + '" r="6" fill="#0B2A5B" stroke="#fff" stroke-width="2"/>') +
        '<text x="' + x(b.lng) + '" y="' + (y(b.lat) - (sel ? 17 : 11)) + '" text-anchor="middle" font-size="' +
        (sel ? 13 : 11) + '" font-weight="' + (sel ? 700 : 500) + '" fill="#13213A" paint-order="stroke" stroke="#EEF2F6" stroke-width="3">' +
        escapeHtml(b.nameEn) + "</text></g>";
    }).join("");
    var meSvg = fallbackMe ? '<circle data-me="on" cx="' + x(fallbackMe[1]).toFixed(1) + '" cy="' + y(fallbackMe[0]).toFixed(1) +
      '" r="8" fill="#1a73e8" stroke="#fff" stroke-width="3"/>' : "";
    el.innerHTML = '<svg class="fallback-map" viewBox="0 0 ' + W + " " + H +
      '" role="img" aria-label="Offline campus sketch">' +
      '<rect width="' + W + '" height="' + H + '" fill="#E4EAF1"/>' + routeSvg + dots + meSvg +
      '<text x="8" y="' + (H - 8) + '" font-size="10" fill="#55627A">Offline sketch: map tiles unavailable</text></svg>';
  }

  // ---------- S1: search ----------
  $("search-form").addEventListener("submit", function (e) {
    e.preventDefault();
    runSearch($("search-input").value);
  });

  // Runs a search and says what it found (the voice answer is built from this).
  function runSearch(q) {
    clearChoices();
    hideSuggest();

    // A line copied from a timetable ("60주년기념관 302", "2남301") opens the room directly.
    var line = S.parseScheduleLine(q, BUILDINGS);
    if (line) { openRoom(line.building, line.room); return { kind: "room", building: line.building, room: line.room }; }

    var result = S.searchBuildings(q, BUILDINGS);
    var cs = C && CD ? C.searchCourses(q, CD, 50) : [];
    var ps = C && CD ? C.searchProfessors(q, CD, 10) : [];
    var strongCourse = cs.length && cs[0].score >= 80;
    var strongProf = ps.length && ps[0].score >= 80;

    if (result.status === "empty") {
      showMessage("Type a building, course or professor.", false);
      return { kind: "empty" };
    } else if (result.status === "found" && !result.fuzzy) {
      selectBuilding(result.matches[0]);
      return { kind: "building", building: result.matches[0] };
    } else if (cs.length && cs[0].by === "code") {
      // Course number: one section opens directly, several sections are listed.
      var sameCode = cs.filter(function (x) { return x.by === "code"; });
      if (sameCode.length === 1) showCourse(sameCode[0].course);
      else listCourses(sameCode.map(function (x) { return x.course; }), sameCode.length + " sections. Choose one:");
      return { kind: "course", count: sameCode.length, course: sameCode[0].course };
    } else if (strongProf && (!strongCourse || cs[0].by === "professor")) {
      var top = ps.filter(function (x) { return x.score === ps[0].score; });
      if (top.length === 1) showProfessor(top[0].name);
      else listProfessors(top, top.length + " professors match. Choose one:");
      return { kind: "professor", count: top.length, name: top[0].name };
    } else if (strongCourse) {
      var best = cs.filter(function (x) { return x.score >= 80; });
      if (best.length === 1) showCourse(best[0].course);
      else listCourses(best.map(function (x) { return x.course; }), best.length + " courses match. Choose one:");
      return { kind: "course", count: best.length, course: best[0].course };
    } else if (result.status === "multiple" && !result.fuzzy) {
      showMessage(result.matches.length + " buildings match. Choose one:", false);
      showChoices(result.matches);
      return { kind: "choices", count: result.matches.length };
    } else if (result.status === "found") {
      selectBuilding(result.matches[0]);
      showMessage("Showing " + result.matches[0].nameEn + " (closest match to “" + q.trim() + "”).", false);
      return { kind: "building", building: result.matches[0], fuzzy: true };
    } else if (result.status === "multiple") {
      showMessage("Did you mean one of these?", false);
      showChoices(result.matches);
      return { kind: "choices", count: result.matches.length };
    } else if (cs.length || ps.length) {
      if (cs.length) listCourses(cs.slice(0, 8).map(function (x) { return x.course; }), "Did you mean one of these courses?");
      else listProfessors(ps, "Did you mean one of these professors?");
      return { kind: "choices", count: cs.length || ps.length };
    }
    showMessage("Unrecognized building code: “" + q.trim() + "”", true);
    hideBuilding();
    return { kind: "none" };
  }

  // ---------- Suggestions while typing ----------
  var sugItems = [], sugActive = -1;
  var input = $("search-input"), sugList = $("suggest");

  // Bold the start of each word of the name that a typed word begins ("lib" -> Jungseok Memorial **Lib**rary).
  function highlight(name, q) {
    var n = String(name);
    var marks = [];
    String(q).toLowerCase().split(/[\s\-_.,()'"\/·#&]+/).filter(Boolean).forEach(function (w) {
      var re = /[^\s\-_.,()'"\/·#&]+/g, m;
      while ((m = re.exec(n))) {
        var taken = marks.some(function (k) { return k[0] === m.index; });
        if (!taken && m[0].toLowerCase().indexOf(w) === 0) { marks.push([m.index, m.index + w.length]); break; }
      }
    });
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = "", pos = 0;
    marks.forEach(function (k) {
      out += escapeHtml(n.slice(pos, k[0])) + "<mark>" + escapeHtml(n.slice(k[0], k[1])) + "</mark>";
      pos = k[1];
    });
    return out + escapeHtml(n.slice(pos));
  }

  function renderSuggest() {
    var q = input.value;
    sugItems = []; sugActive = -1;
    if (!q.trim()) { hideSuggest(); return; }

    // A timetable line ("60주년기념관 302") gets its own first suggestion.
    var line = S.parseScheduleLine(q, BUILDINGS);
    if (line) sugItems.push({ building: line.building, room: line.room });
    var blds = S.suggestBuildings(q, BUILDINGS, 6).filter(function (x) { return !line || x.building !== line.building; });
    var crs = !line && C && CD ? C.searchCourses(q, CD, 4) : [];
    var prs = !line && C && CD ? C.searchProfessors(q, CD, 3) : [];
    // Prefer real matches: drop spelling guesses when another group has a real match.
    var anyReal = blds.some(function (x) { return !x.fuzzy; }) || (crs[0] && crs[0].score >= 60) || (prs[0] && prs[0].score >= 60);
    if (anyReal) {
      blds = blds.filter(function (x) { return !x.fuzzy; });
      crs = crs.filter(function (x) { return x.score >= 60; });
      prs = prs.filter(function (x) { return x.score >= 60; });
    }
    // Course numbers: show courses first; otherwise buildings first.
    var codeFirst = crs.length && crs[0].by === "code";
    var groups = [
      { name: "Places", items: blds.slice(0, codeFirst ? 2 : 5) },
      { name: "Courses", items: crs.map(function (x) { return { kind: "course", course: x.course, by: x.by }; }) },
      { name: "Professors", items: prs.map(function (x) { return { kind: "prof", name: x.name, courses: x.courses }; }) }
    ];
    if (codeFirst) groups = [groups[1], groups[0], groups[2]];
    var shown = groups.filter(function (g) { return g.items.length; });
    groups.forEach(function (g) { g.items.forEach(function (x) { sugItems.push(x); }); });
    if (!sugItems.length) { hideSuggest(); return; }

    var html = !anyReal ? '<li class="hint" role="presentation">Did you mean…</li>' : "";
    var idx = 0;
    if (line) { html += optionHtml(sugItems[0], 0, q); idx = 1; }
    shown.forEach(function (g) {
      if (shown.length > 1 || g.name !== "Places") html += '<li class="group" role="presentation">' + g.name + "</li>";
      g.items.forEach(function (x) { html += optionHtml(x, idx, q); idx++; });
    });
    sugList.innerHTML = html;
    sugList.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function optionHtml(x, i, q) {
    if (x.kind === "course") {
      var c = x.course, when = courseWhen(c);
      return '<li id="sug-' + i + '" class="opt course" role="option" aria-selected="false" data-i="' + i + '">' +
        '<span class="no">📘</span><span class="txt"><span class="en">' + highlight(c.title, q) + '</span>' +
        '<span class="sub">' + escapeHtml(c.id) + " · " + escapeHtml(c.professors.join(", ")) + (when ? " · " + escapeHtml(when) : "") + "</span></span></li>";
    }
    if (x.kind === "prof") {
      return '<li id="sug-' + i + '" class="opt prof" role="option" aria-selected="false" data-i="' + i + '">' +
        '<span class="no">👤</span><span class="txt"><span class="en">' + highlight(x.name, q) + '</span>' +
        '<span class="sub">' + escapeHtml(profSub(x)) + "</span></span></li>";
    }
    var html = "";
    (function (x, i) {
      var b = x.building;
      var en = x.room ? "Room " + escapeHtml(x.room) + " · " + escapeHtml(b.nameEn) : highlight(b.nameEn, q);
      var sub = escapeHtml(b.nameKo);
      if (x.room) {
        var f = S.findRoom(b, x.room), fl = S.floorFromRoom(x.room);
        sub = f ? "Floor " + f.floor + " · " + escapeHtml(f.room.nameEn) : fl !== null ? "Usually floor " + fl : sub;
      } else if (x.matchedName && x.matchedName !== b.nameEn && x.matchedName !== b.shortEn &&
                 x.matchedName !== b.nameKo && x.matchedName !== b.id) {
        sub += " · “" + escapeHtml(x.matchedName) + "”";
      }
      html += '<li id="sug-' + i + '" class="opt' + (x.room ? " room" : "") + '" role="option" aria-selected="false" data-i="' + i + '">' +
        '<span class="no">' + (x.room ? "🚪" : escapeHtml(b.mapNo || "·")) + "</span>" +
        '<span class="txt"><span class="en">' + en + '</span><span class="sub">' + sub + "</span></span></li>";
    })(x, i);
    return html;
  }

  function hideSuggest() {
    sugList.hidden = true; sugList.innerHTML = ""; sugItems = []; sugActive = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function setActive(i) {
    var opts = sugList.querySelectorAll(".opt");
    if (!opts.length) return;
    sugActive = (i + opts.length) % opts.length;
    for (var k = 0; k < opts.length; k++) {
      opts[k].classList.toggle("active", k === sugActive);
      opts[k].setAttribute("aria-selected", k === sugActive ? "true" : "false");
    }
    input.setAttribute("aria-activedescendant", "sug-" + sugActive);
    if (opts[sugActive].scrollIntoView) opts[sugActive].scrollIntoView({ block: "nearest" });
  }

  function chooseSuggestion(i) {
    var x = sugItems[i];
    if (!x) return;
    hideSuggest(); clearChoices();
    if (x.kind === "course") { input.value = x.course.title; showCourse(x.course); }
    else if (x.kind === "prof") { input.value = x.name; showProfessor(x.name); }
    else if (x.room) { input.value = x.building.nameKo.replace(/\s*\(.*\)$/, "") + " " + x.room; openRoom(x.building, x.room); }
    else { input.value = x.building.nameEn; selectBuilding(x.building); }
    input.blur();
  }

  input.addEventListener("input", function () { clearTimeout(blurTimer); renderSuggest(); });
  input.addEventListener("focus", function () { if (input.value.trim()) renderSuggest(); });
  input.addEventListener("keydown", function (e) {
    if (sugList.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(sugActive + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(sugActive - 1); }
    else if (e.key === "Enter" && sugActive >= 0) { e.preventDefault(); chooseSuggestion(sugActive); }
    else if (e.key === "Escape") { hideSuggest(); }
  });
  // mousedown (not click) so the choice happens before the input loses focus
  sugList.addEventListener("mousedown", function (e) {
    var li = e.target.closest ? e.target.closest(".opt") : null;
    if (!li) return;
    e.preventDefault();
    chooseSuggestion(parseInt(li.getAttribute("data-i"), 10));
  });
  // Close shortly after leaving the box, unless the user is back in it by then.
  var blurTimer = null;
  input.addEventListener("blur", function () {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(function () { if (document.activeElement !== input) hideSuggest(); }, 150);
  });

  // The room the student is heading for ({ bid, room }), so arriving at the building can show it.
  var roomGoal = null;

  function selectBuilding(b) {
    setTab("campus");
    if (roomGoal && roomGoal.bid !== b.id) roomGoal = null;
    if (nav && b !== current) stopWalk();
    current = b;
    clearChoices();
    showMessage(hasLocation(b)
      ? "Showing " + b.nameEn + " on the map."
      : "Found " + b.nameEn + ", but its map position has not been added yet.", false);
    map.pin(b);
    $("building-card").hidden = false;
    $("building-name").textContent = b.nameEn;
    $("building-sign").textContent = b.sign || b.mapNo || "";
    $("building-sign").setAttribute("data-len", String((b.sign || "").length));
    $("building-ko").textContent = b.nameKo;
    $("building-houses").textContent = b.houses || "";
    $("coord-note").textContent = {
      missing: "Map position not added yet.",
      approximate: "Pin position is approximate (not yet checked on campus).",
      map: "Pin placed from map imagery (not yet checked on campus).",
      verified: "Position checked on campus."
    }[b.coordStatus] || "";
    $("coord-note").className = "note" + (b.coordStatus === "verified" ? " ok" : "");

    // M2 open rule, decided: show a DISABLED button with a reason rather than hiding it,
    // so the user knows the feature exists but data is missing for this building.
    var btn = $("view-directory");
    if (S.hasDirectory(b)) {
      btn.disabled = false;
      btn.textContent = "View Directory";
    } else {
      btn.disabled = true;
      btn.textContent = "Data unavailable for this building";
    }
    $("directory").hidden = true;
    $("meet-panel").hidden = true;
    setupInside(b);

    // Walking directions
    var links = S.directionsLinks(b);
    var canRoute = hasLocation(b);
    $("go-kakao").href = links.kakao; $("go-google").href = links.google;
    document.querySelector(".directions").hidden = !canRoute;
    fillRouteFrom(b);
    map.clearRoute();
    setRouteInfo("", false);
    $("route-steps").hidden = true;

    // Saved / recent
    updateStar();
    recent = S.addRecent(recent, b.id, 5); save("recent", recent);
    renderQuick();
  }

  // Open a building and go straight to a room from a timetable line.
  function openRoom(b, room) {
    selectBuilding(b);
    roomGoal = { bid: b.id, room: room };
    var found = S.findRoom(b, room);
    if (found) room = found.room.number; // "307" -> "S307" in Building #5
    var floor = S.floorFromRoom(room);
    var floorText = floor === null ? "" : (String(floor).charAt(0) === "B" ? "basement " + floor : "Floor " + floor);
    var inside = IN && ID ? IN.locate(ID, b.id, room) : null;
    if (found) {
      openDirectory(room);
      var area = !/\d{3}/.test(found.room.number);
      var nm = !area && found.room.nameEn && !/^Room\b/.test(found.room.nameEn) ? " (" + found.room.nameEn + ")" : "";
      showMessage(areaLabel(b, found.room.number) + " is on Floor " + found.floor + " of " + b.nameEn + nm + "." +
        (inside ? " The floor map below shows the way from the stairs." : ""), false);
      if (inside) openIndoor(b, inside);
    } else if (S.hasDirectory(b)) {
      openDirectory("");
      showMessage("Room " + room + " is not in our list for " + b.nameEn + " yet." +
        (floorText ? " Room numbers usually start with the floor, so look on " + floorText + "." : ""), false);
    } else {
      showMessage(b.nameEn + ": we have no floor list yet." +
        (floorText ? " Room " + room + " is usually on " + floorText + " (the first digits are the floor)." : ""), false);
    }
  }

  onMapSelect = function (b) { $("search-input").value = b.nameEn; selectBuilding(b); };

  function hideBuilding() {
    current = null;
    $("building-card").hidden = true;
    $("directory").hidden = true;
    $("indoor").hidden = true;
  }

  // ---------- S2: floor directory ----------
  $("view-directory").addEventListener("click", function () { openDirectory(""); });

  function openDirectory(filter, stay) {
    if (!current || !S.hasDirectory(current)) return;
    $("directory").hidden = false;
    $("room-filter").value = filter || "";
    $("data-badge").textContent = { sample: "Sample data", partial: "Partial list" }[current.dataStatus] || "";
    renderDirectory();
    var d = $("directory");
    if (!stay && d.scrollIntoView) d.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("room-filter").addEventListener("input", renderDirectory);

  function renderDirectory() {
    var q = $("room-filter").value;
    var floors = S.filterDirectory(current, q);
    var list = $("floor-list");
    list.innerHTML = floors.map(function (f) {
      return '<li data-floor="' + f.floor + '"><h3>Floor ' + f.floor + "</h3><ul>" +
        f.rooms.map(function (r) {
          var mapped = insideRoom(current, f.floor, r.number);
          return '<li data-room="' + escapeHtml(r.number) + '"><span class="room-no">' +
            escapeHtml(r.number) + "</span><span class=\"room-name\">" + escapeHtml(r.nameEn) +
            ' <span class="room-ko">' + escapeHtml(r.nameKo) + "</span></span>" +
            (mapped ? '<button type="button" class="mini" data-inside-floor="' + f.floor + '" data-inside-room="' +
              escapeHtml(r.number) + '" aria-label="Show room ' + escapeHtml(r.number) + ' on the floor map">Map</button>' : "") +
            "</li>";
        }).join("") + "</ul></li>";
    }).join("");
    var empty = $("dir-empty");
    empty.hidden = floors.length > 0;
    empty.textContent = floors.length ? "" : "No room matches “" + q.trim() + "” in this building.";
  }

  $("floor-list").addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-inside-room]") : null;
    if (!t || !current) return;
    var loc = IN.locate(ID, current.id, t.getAttribute("data-inside-room"), Number(t.getAttribute("data-inside-floor")));
    if (loc) openIndoor(current, loc);
  });

  // ---------- Directions inside: the floor's escape-plan sign with the way drawn on it ----------
  var IN = window.INDOOR_NAV, ID = window.INDOOR;
  var indoor = { b: null, loc: null, zoom: 1, start: null, picked: false, floor: null };
  var SVGNS = "http://www.w3.org/2000/svg";
  var EXIT_ICON = { stairs: "🪜", lift: "🛗", entrance: "🚪", door: "🚪", sign: "📍" };

  function insideRoom(b, floor, number) {
    if (!IN || !ID || !b) return false;
    var e = ID.buildings[b.id] && ID.buildings[b.id][floor];
    return !!(e && e.rooms[String(number).toUpperCase()]);
  }

  function naturalSort(a, b) {
    var na = parseInt(a, 10), nb = parseInt(b, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function setupInside(b) {
    $("indoor").hidden = true;
    var floors = IN && ID ? IN.floorsOf(ID, b.id) : [];
    $("inside").hidden = !floors.length;
    if (!floors.length) return;
    $("inside-room").value = "";
    $("inside-msg").textContent = "Pick a floor and a room, or type the room number. " +
      "Maps: the escape-plan signs on floors " + floors[0] + "–" + floors[floors.length - 1] + ".";
    $("inside-floors").innerHTML = '<span class="chip-label">Floor</span><span>' + floors.map(function (f) {
      return '<button type="button" class="chip" data-floor="' + f + '" aria-pressed="false">' + f + "F</button>";
    }).join("") + "</span>";
    pickInsideFloor(floors[0]);
  }

  function pickInsideFloor(f) {
    indoor.floor = f;
    Array.prototype.forEach.call($("inside-floors").querySelectorAll("[data-floor]"), function (c) {
      var on = Number(c.getAttribute("data-floor")) === f;
      c.className = "chip" + (on ? " on" : ""); c.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var e = ID.buildings[current.id][f];
    var names = {};
    (current.floors || []).forEach(function (fl) {
      if (fl.floor === f) fl.rooms.forEach(function (r) { names[r.number] = r.nameEn; });
    });
    $("inside-rooms").innerHTML = Object.keys(e.rooms).sort(naturalSort).map(function (n) {
      var nm = names[n] && !/^Room\b/.test(names[n]) ? names[n] : "";
      return '<button type="button" class="room-chip" data-room="' + escapeHtml(n) + '"' +
        (nm ? ' title="' + escapeHtml(nm) + '"' : "") + ">" + escapeHtml(n) + "</button>";
    }).join("");
  }

  $("inside-floors").addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-floor]") : null;
    if (t) pickInsideFloor(Number(t.getAttribute("data-floor")));
  });
  $("inside-rooms").addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-room]") : null;
    if (!t || !current) return;
    var loc = IN.locate(ID, current.id, t.getAttribute("data-room"), indoor.floor);
    if (loc) openIndoor(current, loc);
  });
  $("inside-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!current) return;
    var raw = $("inside-room").value.trim();
    if (!raw) { $("inside-msg").textContent = "Type a room number, for example 326."; return; }
    var loc = IN.locate(ID, current.id, raw);
    if (loc) { openIndoor(current, loc); return; }
    var num = IN.cleanRoom(raw);
    var missing = IN.floorsOf(ID, current.id).some(function (f) {
      var m = ID.buildings[current.id][f].missing; return m && m.indexOf(num) >= 0;
    });
    $("inside-msg").textContent = missing
      ? "Room " + num + " is in this building, but it is not readable on our photo of the floor's sign."
      : "Room " + num + " is not on our floor maps of " + (current.shortEn || current.nameEn) + ". Check the number, or pick it from the list.";
  });

  function openIndoor(b, loc, stay) {
    indoor.b = b; indoor.loc = loc; indoor.picked = false;
    $("indoor-share-msg").hidden = true;
    roomGoal = { bid: b.id, room: loc.room };
    var map = loc.map;
    $("indoor").hidden = false;
    $("indoor-kicker").textContent = (b.shortEn || b.nameEn) + " · Floor " + loc.floor;
    $("indoor-title").textContent = /\d{3}/.test(loc.room) ? "Room " + loc.room + roomName(b, loc) : areaLabel(b, loc.room);
    var sel = $("indoor-from");
    sel.innerHTML = IN.startChoices(map).map(function (x) {
      return '<option value="' + escapeHtml(x.id) + '">' + (EXIT_ICON[x.kind] || "") + " " + escapeHtml(x.label) + "</option>";
    }).join("");
    var best = IN.bestStart(map, loc.point, routeOpts());
    indoor.start = best ? best.exit.id : (map.exits[0] && map.exits[0].id);
    sel.value = indoor.start;
    var warn = [];
    if (best && best.liftMissing) warn.push("No lift is marked on this floor's sign, so the route starts at the nearest stairs.");
    if (loc.approx) warn.push(loc.approx);
    $("indoor-warn").textContent = warn.join(" ");
    $("indoor-warn").hidden = !warn.length;
    $("indoor-credit").textContent = "Map: the team's photo of the escape-plan sign (" + map.sign + "). " +
      "The line follows the corridors on the sign; distances are rough. Tap other stairs on the map to start from there.";
    var img = $("indoor-img");
    img.alt = "Floor plan of " + (b.shortEn || b.nameEn) + ", floor " + loc.floor;
    var canvas = $("indoor-canvas");
    canvas.style.aspectRatio = map.w + " / " + map.h;
    indoor.zoom = null; // fit the route
    if (img.getAttribute("src") !== map.img) img.src = map.img;
    drawIndoor();
    if (!stay) scrollToEl($("indoor"));
  }

  // "Room 326", or for areas without a room number (library "2W") the area's name.
  function areaLabel(b, num) {
    if (/\d{3}/.test(String(num))) return "Room " + num;
    var f = S.findRoom(b, num);
    return f && f.room.nameEn ? f.room.nameEn : "Area " + num;
  }

  function roomName(b, loc) {
    var f = (b.floors || []).filter(function (x) { return x.floor === loc.floor; })[0];
    var r = f && f.rooms.filter(function (x) { return x.number === loc.room; })[0];
    return r && r.nameEn && !/^Room\b/.test(r.nameEn) ? " · " + r.nameEn : "";
  }

  function el(name, attrs, parent) {
    var n = document.createElementNS(SVGNS, name);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }

  function routeBox(r) {
    var xs = r.points.map(function (p) { return p[0]; }).concat([r.target[0]]);
    var ys = r.points.map(function (p) { return p[1]; }).concat([r.target[1]]);
    return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
  }

  // Zoom so the whole route (start to room) fills the view, between "whole floor" and 3x.
  function fitZoom(r) {
    var map = indoor.loc.map, vw = $("indoor-view").clientWidth || 320;
    var maxH = Math.min((window.innerHeight || 700) * 0.62, 520);
    var bx = routeBox(r), pad = Math.max(map.w, map.h) * 0.07;
    var zw = map.w / (bx.x1 - bx.x0 + 2 * pad);
    var zh = maxH * map.w / (vw * (bx.y1 - bx.y0 + 2 * pad));
    return Math.max(1, Math.min(3, zw, zh));
  }

  function drawIndoor() {
    var loc = indoor.loc, map = loc.map;
    var r = IN.route(map, indoor.start, loc.point);
    indoor.route = r;
    if (indoor.zoom === null) indoor.zoom = r ? fitZoom(r) : 1;
    var svg = $("indoor-svg");
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute("viewBox", "0 0 " + map.w + " " + map.h);
    svg.setAttribute("style", "position:absolute;left:0;top:0;width:100%;height:100%");
    $("indoor-img").setAttribute("style", "display:block;width:100%;height:auto");
    var u = Math.max(map.w, map.h) / 150;
    var canvas = $("indoor-canvas");
    canvas.style.position = "relative";
    canvas.style.width = (indoor.zoom * 100) + "%";

    // Other places to start from (tap to use)
    map.exits.forEach(function (x) {
      if (r && x.id === r.exit.id) return;
      var g = el("g", { "class": "ex ex-" + x.kind, "data-exit": x.id, role: "button", tabindex: "0" }, svg);
      el("title", {}, g).textContent = "Start from: " + x.label;
      el("circle", { cx: x.at[0], cy: x.at[1], r: u * 1.6, fill: "#fff", stroke: x.kind === "sign" ? "#6b7280" : "#0B2A5B",
        "stroke-width": 2.5, "vector-effect": "non-scaling-stroke" }, g);
    });
    var steps = $("indoor-steps");
    steps.innerHTML = "";
    if (!r) {
      steps.innerHTML = "<li>No corridor on this sign connects that start to the room. Pick another start.</li>";
      return;
    }
    var pts = r.points.map(function (p) { return p[0] + "," + p[1]; }).join(" ");
    var line = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" };
    el("polyline", Object.assign({ points: pts, "class": "rt-casing", stroke: "#fff", "stroke-width": 9 }, line), svg);
    el("polyline", Object.assign({ points: pts, "class": "rt-line", stroke: "#1F6FD1", "stroke-width": 5 }, line), svg);
    el("polyline", Object.assign({ points: pts, "class": "rt-flow", stroke: "#9cc3ff", "stroke-width": 2.5, "stroke-dasharray": "2 12" }, line), svg);
    el("line", Object.assign({ x1: r.door[0], y1: r.door[1], x2: r.target[0], y2: r.target[1], "class": "rt-last",
      stroke: "#d92d20", "stroke-width": 3, "stroke-dasharray": "5 5" }, line), svg);
    var dot = { stroke: "#fff", "stroke-width": 3, "vector-effect": "non-scaling-stroke" };
    // Start
    var s = el("g", { "class": "mk-start" }, svg);
    el("circle", Object.assign({ cx: r.exit.at[0], cy: r.exit.at[1], r: u * 2.2, fill: "#1F6FD1" }, dot), s);
    // Room: pulsing ring, pin, number
    var t = el("g", { "class": "mk-room" }, svg);
    el("circle", { cx: r.target[0], cy: r.target[1], r: u * 3.2, "class": "pulse", fill: "rgba(217,45,32,.18)", stroke: "#d92d20", "stroke-width": 2, "vector-effect": "non-scaling-stroke" }, t);
    el("circle", Object.assign({ cx: r.target[0], cy: r.target[1], r: u * 1.7, fill: "#d92d20" }, dot), t);
    var label = el("text", { x: r.target[0], y: r.target[1] - u * 3.1, "font-size": u * 3.4, "text-anchor": "middle",
      fill: "#d92d20", "font-weight": 800, stroke: "#fff", "stroke-width": 4, "paint-order": "stroke", "vector-effect": "non-scaling-stroke" }, t);
    label.textContent = loc.room;

    IN.steps(map, r, { floor: loc.floor, label: areaLabel(indoor.b, loc.room) }).forEach(function (line) {
      var li = document.createElement("li"); li.textContent = line; steps.appendChild(li);
    });
    centerOn(r);
  }

  function centerOn(r) {
    var view = $("indoor-view"), map = indoor.loc.map;
    var go = function () {
      var k = $("indoor-canvas").clientWidth / map.w;
      if (!k || !r) return;
      var bx = routeBox(r);
      view.scrollLeft = Math.max(0, (bx.x0 + bx.x1) / 2 * k - view.clientWidth / 2);
      view.scrollTop = Math.max(0, (bx.y0 + bx.y1) / 2 * k - view.clientHeight / 2);
    };
    go();
    if (window.requestAnimationFrame) requestAnimationFrame(go);
  }
  $("indoor-img").addEventListener("load", function () { if (indoor.route && !$("indoor").hidden) centerOn(indoor.route); });

  $("indoor-from").addEventListener("change", function () {
    indoor.start = this.value; indoor.picked = true; indoor.zoom = null; drawIndoor();
  });
  $("indoor-svg").addEventListener("click", function (e) {
    var g = e.target.closest ? e.target.closest("[data-exit]") : null;
    if (!g) return;
    indoor.start = g.getAttribute("data-exit"); indoor.picked = true; indoor.zoom = null;
    $("indoor-from").value = indoor.start;
    drawIndoor();
  });
  function zoomBy(f) {
    if (!indoor.loc) return;
    var view = $("indoor-view"), c = $("indoor-canvas");
    // keep the middle of the view in the middle while zooming
    var mx = (view.scrollLeft + view.clientWidth / 2) / (c.clientWidth || 1);
    var my = (view.scrollTop + view.clientHeight / 2) / (c.clientHeight || 1);
    indoor.zoom = Math.max(1, Math.min(5, (indoor.zoom || 1) * f));
    c.style.width = (indoor.zoom * 100) + "%";
    view.scrollLeft = Math.max(0, mx * c.clientWidth - view.clientWidth / 2);
    view.scrollTop = Math.max(0, my * c.clientHeight - view.clientHeight / 2);
  }
  $("indoor-zoom-in").addEventListener("click", function () { zoomBy(1.5); });
  $("indoor-zoom-out").addEventListener("click", function () { zoomBy(1 / 1.5); });
  $("indoor-fit").addEventListener("click", function () {
    if (!indoor.loc) return;
    indoor.zoom = 1; $("indoor-canvas").style.width = "100%";
    $("indoor-view").scrollLeft = 0; $("indoor-view").scrollTop = 0;
  });
  $("indoor-close").addEventListener("click", function () { $("indoor").hidden = true; });

  // ---------- Courses and professors ----------
  function courseWhen(c) {
    if (!C) return "";
    var t = C.parseTime(c.time, CD);
    if (t.online) return "Online";
    return t.blocks.map(function (b) { return C.DAY_NAMES[b.dayIdx] + " " + b.start; }).join(", ");
  }

  function hideCourseCards() { $("course-card").hidden = true; $("prof-card").hidden = true; }

  function scrollToEl(el) { if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" }); }

  function showCourse(c) {
    clearChoices(); hideSuggest();
    setTab("courses");
    $("prof-card").hidden = true;
    var t = C.parseTime(c.time, CD);
    $("course-code").textContent = c.id + " · " + c.majors.map(function (m) { return m; }).join(" / ");
    $("course-title").textContent = c.title;
    $("course-meta").textContent = c.credits + " credit" + (c.credits > 1 ? "s" : "") + " · " + c.type +
      " · " + (c.year === "ALL" ? "all years" : "Year " + c.year);
    var profs = $("course-profs");
    profs.innerHTML = "";
    profs.appendChild(document.createTextNode(c.professors.length > 1 ? "Professors: " : "Professor: "));
    c.professors.forEach(function (p, i) {
      if (i) profs.appendChild(document.createTextNode(" & "));
      var a = document.createElement("button");
      a.type = "button"; a.className = "link-btn"; a.textContent = p;
      a.addEventListener("click", function () { showProfessor(p); });
      profs.appendChild(a);
      var who = C.professorsOf(CD).filter(function (x) { return x.name === p; })[0];
      if (who && who.office) {
        var o = document.createElement("span"); o.className = "office-tag"; o.textContent = " (office " + who.office + ")";
        profs.appendChild(o);
      }
    });
    var ul = $("course-slots");
    ul.innerHTML = "";
    if (t.online) {
      var li = document.createElement("li");
      li.textContent = "Online class (" + c.time + "): no classroom.";
      ul.appendChild(li);
    }
    t.blocks.forEach(function (b) {
      var bld = byId(b.buildingId);
      var li = document.createElement("li");
      var txt = document.createElement("span");
      var when = document.createElement("span"); when.className = "when"; when.textContent = C.formatBlock(b);
      var where = document.createElement("span"); where.className = "where";
      where.textContent = (b.label || (bld ? (bld.shortEn || bld.nameEn) : b.roomCode)) + (b.wing ? " · " + b.wing : "") +
        " · Room " + b.room + " (" + b.roomCode + ")";
      txt.appendChild(when); txt.appendChild(document.createElement("br")); txt.appendChild(where);
      li.appendChild(txt);
      if (bld) {
        var go = document.createElement("button");
        go.type = "button"; go.className = "go"; go.textContent = "Show room";
        go.addEventListener("click", function () {
          $("search-input").value = b.roomCode;
          openRoom(bld, b.room, true);
          scrollToEl($("map-wrap"));
        });
        li.appendChild(go);
      }
      ul.appendChild(li);
    });
    var add = $("course-add");
    add.hidden = t.online;
    clashConfirmed = null;
    add.onclick = function () {
      var fresh = C.toClasses(c, CD).filter(function (e) {
        return !classes.some(function (k) { return k.courseId === c.id && k.day === e.day && k.start === e.start; });
      });
      var w = clashWarning(fresh);
      if (w) {
        $("course-note").textContent = w + " Tap “Add anyway” if you still want it.";
        $("course-note").className = "note-small warn";
        add.textContent = "Add anyway";
        return;
      }
      $("course-note").className = "note-small";
      addCourseToClasses(c);
    };
    $("course-note").className = "note-small";
    updateAddButton(c);
    $("course-note").textContent = t.online ? "" : "Period 1 starts at 9:00; each period is 30 minutes.";
    $("course-card").hidden = false;
    scrollToEl($("course-card"));
  }

  // ---------- Clash check: a new class that overlaps one already in My classes ----------
  var TT = window.InhaTimetable, clashConfirmed = null;
  function clashText(list) {
    var seen = {};
    return list.map(function (x) { return x.existing; }).filter(function (e) {
      if (seen[e.id]) return false; seen[e.id] = true; return true;
    }).map(function (e) { return e.name + " (" + DAYS[e.day] + " " + e.start + "–" + e.end + ")"; }).join(", ");
  }
  // First try: returns the warning text and remembers it; second try with the same classes: null (go ahead).
  function clashWarning(newOnes) {
    var found = TT ? TT.clashes(classes, newOnes) : [];
    if (!found.length) { clashConfirmed = null; return null; }
    var key = JSON.stringify(newOnes.map(function (n) { return [n.day, n.start, n.end, n.name]; }));
    if (clashConfirmed === key) { clashConfirmed = null; return null; }
    clashConfirmed = key;
    return "Time clash with " + clashText(found) + ".";
  }

  function inClasses(c) {
    var entries = C.toClasses(c, CD);
    return entries.length && entries.every(function (e) {
      return classes.some(function (k) { return k.courseId === c.id && k.day === e.day && k.start === e.start; });
    });
  }

  function updateAddButton(c) {
    var add = $("course-add"), on = inClasses(c);
    add.textContent = on ? "✓ In My classes" : "＋ Add to My classes";
    add.disabled = !!on;
  }

  // Ids for My classes: time-based, and never the same twice even when many are added at once.
  var lastClassId = 0;
  function newClassId() { var t = Date.now(); lastClassId = t > lastClassId ? t : lastClassId + 1; return lastClassId; }

  function addCourseToClasses(c) {
    var added = 0;
    C.toClasses(c, CD).forEach(function (e) {
      var exists = classes.some(function (k) { return k.courseId === c.id && k.day === e.day && k.start === e.start; });
      if (!exists) { e.id = newClassId(); classes.push(e); added++; }
    });
    save("classes", classes);
    renderClasses();
    updateAddButton(c);
    if (!$("course-card").hidden) {
      $("course-note").textContent = added ? "Added to your Schedule (" + added + " time" + (added > 1 ? "s" : "") + " a week)." : "Already in your Schedule.";
    }
    return added;
  }

  function showProfessor(name) {
    clearChoices(); hideSuggest();
    var p = C.professorsOf(CD).filter(function (x) { return x.name === name; })[0];
    if (!p) return;
    setTab("courses");
    $("course-card").hidden = true;
    $("prof-name").textContent = p.name;
    var places = {};
    p.courses.forEach(function (c) {
      C.parseTime(c.time, CD).blocks.forEach(function (b) {
        var bld = byId(b.buildingId);
        if (bld) places[bld.id] = b.label || bld.shortEn || bld.nameEn;
      });
    });
    var names = Object.keys(places).map(function (k) { return places[k]; });
    $("prof-where").textContent = (p.title ? p.title + " · " : "") +
      (p.courses.length ? p.courses.length + " course" + (p.courses.length > 1 ? "s" : "") + " this semester" : "No ISE or IBT course this semester") +
      (names.length ? " · teaches in " + names.join(", ") : "");
    renderOffice(p);
    var ul = $("prof-courses");
    ul.innerHTML = "";
    p.courses.forEach(function (c) { ul.appendChild(courseRow(c)); });
    $("prof-card").hidden = false;
    scrollToEl($("prof-card"));
  }

  // Professor's office: room, where it is, the way there, phone and email (data/professors.js).
  var WINGS = { E: "East wing", S: "South wing", N: "North wing", W: "West wing" };
  function officeWhere(office) {
    var t = placeTarget(office);
    if (!t) return null;
    var w = String(office).match(/^5([ESNW])/i), floor = t.room ? S.floorFromRoom(t.room) : null;
    return {
      target: t,
      text: (t.building.shortEn || t.building.nameEn) + (w ? ", " + WINGS[w[1].toUpperCase()] : "") +
            (floor ? " · " + (String(floor).charAt(0) === "B" ? "basement " + floor : "Floor " + floor) : "")
    };
  }
  function profSub(p) {
    return "Professor" + (p.office ? " · office " + p.office : "") +
      (p.courses.length ? " · " + p.courses.length + " course" + (p.courses.length > 1 ? "s" : "") : "");
  }
  function renderOffice(p) {
    var box = $("prof-office"), note = $("prof-note");
    var where = p.office ? officeWhere(p.office) : null;
    box.hidden = !(p.office || p.tel || p.email);
    $("po-room").textContent = p.office || "Not listed";
    $("po-where").textContent = where ? where.text : "";
    $("po-show").hidden = !where;
    $("po-show").onclick = where ? function () {
      $("search-input").value = p.office;
      if (where.target.room) openRoom(where.target.building, where.target.room); else selectBuilding(where.target.building);
    } : null;
    var call = $("po-call");
    call.hidden = !p.tel;
    if (p.tel) { call.href = C.telLink(p.tel); call.textContent = "Call " + p.tel; }
    var mail = $("po-mail");
    mail.hidden = !p.email;
    if (p.email) { mail.href = "mailto:" + p.email; mail.textContent = "Email " + p.email; }
    $("po-lab").textContent = p.lab ? "Lab: " + p.lab : "";
    $("po-lab").hidden = !p.lab;
    if (p.office === undefined) note.textContent = "This professor's office is not in the app yet.";
    else note.textContent = (p.office ? "" : "The faculty page lists no office for this professor. ") +
      "From the SGCS faculty pages (Dec 2026). Professors are often out of the office: email first to arrange a meeting.";
  }

  function courseRow(c) {
    var li = document.createElement("li");
    var b = document.createElement("button");
    b.type = "button"; b.className = "course-row";
    var t = document.createElement("span"); t.className = "t"; t.textContent = c.title;
    var d = document.createElement("span"); d.className = "d";
    d.textContent = c.id + " · " + c.professors.join(", ") + " · " + courseWhen(c);
    b.appendChild(t); b.appendChild(d);
    b.addEventListener("click", function () { showCourse(c); });
    li.appendChild(b);
    return li;
  }

  function listCourses(list, msg) {
    showMessage(msg, false);
    showItems(list.map(function (c) {
      return { label: c.title, sub: c.id + " · " + c.professors.join(", ") + " · " + courseWhen(c),
               onClick: function () { $("search-input").value = c.title; showCourse(c); } };
    }));
  }

  function listProfessors(list, msg) {
    showMessage(msg, false);
    showItems(list.map(function (p) {
      return { label: p.name, sub: profSub(p),
               onClick: function () { $("search-input").value = p.name; showProfessor(p.name); } };
    }));
  }

  // Course list panel (by major and year)
  var cfYear = "";
  function renderCourseList() {
    if (!C || !CD) { $("tabbtn-courses").hidden = true; return; }
    var ul = $("course-list");
    ul.innerHTML = "";
    var list = C.coursesFor(CD, $("cf-major").value, cfYear);
    var lastYear = null;
    list.forEach(function (c) {
      if (c.year !== lastYear) {
        var h = document.createElement("li");
        h.className = "group-head"; h.setAttribute("role", "presentation");
        h.textContent = c.year === "ALL" ? "All years" : "Year " + c.year;
        ul.appendChild(h);
        lastYear = c.year;
      }
      ul.appendChild(courseRow(c));
    });
  }
  $("cf-major").addEventListener("change", function () { save("major", $("cf-major").value); renderCourseList(); });
  $("cf-years").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    cfYear = b.getAttribute("data-year");
    Array.prototype.forEach.call($("cf-years").querySelectorAll("button"), function (x) { x.classList.toggle("on", x === b); });
    renderCourseList();
  });

  // ---------- Walking directions: my location ----------
  var lastRoute = null;
  // "Avoid stairs" (remembered on this phone): step-free ways for wheelchairs, luggage, bikes.
  function routeOpts() { return { avoidSteps: $("avoid-stairs").checked }; }
  $("avoid-stairs").checked = load("avoidStairs", false) === true;
  $("avoid-stairs").addEventListener("change", function () {
    save("avoidStairs", $("avoid-stairs").checked);
    if (indoor.loc && !$("indoor").hidden && !indoor.picked) openIndoor(indoor.b, indoor.loc);
    if (lastRoute && !$("route-info").hidden && !nav) $("show-route").click();
  });
  function setRouteInfo(text, isError, ok) {
    var r = $("route-info");
    r.textContent = text;
    r.className = "route-info" + (isError ? " error" : ok ? " ok" : "");
    if (!text || isError) { $("route-steps").hidden = true; $("walk-actions").hidden = true; }
  }

  // "From" list: my location, then every other place by map number.
  function fillRouteFrom(dest) {
    var sel = $("route-from"), keep = sel.value || "me";
    sel.innerHTML = "";
    var me = document.createElement("option"); me.value = "me"; me.textContent = "📍 My location"; sel.appendChild(me);
    BUILDINGS.filter(function (b) { return hasLocation(b) && b !== dest; })
      .sort(function (a, z) { return (a.mapNo || 99) - (z.mapNo || 99); })
      .forEach(function (b) {
        var o = document.createElement("option");
        o.value = b.id; o.textContent = (b.mapNo ? b.mapNo + " · " : "") + (b.shortEn || b.nameEn);
        sel.appendChild(o);
      });
    sel.value = byId(keep) && keep !== dest.id ? keep : "me";
  }

  var DIR_WORDS = { "north": "north", "north-east": "north-east", "east": "east", "south-east": "south-east",
                    "south": "south", "south-west": "south-west", "west": "west", "north-west": "north-west" };

  function showRoute(from, dest, startIsMe, startName) {
    var R = window.InhaRoute;
    var P = window.INHA_PATHS || { nodes: [], edges: [] };
    var route = R.routeBetween(from, dest, P, routeOpts());
    lastRoute = route;
    map.drawRoute(route, startIsMe);
    $("walk-actions").hidden = false;
    var mins = S.walkingMinutes(route.meters);
    var hasPaths = !!((P.pts && P.pts.length) || (P.nodes && P.nodes.length));
    if (route.viaPaths) {
      var stairs = route.avoidSteps
        ? (route.stairs ? " No step-free way was found: this route has stairs." : " No stairs on this route.")
        : (route.stairs ? " Includes stairs." : "");
      setRouteInfo(S.formatDistance(route.meters) + " · about " + mins + " min walk along walkways and streets." + stairs, false, true);
    } else if (route.short) {
      setRouteInfo("About " + S.formatDistance(route.meters) + " · " + mins + " min. It is close: walk straight across " +
        "(no mapped walkway joins these two places).", false, true);
    } else {
      setRouteInfo("About " + S.formatDistance(route.meters) + " · " + mins + " min (straight line). " +
        (hasPaths ? "No mapped walkway reaches this start point, so follow the paths you see."
                  : "Walkways have not been added to the app yet, so follow the paths you see."), false, true);
    }
    $("route-credit").hidden = !(route.viaPaths && P.source);
    var ol = $("route-steps");
    ol.innerHTML = "";
    // Long routes: keep the first steps, then say how far is left.
    var steps = route.steps, MAX = 8;
    steps.slice(0, MAX).forEach(function (st, i) {
      var li = document.createElement("li");
      li.textContent = (i === 0 ? "From " + startName + ", head " : "Then ") + DIR_WORDS[st.dir] +
        (st.name ? " on " + st.name : "") + " for about " + (Math.round(st.meters / 10) * 10 || st.meters) + "\u00a0m";
      ol.appendChild(li);
    });
    if (steps.length > MAX) {
      var rest = steps.slice(MAX).reduce(function (m, st) { return m + st.meters; }, 0);
      var more = document.createElement("li");
      more.textContent = "Follow the blue line for the last " + S.formatDistance(rest);
      ol.appendChild(more);
    }
    var end = document.createElement("li");
    end.textContent = "Arrive at " + dest.nameEn;
    ol.appendChild(end);
    ol.hidden = false;
  }

  $("show-route").addEventListener("click", function () {
    var dest = current;
    if (!dest || !hasLocation(dest)) return;
    var fromVal = $("route-from").value;
    if (fromVal !== "me") {
      var start = byId(fromVal);
      showRoute(start, dest, false, start.shortEn || start.nameEn);
      return;
    }
    if (!navigator.geolocation) { setRouteInfo("This browser cannot share your location. Choose a building in “From”.", true); return; }
    if (!window.isSecureContext && location.protocol !== "file:") {
      setRouteInfo("Location needs the online (https) version of the app. Choose a building in “From”.", true); return;
    }
    setRouteInfo("Finding your location…", false);
    // Your position is used only on this phone to draw the route; it is never sent anywhere.
    navigator.geolocation.getCurrentPosition(function (pos) {
      var me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      var P = window.INHA_PATHS || {};
      var near = P.bounds ? window.InhaRoute.covers(P, me) : S.distanceMeters(me, dest) <= 3000;
      if (!near) {
        setRouteInfo("You are " + S.formatDistance(S.distanceMeters(me, dest)) +
          " from campus, outside the area the app has walkways for. Use Kakao Map or Google Maps below (they include buses and the subway).", false);
        return;
      }
      showRoute(me, dest, true, "your location");
    }, function (err) {
      setRouteInfo(err && err.code === 1
        ? "Location permission was denied. Choose a building in “From” instead."
        : "Could not get your location. Try again outdoors, or choose a building in “From”.", true);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  });

  // ---------- Start walking: live position, turn-by-turn and voice ----------
  // Uses the phone's GPS (watchPosition) while walking. The position stays on the phone.
  var N = window.InhaNav, nav = null;
  var voiceOn = load("voice", true) !== false;
  var ARROWS = { "straight": "↑", "slight left": "↖", "left": "←", "sharp left": "↙",
                 "slight right": "↗", "right": "→", "sharp right": "↘", "u-turn": "↶" };

  function canSpeak() { return typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined"; }
  function speak(text, urgent) {
    if (!text) return;
    if (nav) nav.spoken.push(text); // read by e2e tests
    if (!voiceOn || !canSpeak()) return;
    try {
      if (urgent) speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US"; u.rate = 1;
      speechSynthesis.speak(u);
    } catch (e) { /* no voice on this device */ }
  }
  function renderVoice() {
    var b = $("nav-voice");
    b.textContent = voiceOn ? "🔊" : "🔇";
    b.setAttribute("aria-pressed", voiceOn ? "true" : "false");
    b.setAttribute("aria-label", voiceOn ? "Voice guidance on" : "Voice guidance off");
    b.hidden = !canSpeak();
  }
  $("nav-voice").addEventListener("click", function () {
    voiceOn = !voiceOn; save("voice", voiceOn); renderVoice();
    if (!voiceOn && canSpeak()) speechSynthesis.cancel();
    else if (nav && nav.lastG) speak(N.sentence(nav.lastG, nav.dest.nameEn), true);
  });

  function clockIn(min) {
    var d = new Date(Date.now() + min * 60000);
    return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
  }

  function beginWalk(route, dest, demo) {
    stopWalk(true);
    nav = { route: route, dest: dest, demo: demo, hint: 0, off: 0, follow: true, voice: {}, spoken: [],
            watch: null, timer: null, last: null, wake: null, lastG: null };
    window.__inhaNav = nav; // read by e2e tests
    lastRoute = route;
    map.drawRoute(route, true);
    document.body.classList.add("navigating");
    $("nav").hidden = false; $("nav").classList.remove("arrived"); $("nav-rooms").hidden = true;
    $("nav-stop").textContent = "End";
    $("nav-center").hidden = true;
    renderVoice();
    setTimeout(function () {
      if (map.refresh) map.refresh();
      var w = $("map-wrap");
      if (w.scrollIntoView) w.scrollIntoView({ block: "start" });
    }, 50);
    keepAwake();
    speak(demo ? "Preview of the walk to " + dest.nameEn + "." : "Starting the walk to " + dest.nameEn + ".", true);
  }

  function keepAwake() {
    if (!nav || !navigator.wakeLock || !navigator.wakeLock.request) return;
    navigator.wakeLock.request("screen").then(function (l) { if (nav) nav.wake = l; else l.release(); }).catch(function () {});
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && nav && !nav.done) keepAwake(); });

  function onWalkPosition(lat, lng, acc, heading) {
    if (!nav || nav.done) return;
    var pos = [lat, lng];
    if (heading == null && nav.last && N.dist(nav.last, pos) > 3) heading = N.bearing(nav.last, pos);
    if (heading == null) heading = nav.heading;
    if (!nav.last || N.dist(nav.last, pos) > 3) nav.last = pos;
    nav.heading = heading;
    var g = N.guidance(nav.route, pos, nav.hint);
    nav.hint = g.seg; nav.lastG = g;

    if (g.offRoute) {
      nav.off++;
      if (nav.off >= 2 && !nav.demo) { // two fixes in a row away from the line: new route from here
        var R = window.InhaRoute, P = window.INHA_PATHS || { nodes: [], edges: [] };
        nav.route = R.routeBetween({ lat: lat, lng: lng }, nav.dest, P, routeOpts());
        nav.hint = 0; nav.off = 0; nav.voice = { started: true };
        lastRoute = nav.route;
        map.drawRoute(nav.route, true);
        speak("Rerouting.", true);
        g = N.guidance(nav.route, pos, 0); nav.lastG = g;
      }
    } else nav.off = 0;

    if (g.arrived) { arrive(); return; }
    var remaining = [g.point].concat(nav.route.points.slice(g.seg + 1));
    map.navUpdate(remaining, pos, acc, heading, nav.follow);

    var mins = S.walkingMinutes(g.remaining);
    $("nav-arrow").textContent = g.last ? "↑" : (ARROWS[g.turn] || "↑");
    $("nav-dist").textContent = S.formatDistance(g.toTurn);
    $("nav-now").textContent = (g.offRoute ? "Off the route · " : "") + "Head " + g.dir + (g.name ? " on " + g.name : "");
    $("nav-then").textContent = N.sentence(g, nav.dest.nameEn);
    $("nav-left").textContent = S.formatDistance(g.remaining) + " · " + mins + " min · arrive " + clockIn(mins);
    speak(N.speechFor(g, nav.voice, nav.dest.nameEn), false);
  }

  function arrive() {
    nav.done = true;
    stopTracking();
    map.navUpdate([nav.route.points[nav.route.points.length - 1]], nav.last || nav.route.points[nav.route.points.length - 1], 5, null, nav.follow);
    $("nav").classList.add("arrived");
    $("nav-arrow").textContent = "✓";
    $("nav-dist").textContent = "You have arrived";
    $("nav-now").textContent = nav.dest.nameEn;
    $("nav-left").textContent = "";
    $("nav-stop").textContent = "Done";
    $("nav-center").hidden = true;
    var said = N.speechFor({ arrived: true }, nav.voice, nav.dest.nameEn);
    var more = showRoomsOnArrival(nav.dest);
    $("nav-then").textContent = more.text;
    $("nav-rooms").textContent = more.button;
    $("nav-rooms").hidden = !more.button;
    speak(said + (more.say ? " " + more.say : ""), true);
  }

  // After arriving: open the way to the chosen room on the floor map, or the building's rooms.
  function showRoomsOnArrival(b) {
    if (current !== b) return { text: "", button: "", say: "" };
    var goal = roomGoal && roomGoal.bid === b.id ? roomGoal.room : null;
    var loc = goal && IN && ID ? IN.locate(ID, b.id, goal) : null;
    if (loc) {
      openIndoor(b, loc, true);
      if (S.hasDirectory(b)) openDirectory(loc.room, true);
      var fl = "the " + IN.ordinal(loc.floor) + " floor";
      return { text: areaLabel(b, loc.room) + " is on " + fl + ". The way from the stairs is below.",
               button: "Way to " + loc.room, say: areaLabel(b, loc.room) + " is on " + fl + "." };
    }
    if (S.hasDirectory(b)) {
      openDirectory(goal || "", true);
      return { text: goal ? "Room " + goal + " in the room list below." : "The rooms of this building are listed below.",
               button: goal ? "Show room " + goal : "Show rooms", say: "" };
    }
    return { text: "", button: "", say: "" };
  }

  $("nav-rooms").addEventListener("click", function () {
    stopWalk(true);
    setTimeout(function () {
      if (!$("indoor").hidden) scrollToEl($("indoor"));
      else if (!$("directory").hidden) scrollToEl($("directory"));
    }, 80);
  });

  function stopTracking() {
    if (!nav) return;
    if (nav.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(nav.watch);
    if (nav.timer) clearInterval(nav.timer);
    nav.watch = nav.timer = null;
    if (nav.wake) { try { nav.wake.release(); } catch (e) {} nav.wake = null; }
  }

  function stopWalk(quiet) {
    if (!nav) return;
    stopTracking();
    if (canSpeak() && !quiet) { try { speechSynthesis.cancel(); } catch (e) {} }
    nav = null;
    $("nav").hidden = true;
    document.body.classList.remove("navigating");
    map.clearMe();
    setTimeout(function () { if (map.refresh) map.refresh(); }, 50);
  }
  $("nav-stop").addEventListener("click", function () { stopWalk(); });
  $("nav-center").addEventListener("click", function () {
    if (!nav) return;
    nav.follow = true; $("nav-center").hidden = true;
    if (nav.last) onWalkPosition(nav.last[0], nav.last[1], null, nav.heading);
  });
  map.onUserMove(function () { if (nav && !nav.done) { nav.follow = false; $("nav-center").hidden = false; } });

  // Real walk: route from where the phone is now, then follow the GPS.
  $("walk-start").addEventListener("click", function () {
    var dest = current;
    if (!dest || !hasLocation(dest)) return;
    // iPhone only lets a page speak after a tap: say something right away, inside this tap.
    if (voiceOn && canSpeak()) { try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch (e) {} }
    whereAmI(function (me) {
      var R = window.InhaRoute, P = window.INHA_PATHS || { nodes: [], edges: [] };
      beginWalk(R.routeBetween(me, dest, P, routeOpts()), dest, false);
      nav.watch = navigator.geolocation.watchPosition(function (pos) {
        var c = pos.coords;
        onWalkPosition(c.latitude, c.longitude, c.accuracy,
          typeof c.heading === "number" && !isNaN(c.heading) && c.speed > 0.5 ? c.heading : null);
      }, function (err) {
        if (nav && err && err.code === 1) { setRouteInfo("Location permission was denied, so the walk stopped.", true); stopWalk(); }
      }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
      onWalkPosition(me.lat, me.lng, me.acc, null);
    });
  });

  // Preview: a dot walks the shown route at about 8× walking speed (for demos indoors).
  $("walk-demo").addEventListener("click", function () {
    if (!lastRoute || !current) return;
    if (voiceOn && canSpeak()) { try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch (e) {} }
    beginWalk(lastRoute, current, true);
    var pts = lastRoute.points, cum = [0];
    for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + N.dist(pts[i - 1], pts[i]));
    var d = 0, STEP = 6, n = nav;
    function tick() {
      if (nav !== n || n.done) return;
      d = Math.min(d + STEP, cum[cum.length - 1]);
      var k = 1; while (k < cum.length - 1 && cum[k] < d) k++;
      var f = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
      var p = [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f];
      onWalkPosition(p[0], p[1], 6, N.bearing(pts[k - 1], pts[k]));
    }
    tick();
    nav.timer = setInterval(tick, window.__inhaDemoMs || 500);
  });

  // The phone's position once, with the same checks as "Show route".
  function whereAmI(done) {
    if (!navigator.geolocation) { setRouteInfo("This browser cannot share your location.", true); return; }
    if (!window.isSecureContext && location.protocol !== "file:") {
      setRouteInfo("Walking with your location needs the online (https) version of the app. Try “Preview the walk”.", true); return;
    }
    setRouteInfo("Finding your location…", false);
    navigator.geolocation.getCurrentPosition(function (pos) {
      var me = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      var P = window.INHA_PATHS || {};
      var near = P.bounds ? window.InhaRoute.covers(P, me) : S.distanceMeters(me, current) <= 3000;
      if (!near) {
        setRouteInfo("You are " + S.formatDistance(S.distanceMeters(me, current)) +
          " from campus, outside the area the app has walkways for. Use Kakao Map or Google Maps below (they include buses and the subway).", false);
        return;
      }
      setRouteInfo("Walking to " + current.nameEn + " with live guidance.", false, true);
      done(me);
    }, function (err) {
      setRouteInfo(err && err.code === 1
        ? "Location permission was denied. Allow location for this site to walk with the app, or try “Preview the walk”."
        : "Could not get your location. Try again outdoors.", true);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  }

  // ---------- Saved and recent places ----------
  var saved = (load("saved", []) || []).filter(byId);
  var recent = (load("recent", []) || []).filter(byId);

  function updateStar() {
    var on = !!current && saved.indexOf(current.id) >= 0;
    var btn = $("save-btn");
    btn.textContent = on ? "★ Saved" : "☆ Save";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("on", on);
  }

  $("save-btn").addEventListener("click", function () {
    if (!current) return;
    saved = S.toggleSaved(saved, current.id); save("saved", saved);
    updateStar(); renderQuick();
  });

  function chip(b) {
    var c = document.createElement("button");
    c.type = "button"; c.className = "chip chip-bldg";
    c.appendChild(signEl(b, "sign-xs"));
    c.appendChild(document.createTextNode(b.shortEn || b.nameEn));
    c.setAttribute("data-id", b.id);
    c.addEventListener("click", function () { $("search-input").value = b.nameEn; selectBuilding(b); });
    return c;
  }

  // Places most international students need, offered before anything is saved or searched.
  var POPULAR = ["LIB", "B7", "B60", "B6", "CCE"];
  function renderQuick() {
    var sv = saved.map(byId).filter(Boolean);
    var rc = recent.filter(function (id) { return saved.indexOf(id) < 0; }).map(byId).filter(Boolean).slice(0, 4);
    var shown = sv.concat(rc).map(function (b) { return b.id; });
    var pp = POPULAR.filter(function (id) { return shown.indexOf(id) < 0; }).map(byId).filter(Boolean);
    var sc = $("saved-chips"), rcEl = $("recent-chips"), pc = $("popular-chips");
    sc.innerHTML = ""; rcEl.innerHTML = ""; pc.innerHTML = "";
    sv.forEach(function (b) { sc.appendChild(chip(b)); });
    rc.forEach(function (b) { rcEl.appendChild(chip(b)); });
    pp.forEach(function (b) { pc.appendChild(chip(b)); });
    $("saved-row").hidden = sv.length === 0;
    $("recent-row").hidden = rc.length === 0;
    $("popular-row").hidden = pp.length === 0;
    $("quick").hidden = sv.length === 0 && rc.length === 0 && pp.length === 0;
  }

  // ---------- My classes ----------
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var classes = load("classes", []) || [];

  // Course box: suggestions while typing; choosing one fills in the day, times and room.
  var cName = $("c-name"), cSug = $("c-suggest"), cItems = [], cActive = -1, cBlur = null;
  var picked = null; // { course, entries } while the form holds a chosen course's times

  function renderClassSuggest() {
    var q = cName.value;
    cItems = []; cActive = -1;
    if (!C || !CD || q.trim().length < 2) { hideClassSuggest(); return; }
    cItems = C.searchCourses(q, CD, 6).map(function (x) { return x.course; });
    if (!cItems.length) { hideClassSuggest(); return; }
    cSug.innerHTML = cItems.map(function (c, i) {
      var when = courseWhen(c);
      return '<li id="csug-' + i + '" class="opt course" role="option" aria-selected="false" data-i="' + i + '">' +
        '<span class="no">📘</span><span class="txt"><span class="en">' + highlight(c.title, q) + '</span>' +
        '<span class="sub">' + escapeHtml(c.id) + " · " + escapeHtml(c.professors.join(", ")) + (when ? " · " + escapeHtml(when) : "") + "</span></span></li>";
    }).join("");
    cSug.hidden = false;
    cName.setAttribute("aria-expanded", "true");
  }

  function hideClassSuggest() {
    cSug.hidden = true; cSug.innerHTML = ""; cItems = []; cActive = -1;
    cName.setAttribute("aria-expanded", "false");
    cName.removeAttribute("aria-activedescendant");
  }

  function setClassActive(i) {
    var opts = cSug.querySelectorAll(".opt");
    if (!opts.length) return;
    cActive = (i + opts.length) % opts.length;
    for (var k = 0; k < opts.length; k++) {
      opts[k].classList.toggle("active", k === cActive);
      opts[k].setAttribute("aria-selected", k === cActive ? "true" : "false");
    }
    cName.setAttribute("aria-activedescendant", "csug-" + cActive);
    if (opts[cActive].scrollIntoView) opts[cActive].scrollIntoView({ block: "nearest" });
  }

  function slotText(b) {
    var bld = byId(b.buildingId);
    return C.DAY_NAMES[b.dayIdx] + " " + b.start + "–" + b.end + " · " +
      (b.label || (bld ? (bld.shortEn || bld.nameEn) : b.roomCode)) + (b.wing ? " · " + b.wing : "") +
      " · Room " + b.room + " (" + b.roomCode + ")";
  }

  function pickClassCourse(c) {
    hideClassSuggest();
    $("class-error").hidden = true; $("class-ok").hidden = true;
    var entries = C.toClasses(c, CD), t = C.parseTime(c.time, CD);
    cName.value = c.code + " " + c.title;
    var box = $("c-picked");
    box.innerHTML = "";
    var head = document.createElement("div"); head.className = "head";
    var title = document.createElement("b"); title.textContent = c.id + " · " + c.professors.join(", ");
    var clear = document.createElement("button"); clear.type = "button"; clear.className = "clear"; clear.textContent = "Clear";
    clear.addEventListener("click", function () { cName.value = ""; $("c-place").value = ""; unpickClassCourse(); cName.focus(); });
    head.appendChild(title); head.appendChild(clear); box.appendChild(head);
    if (!entries.length) {
      picked = null;
      var w = document.createElement("p"); w.className = "warn";
      w.textContent = t.online ? "This course is online, so it has no classroom or class times to add."
                               : "No class times are listed for this course. Fill in the day, time and room yourself.";
      box.appendChild(w);
      box.hidden = false;
      $("class-submit").textContent = "Add class";
      return;
    }
    // Fill the form with the first meeting; all meetings are added together.
    var first = entries[0];
    $("c-day").value = String(first.day);
    $("c-start").value = first.start;
    $("c-end").value = first.end;
    $("c-place").value = first.place;
    picked = { course: c, entries: entries };
    var ul = document.createElement("ul");
    t.blocks.forEach(function (b) {
      var li = document.createElement("li"); li.textContent = slotText(b); ul.appendChild(li);
    });
    box.appendChild(ul);
    if (inClasses(c)) {
      var p = document.createElement("p"); p.className = "warn"; p.textContent = "This course is already in My classes.";
      box.appendChild(p);
    }
    box.hidden = false;
    $("class-submit").textContent = entries.length > 1 ? "Add all " + entries.length + " class times" : "Add class";
  }

  function unpickClassCourse() {
    picked = null;
    $("c-picked").hidden = true; $("c-picked").innerHTML = "";
    $("class-submit").textContent = "Add class";
  }

  cName.addEventListener("input", function () {
    clearTimeout(cBlur);
    if (picked || !$("c-picked").hidden) unpickClassCourse();
    $("class-ok").hidden = true;
    renderClassSuggest();
  });
  cName.addEventListener("focus", function () { if (!picked && cName.value.trim()) renderClassSuggest(); });
  cName.addEventListener("keydown", function (e) {
    if (cSug.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setClassActive(cActive + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setClassActive(cActive - 1); }
    else if (e.key === "Enter" && cActive >= 0) { e.preventDefault(); pickClassCourse(cItems[cActive]); }
    else if (e.key === "Escape") { hideClassSuggest(); }
  });
  cSug.addEventListener("mousedown", function (e) {
    var li = e.target.closest ? e.target.closest(".opt") : null;
    if (!li) return;
    e.preventDefault();
    pickClassCourse(cItems[parseInt(li.getAttribute("data-i"), 10)]);
  });
  cName.addEventListener("blur", function () {
    clearTimeout(cBlur);
    cBlur = setTimeout(function () { if (document.activeElement !== cName) hideClassSuggest(); }, 150);
  });
  // Changing the day, time or room by hand turns the form back into a single, hand-made class.
  ["c-day", "c-start", "c-end", "c-place"].forEach(function (id) {
    $(id).addEventListener("change", function () {
      if (!picked) return;
      var f = picked.entries[0];
      if ($("c-day").value !== String(f.day) || $("c-start").value !== f.start ||
          $("c-end").value !== f.end || $("c-place").value.trim() !== f.place) unpickClassCourse();
    });
  });

  $("class-form").addEventListener("submit", function (e) {
    e.preventDefault();
    hideClassSuggest();
    var ok = $("class-ok");
    if (picked) {
      var pc = picked.course;
      var freshP = picked.entries.filter(function (e) {
        return !classes.some(function (k) { return k.courseId === pc.id && k.day === e.day && k.start === e.start; });
      });
      var wP = clashWarning(freshP);
      if (wP) { showClash(wP); return; }
      $("class-error").className = "message error";
      var n = addCourseToClasses(pc);
      $("class-error").hidden = true;
      ok.textContent = n ? "Added " + pc.title + ": " + picked.entries.map(function (x) { return DAYS[x.day] + " " + x.start; }).join(", ") + "."
                         : pc.title + " is already in My classes.";
      ok.hidden = false;
      cName.value = ""; $("c-place").value = "";
      unpickClassCourse();
      return;
    }
    var c = {
      id: newClassId(),
      name: $("c-name").value.trim(),
      day: parseInt($("c-day").value, 10),
      start: $("c-start").value,
      end: $("c-end").value,
      place: $("c-place").value.trim()
    };
    var err = $("class-error");
    err.className = "message error";
    ok.hidden = true;
    if (!c.name || !c.place || S.minutesOf(c.start) === null) { err.textContent = "Fill in the course, time and room."; err.hidden = false; return; }
    if (S.minutesOf(c.end) !== null && S.minutesOf(c.end) <= S.minutesOf(c.start)) { err.textContent = "The end time must be after the start time."; err.hidden = false; return; }
    if (!placeTarget(c.place)) { err.textContent = "We could not find “" + c.place + "”. Use a building name and room, e.g. 60주년기념관 302."; err.hidden = false; return; }
    var w = clashWarning([c]);
    if (w) { showClash(w); return; }
    err.hidden = true;
    classes.push(c); save("classes", classes);
    $("c-name").value = ""; $("c-place").value = "";
    ok.textContent = "Added " + c.name + ": " + DAYS[c.day] + " " + c.start + "."; ok.hidden = false;
    $("class-submit").textContent = "Add class";
    renderClasses();
  });

  function showClash(text) {
    var err = $("class-error");
    err.textContent = text + " Tap “Add anyway” if you still want it.";
    err.className = "message warn"; err.hidden = false;
    $("class-ok").hidden = true;
    $("class-submit").textContent = "Add anyway";
  }
  // Editing the form after a clash warning asks again.
  ["c-day", "c-start", "c-end"].forEach(function (id) {
    $(id).addEventListener("change", function () { if (clashConfirmed) { clashConfirmed = null; $("class-error").hidden = true; $("class-submit").textContent = picked ? $("class-submit").textContent : "Add class"; } });
  });

  // A class's place can be "building room" or just a building.
  function placeTarget(text) {
    var line = S.parseScheduleLine(text, BUILDINGS);
    if (line) return line;
    var r = S.searchBuildings(text, BUILDINGS);
    return r.status === "found" ? { building: r.matches[0], room: null } : null;
  }

  function goToClass(c) {
    var t = placeTarget(c.place);
    if (!t) return;
    $("search-input").value = c.place;
    if (t.room) openRoom(t.building, t.room); else selectBuilding(t.building);
  }

  // My week: classes grouped by day, Monday first, today marked.
  // Header: the next class, one tap from the way there (room and floor map).
  var RM = window.InhaReminders;
  var DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var nextCls = null;
  function updateNextClass() {
    var btn = $("hdr-next");
    if (!btn || !RM) return;
    var now = new Date(), best = null, when;
    var during = LIFE ? LIFE.classNow(classes, now) : null;
    if (during) {
      best = { c: during.cls };
      when = "Now in class, until " + during.cls.end + " (" + during.left + " min left)";
    } else {
      classes.forEach(function (c) {
        var d = RM.nextStart(c, now);
        if (d && (!best || d < best.d)) best = { c: c, d: d };
      });
    }
    nextCls = best && best.c;
    if (!best) { btn.hidden = true; return; }
    btn.classList.toggle("now", !!during);
    if (!during) {
      var mins = Math.round((best.d - now) / 60000);
      var hhmm = (best.d.getHours() < 10 ? "0" : "") + best.d.getHours() + ":" + (best.d.getMinutes() < 10 ? "0" : "") + best.d.getMinutes();
      var tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      when = mins <= 60 ? "Next class in " + Math.max(1, mins) + " min"
        : best.d.toDateString() === now.toDateString() ? "Next class today at " + hhmm
        : best.d.toDateString() === tomorrow.toDateString() ? "Next class tomorrow at " + hhmm
        : "Next class " + DAY_SHORT[best.d.getDay()] + " at " + hhmm;
    }
    var t = best.c.place ? placeTarget(best.c.place) : null;
    $("nc-when").textContent = when;
    $("nc-name").textContent = best.c.name;
    $("nc-room").textContent = best.c.place || "";
    $("nc-sign").textContent = t ? (t.building.sign || "") : "";
    $("nc-sign").hidden = !t;
    btn.setAttribute("aria-label", when + ": " + best.c.name + (best.c.place ? ", " + best.c.place + ". Show the way" : ""));
    btn.hidden = false;
  }
  $("hdr-next").addEventListener("click", function () { if (nextCls) goToClass(nextCls); });
  setInterval(updateNextClass, 60000);

  function renderClasses() {
    updateNextClass();
    var ul = $("class-list");
    ul.innerHTML = "";
    var today = new Date().getDay(), lastDay = null;
    var clashing = TT ? TT.clashIds(classes) : {};
    S.sortClasses(classes).forEach(function (c) {
      if (c.day !== lastDay) {
        var h = document.createElement("li");
        h.className = "day" + (c.day === today ? " today" : "");
        h.textContent = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][c.day];
        if (c.day === today) { var t = document.createElement("span"); t.className = "today-tag"; t.textContent = "Today"; h.appendChild(t); }
        ul.appendChild(h);
        lastDay = c.day;
      }
      var li = document.createElement("li"); li.className = "cls";
      var go = document.createElement("button");
      go.type = "button"; go.className = "class-go";
      var when = document.createElement("span"); when.className = "when";
      when.textContent = c.start + "–" + c.end;
      var what = document.createElement("span"); what.className = "what";
      what.textContent = c.name;
      var where = document.createElement("span"); where.className = "where";
      where.textContent = placeLabel(c.place);
      go.appendChild(when); go.appendChild(what); go.appendChild(where);
      if (clashing[c.id]) {
        var cl = document.createElement("span"); cl.className = "clash-tag"; cl.textContent = "Time clash";
        what.appendChild(document.createTextNode(" ")); what.appendChild(cl);
      }
      go.setAttribute("aria-label", DAYS[c.day] + " " + c.start + ", " + c.name + ", " + where.textContent +
        (clashing[c.id] ? ", time clash" : "") + ". Show on the map");
      go.addEventListener("click", function () { goToClass(c); });
      var del = document.createElement("button");
      del.type = "button"; del.className = "class-del"; del.setAttribute("aria-label", "Delete " + c.name + " on " + DAYS[c.day]);
      del.textContent = "✕";
      del.addEventListener("click", function () {
        classes = classes.filter(function (x) { return x.id !== c.id; }); save("classes", classes); renderClasses();
      });
      li.appendChild(go); li.appendChild(del);
      ul.appendChild(li);
    });
    $("week-empty").hidden = classes.length > 0;
    $("share-btn").hidden = !classes.length;
    if (!classes.length) $("share-panel").hidden = true;
    renderGrid(clashing);
    if (!$("share-panel").hidden) renderShare();
    renderFriends();
    $("week-sub").textContent = classes.length ? classes.length + " class" + (classes.length > 1 ? "es" : "") + " a week · tap one to see the room" : "Your classes, Monday to Sunday";
    renderNextClass();
    renderReminderStatus();
    if (typeof renderDeadlines === "function" && $("dl-list")) { renderDeadlines(); renderAttendance(); }
  }

  // ---------- Grid view of the week ----------
  var weekView = load("weekView", "list") === "grid" ? "grid" : "list";
  function setWeekView(v) {
    weekView = v; save("weekView", v);
    $("view-list").classList.toggle("on", v === "list"); $("view-list").setAttribute("aria-pressed", v === "list");
    $("view-grid").classList.toggle("on", v === "grid"); $("view-grid").setAttribute("aria-pressed", v === "grid");
    renderClasses();
  }
  $("view-list").addEventListener("click", function () { setWeekView("list"); });
  $("view-grid").addEventListener("click", function () { setWeekView("grid"); });

  function renderGrid(clashing) {
    var box = $("week-grid");
    $("class-list").hidden = weekView === "grid";
    box.hidden = weekView !== "grid" || !classes.length;
    if (box.hidden) { box.innerHTML = ""; return; }
    var HOUR = 44; // px per hour
    var range = TT.gridRange(classes), hours = (range.to - range.from) / 60;
    var days = [1, 2, 3, 4, 5];
    if (classes.some(function (c) { return c.day === 6; })) days.push(6);
    if (classes.some(function (c) { return c.day === 0; })) days.push(0);
    var today = new Date().getDay(), nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    box.innerHTML = "";
    var grid = document.createElement("div"); grid.className = "wgrid";
    grid.style.gridTemplateColumns = "34px repeat(" + days.length + ", minmax(0, 1fr))";
    // header row
    grid.appendChild(document.createElement("div"));
    days.forEach(function (d) {
      var h = document.createElement("div"); h.className = "wg-day" + (d === today ? " today" : "");
      h.textContent = DAYS[d]; grid.appendChild(h);
    });
    // time column
    var times = document.createElement("div"); times.className = "wg-times"; times.style.height = hours * HOUR + "px";
    for (var k = 0; k <= hours; k++) {
      var t = document.createElement("span"); t.style.top = k * HOUR + "px";
      t.textContent = String(range.from / 60 + k); times.appendChild(t);
    }
    grid.appendChild(times);
    days.forEach(function (d) {
      var col = document.createElement("div"); col.className = "wg-col" + (d === today ? " today" : "");
      col.style.height = hours * HOUR + "px"; col.style.backgroundSize = "100% " + HOUR + "px";
      TT.lanes(classes.filter(function (c) { return c.day === d; })).forEach(function (it) {
        var c = it.cls, s0 = TT.min(c.start), e0 = TT.min(c.end);
        var b = document.createElement("button"); b.type = "button";
        b.className = "wg-cls" + (clashing[c.id] ? " clash" : "");
        b.style.top = ((s0 - range.from) / 60 * HOUR) + "px";
        b.style.height = Math.max(18, (e0 - s0) / 60 * HOUR - 2) + "px";
        b.style.left = (it.lane / it.lanes * 100) + "%";
        b.style.width = "calc(" + (100 / it.lanes) + "% - 2px)";
        var n = document.createElement("b"); n.textContent = c.name.replace(/^[A-Z]{3}\d{4}\s+/, "");
        var r = document.createElement("span"); r.textContent = c.place;
        b.appendChild(n); b.appendChild(r);
        b.setAttribute("aria-label", DAYS[c.day] + " " + c.start + "–" + c.end + ", " + c.name + ", " + c.place + (clashing[c.id] ? ", time clash" : ""));
        b.addEventListener("click", function () { goToClass(c); });
        col.appendChild(b);
      });
      if (d === today && nowMin > range.from && nowMin < range.to) {
        var line = document.createElement("i"); line.className = "wg-now"; line.style.top = ((nowMin - range.from) / 60 * HOUR) + "px";
        col.appendChild(line);
      }
      grid.appendChild(col);
    });
    box.appendChild(grid);
  }

  // ---------- Share my timetable (link + QR) ----------
  function shareUrl() {
    var base = location.href.split("#")[0];
    return base + "#t=" + TT.encodeShare(classes);
  }
  function renderShare() {
    var url = shareUrl();
    $("share-link").value = url;
    $("share-native").hidden = !navigator.share;
    var qr = $("share-qr");
    qr.innerHTML = "";
    loadQr(function (ok) {
      $("share-qr-note").hidden = ok;
      if (!ok) return;
      try { new window.QRCode(qr, { text: url, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.L }); }
      catch (e) { $("share-qr-note").hidden = false; $("share-qr-note").textContent = "This timetable is too long for a QR code; send the link instead."; }
    });
  }
  var qrState = null, qrWaiters = [];
  function loadQr(cb) {
    if (window.QRCode) return cb(true);
    if (qrState === "failed") return cb(false);
    qrWaiters.push(cb);
    if (qrState === "loading") return;
    qrState = "loading";
    var sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    sc.integrity = "sha384-3zSEDfvllQohrq0PHL1fOXJuC/jSOO34H46t6UQfobFOmxE5BpjjaIJY5F2/bMnU"; sc.crossOrigin = "anonymous";
    sc.onload = function () { qrState = window.QRCode ? "ok" : "failed"; qrWaiters.splice(0).forEach(function (f) { f(!!window.QRCode); }); };
    sc.onerror = function () { qrState = "failed"; qrWaiters.splice(0).forEach(function (f) { f(false); }); };
    document.head.appendChild(sc);
  }
  $("share-btn").addEventListener("click", function () {
    var p = $("share-panel"); p.hidden = !p.hidden;
    if (!p.hidden) { renderShare(); scrollToEl(p); }
  });
  $("share-copy").addEventListener("click", function () {
    var inp = $("share-link"), b = $("share-copy");
    function done(t) { b.textContent = t; setTimeout(function () { b.textContent = "Copy"; }, 1500); }
    try {
      navigator.clipboard.writeText(inp.value).then(function () { done("Copied"); }, function () { inp.select(); done("Select + copy"); });
    } catch (e) { inp.select(); done("Select + copy"); }
  });
  $("share-native").addEventListener("click", function () {
    try { navigator.share({ title: "My timetable (InhaAssist)", url: $("share-link").value }).catch(function () {}); } catch (e) {}
  });

  // ---------- Friends: open a shared link, compare free time ----------
  var friends = load("friends", []) || [], friendSel = 0, freeDay = null, pendingImport = null;
  function shareCodeFrom(text) {
    var m = String(text || "").match(/#t=([A-Za-z0-9_-]+)/) || String(text || "").match(/^\s*([A-Za-z0-9_-]{16,})\s*$/);
    return m ? m[1] : null;
  }
  function openShared(code) {
    var list = TT.decodeShare(code);
    if (!list || !list.length) return false;
    pendingImport = list;
    setTab("schedule");
    $("import-sub").textContent = list.length + " class" + (list.length > 1 ? "es" : "") + " a week. Nothing is saved until you choose.";
    var ul = $("import-list"); ul.innerHTML = "";
    S.sortClasses(list).forEach(function (c) {
      var li = document.createElement("li");
      li.textContent = DAYS[c.day] + " " + c.start + "–" + c.end + " · " + c.name + " · " + c.place;
      ul.appendChild(li);
    });
    $("import-card").hidden = false;
    scrollToEl($("import-card"));
    return true;
  }
  function closeImport() {
    pendingImport = null; $("import-card").hidden = true;
    try { history.replaceState(null, "", "#schedule"); } catch (e) {}
  }
  $("import-friend").addEventListener("click", function () {
    if (!pendingImport) return;
    var name = $("import-name").value.trim().slice(0, 30) || "Friend";
    friends = friends.filter(function (f) { return f.name !== name; });
    friends.push({ name: name, classes: pendingImport }); save("friends", friends);
    friendSel = friends.length - 1; freeDay = null;
    closeImport(); renderFriends(); scrollToEl($("friends"));
  });
  $("import-add").addEventListener("click", function () {
    if (!pendingImport) return;
    var added = 0;
    pendingImport.forEach(function (c) {
      var exists = classes.some(function (k) { return k.day === c.day && k.start === c.start && k.name === c.name; });
      if (!exists) { classes.push({ id: newClassId(), name: c.name, day: c.day, start: c.start, end: c.end, place: c.place }); added++; }
    });
    save("classes", classes); closeImport(); renderClasses();
    var ok = $("class-ok"); ok.textContent = added ? "Added " + added + " class" + (added > 1 ? "es" : "") + " from the shared timetable." : "Those classes are already in My classes."; ok.hidden = false;
    $("classes-panel").open = true;
  });
  $("import-cancel").addEventListener("click", closeImport);
  $("friend-paste").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = shareCodeFrom($("friend-link").value), err = $("friend-error");
    if (!code || !openShared(code)) { err.textContent = "That doesn't look like an InhaAssist timetable link."; err.hidden = false; return; }
    err.hidden = true; $("friend-link").value = "";
  });
  $("friend-remove").addEventListener("click", function () {
    friends.splice(friendSel, 1); save("friends", friends); friendSel = 0; renderFriends();
  });

  function fmtMins(m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + " h" : "") + (h && r ? " " : "") + (r ? r + " min" : ""); }
  function renderFriends() {
    var pick = $("friend-pick");
    pick.hidden = !friends.length;
    if (!friends.length) return;
    if (friendSel >= friends.length) friendSel = 0;
    var chips = $("friend-chips"); chips.innerHTML = "";
    friends.forEach(function (f, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "chip" + (i === friendSel ? " on" : "");
      b.textContent = f.name; b.setAttribute("aria-pressed", i === friendSel);
      b.addEventListener("click", function () { friendSel = i; renderFriends(); });
      chips.appendChild(b);
    });
    var today = new Date().getDay();
    if (freeDay === null) freeDay = today >= 1 && today <= 5 ? today : 1;
    var dayBox = $("free-days"); dayBox.innerHTML = "";
    [1, 2, 3, 4, 5].forEach(function (d) {
      var b = document.createElement("button"); b.type = "button"; b.className = "chip" + (d === freeDay ? " on" : "");
      b.textContent = DAYS[d]; b.setAttribute("aria-pressed", d === freeDay);
      b.addEventListener("click", function () { freeDay = d; renderFriends(); });
      dayBox.appendChild(b);
    });
    var f = friends[friendSel];
    var slots = TT.freeTogether([classes, f.classes], freeDay, { from: "09:00", to: "21:00", minMinutes: 30 });
    var ul = $("free-list"); ul.innerHTML = "";
    if (!slots.length) {
      var li0 = document.createElement("li"); li0.className = "none"; li0.textContent = "No common free time of 30 min or more on " + DAYS[freeDay] + " (9:00–21:00).";
      ul.appendChild(li0);
    }
    slots.forEach(function (sl) {
      var li = document.createElement("li");
      var t = document.createElement("b"); t.textContent = sl.start + "–" + sl.end;
      li.appendChild(t); li.appendChild(document.createTextNode(" · both free for " + fmtMins(sl.minutes)));
      ul.appendChild(li);
    });
  }

  // ---------- Free classrooms (Courses tab) ----------
  function renderFreeRooms() {
    if (!TT || !C || !CD) return;
    var day = parseInt($("fr-day").value, 10), time = $("fr-time").value || "13:00";
    var rooms = TT.emptyRooms(CD, day, time, C.parseTime);
    var ul = $("fr-list"); ul.innerHTML = "";
    $("fr-sub").textContent = rooms.length + " room" + (rooms.length === 1 ? "" : "s") + " free on " + DAYS[day] + " at " + time + ", longest free first";
    rooms.forEach(function (r) {
      var b = byId(r.buildingId); if (!b) return;
      var li = document.createElement("li"), go = document.createElement("button");
      go.type = "button"; go.className = "course-row";
      var t = document.createElement("span"); t.className = "t";
      t.textContent = r.roomCode + " · " + (r.label || b.shortEn || b.nameEn) + (r.wing ? " · " + r.wing : "");
      var d = document.createElement("span"); d.className = "d";
      d.textContent = r.freeUntil ? "Free until " + r.freeUntil : "Free for the rest of the day";
      go.appendChild(t); go.appendChild(d);
      go.addEventListener("click", function () { $("search-input").value = r.roomCode; openRoom(b, r.room); });
      li.appendChild(go); ul.appendChild(li);
    });
  }
  function freeRoomsNow() {
    var n = new Date(), d = n.getDay();
    $("fr-day").value = String(d >= 1 && d <= 6 ? d : 1);
    $("fr-time").value = (n.getHours() < 10 ? "0" : "") + n.getHours() + ":" + (n.getMinutes() < 10 ? "0" : "") + n.getMinutes();
    renderFreeRooms();
  }
  $("fr-day").addEventListener("change", renderFreeRooms);
  $("fr-time").addEventListener("change", renderFreeRooms);
  $("fr-now").addEventListener("click", freeRoomsNow);
  $("free-rooms").addEventListener("toggle", function () { if ($("free-rooms").open && !$("fr-list").children.length) freeRoomsNow(); });

  // ---------- Build my timetable (Courses tab) ----------
  // Days, hours, credits and passed courses -> up to 3 timetables with no clashes (src/planner.js).
  var PL = window.InhaPlanner;
  var plPrefs = load("planner", null) || {};
  function plDays() {
    return Array.prototype.filter.call($("pl-days").querySelectorAll("button"), function (b) { return b.classList.contains("on"); })
      .map(function (b) { return parseInt(b.getAttribute("data-day"), 10); });
  }
  function plTaken() {
    return Array.prototype.filter.call($("pl-taken").querySelectorAll("input"), function (i) { return i.checked; })
      .map(function (i) { return i.value; });
  }
  function plRead() {
    return {
      major: $("pl-major").value, year: parseInt($("pl-year").value, 10),
      minCredits: parseInt($("pl-min").value, 10), maxCredits: parseInt($("pl-max").value, 10),
      days: plDays(), from: $("pl-from").value, to: $("pl-to").value,
      taken: plTaken(), keep: $("pl-keep").checked
    };
  }
  function plSave() { plPrefs = plRead(); save("planner", plPrefs); }
  function plCount() {
    var n = plTaken().length;
    $("pl-taken-count").textContent = n ? "(" + n + " ticked)" : "";
  }
  function plRenderTaken() {
    var ul = $("pl-taken"), was = {};
    (plPrefs.taken || []).forEach(function (c) { was[c] = true; });
    Array.prototype.forEach.call(ul.querySelectorAll("input"), function (i) { was[i.value] = i.checked; });
    ul.innerHTML = "";
    var last = null;
    PL.takenChoices(CD, $("pl-major").value, $("pl-year").value).forEach(function (c) {
      if (c.year !== last) {
        var h = document.createElement("li"); h.className = "group-head"; h.setAttribute("role", "presentation");
        h.textContent = c.year === "ALL" ? "Any year" : "Year " + c.year; ul.appendChild(h); last = c.year;
      }
      var li = document.createElement("li"), lb = document.createElement("label"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.value = c.code; cb.checked = !!was[c.code];
      var t = document.createElement("span"); t.className = "t"; t.textContent = c.code + " " + c.title;
      var d = document.createElement("span"); d.className = "d";
      d.textContent = c.credits + " credit" + (c.credits > 1 ? "s" : "") + " · " + c.type.replace("General Education-", "General education, ").replace("Major-", "");
      lb.appendChild(cb); lb.appendChild(t); lb.appendChild(d); li.appendChild(lb); ul.appendChild(li);
    });
    plCount();
  }
  function plKeepRow() {
    var n = classes.length;
    $("pl-keep-row").hidden = !n;
    $("pl-keep-sub").textContent = n ? n + " class time" + (n > 1 ? "s" : "") + " a week stay in every plan" : "";
  }
  function plInit() {
    if (!PL || !C || !CD || !TT) { $("planner").hidden = true; return; }
    [$("pl-min"), $("pl-max")].forEach(function (sel) {
      for (var c = 3; c <= 24; c++) { var o = document.createElement("option"); o.value = c; o.textContent = c; sel.appendChild(o); }
    });
    $("pl-major").value = CD.majors[plPrefs.major] ? plPrefs.major : (CD.majors[load("major", "ISE")] ? load("major", "ISE") : "ISE");
    $("pl-year").value = String(plPrefs.year || 1);
    $("pl-min").value = String(plPrefs.minCredits || 15);
    $("pl-max").value = String(plPrefs.maxCredits || 18);
    if (plPrefs.days && plPrefs.days.length) {
      Array.prototype.forEach.call($("pl-days").querySelectorAll("button"), function (b) {
        var on = plPrefs.days.indexOf(parseInt(b.getAttribute("data-day"), 10)) >= 0;
        b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    if (plPrefs.from) $("pl-from").value = plPrefs.from;
    if (plPrefs.to) $("pl-to").value = plPrefs.to;
    if (plPrefs.keep === false) $("pl-keep").checked = false;
    plRenderTaken();
    plKeepRow();
  }

  var PL_HOUR = 30; // px per hour in the small week grids
  function plGrid(plan, colorOf, prefs) {
    var blocks = [];
    plan.courses.forEach(function (x) { x.blocks.forEach(function (b) { blocks.push({ b: b, x: x }); }); });
    var lo = TT.min(prefs.from), hi = TT.min(prefs.to);
    blocks.forEach(function (it) { lo = Math.min(lo, it.b.s); hi = Math.max(hi, it.b.e); });
    lo = Math.floor(lo / 60) * 60; hi = Math.ceil(hi / 60) * 60;
    var days = prefs.days.slice();
    blocks.forEach(function (it) { if (days.indexOf(it.b.day) < 0) days.push(it.b.day); });
    days.sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); });
    var hours = (hi - lo) / 60;
    var wrap = document.createElement("div"); wrap.className = "wgrid-wrap"; wrap.setAttribute("aria-hidden", "true");
    var grid = document.createElement("div"); grid.className = "wgrid";
    grid.style.gridTemplateColumns = "30px repeat(" + days.length + ", minmax(0, 1fr))";
    grid.appendChild(document.createElement("div"));
    days.forEach(function (d) { var h = document.createElement("div"); h.className = "wg-day"; h.textContent = DAYS[d]; grid.appendChild(h); });
    var times = document.createElement("div"); times.className = "wg-times"; times.style.height = hours * PL_HOUR + "px";
    for (var k = 0; k <= hours; k += (hours > 8 ? 2 : 1)) {
      var t = document.createElement("span"); t.style.top = k * PL_HOUR + "px"; t.textContent = String(lo / 60 + k); times.appendChild(t);
    }
    grid.appendChild(times);
    days.forEach(function (d) {
      var col = document.createElement("div"); col.className = "wg-col";
      col.style.height = hours * PL_HOUR + "px"; col.style.backgroundSize = "100% " + PL_HOUR + "px";
      blocks.filter(function (it) { return it.b.day === d; }).forEach(function (it) {
        var el = document.createElement("div"); el.className = "wg-cls " + colorOf(it.x.course.code);
        el.style.top = ((it.b.s - lo) / 60 * PL_HOUR) + "px";
        el.style.height = Math.max(16, (it.b.e - it.b.s) / 60 * PL_HOUR - 2) + "px";
        el.style.left = "0"; el.style.width = "calc(100% - 2px)";
        var n = document.createElement("b"); n.textContent = it.x.course.code; el.appendChild(n);
        col.appendChild(el);
      });
      grid.appendChild(col);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  function plDayList(list) { return list.map(function (d) { return DAYS[d]; }).join(", "); }

  function plRenderPlan(plan, i, prefs, isPartial) {
    var colors = {}, next = 0;
    function colorOf(code) { if (!(code in colors)) colors[code] = "pl-c" + (next++ % 8); return colors[code]; }
    plan.courses.forEach(function (x) { colorOf(x.course.code); });
    var li = document.createElement("li"); li.className = "pl-plan"; li.setAttribute("data-testid", "pl-plan");
    var head = document.createElement("div"); head.className = "pl-head";
    var h = document.createElement("h3"); h.textContent = isPartial ? "Closest plan" : "Plan " + (i + 1);
    var cr = document.createElement("span"); cr.className = "pl-cr"; cr.textContent = plan.credits + " credits";
    head.appendChild(h); head.appendChild(cr); li.appendChild(head);
    var sub = document.createElement("p"); sub.className = "sub";
    sub.textContent = plan.courses.length + " course" + (plan.courses.length > 1 ? "s" : "") + " · on campus " + (plan.days.length ? plDayList(plan.days) : "no days (online only)") +
      (plan.freeDays.length ? " · free " + plDayList(plan.freeDays) : "");
    li.appendChild(sub);
    li.appendChild(plGrid(plan, colorOf, prefs));
    var ul = document.createElement("ul"); ul.className = "pl-courses";
    plan.courses.forEach(function (x) {
      var r = document.createElement("li");
      var dot = document.createElement("span"); dot.className = "dot " + colorOf(x.course.code);
      var t = document.createElement("span"); t.className = "t"; t.textContent = x.course.id + " " + x.course.title;
      var d = document.createElement("span"); d.className = "d";
      var when = x.blocks.length ? x.blocks.map(function (b) { return DAYS[b.day] + " " + b.start + "–" + b.end; }).join(", ") + " · " + x.blocks[0].roomCode : "Online";
      d.textContent = x.why + " · " + x.course.credits + " cr · " + when + " · " + x.course.professors.join(", ");
      if (x.kept) { var k = document.createElement("span"); k.className = "kept"; k.textContent = " · already in My classes"; d.appendChild(k); }
      r.appendChild(dot); r.appendChild(t); r.appendChild(d); ul.appendChild(r);
    });
    li.appendChild(ul);
    var act = document.createElement("div"); act.className = "pl-actions";
    var add = document.createElement("button"); add.type = "button"; add.className = "secondary"; add.setAttribute("data-testid", "pl-add");
    var note = document.createElement("p"); note.className = "note-small"; note.setAttribute("role", "status");
    var newCourses = plan.courses.filter(function (x) { return !x.kept; });
    add.textContent = "Add " + (isPartial ? "this plan" : "plan " + (i + 1)) + " to My classes";
    add.addEventListener("click", function () {
      var fresh = [];
      newCourses.forEach(function (x) {
        C.toClasses(x.course, CD).forEach(function (e) {
          if (!classes.some(function (k) { return k.courseId === x.course.id && k.day === e.day && k.start === e.start; })) fresh.push(e);
        });
      });
      var w = clashWarning(fresh);
      if (w) {
        note.textContent = w + " Tap “Add anyway” if you still want this plan.";
        note.className = "note-small warn"; add.textContent = "Add anyway";
        return;
      }
      var n = 0;
      newCourses.forEach(function (x) { if (addCourseToClasses(x.course)) n++; });
      note.className = "note-small";
      note.textContent = n ? "Added " + n + " course" + (n > 1 ? "s" : "") + " to My classes." : "These courses are already in My classes.";
      add.textContent = "✓ Added"; add.disabled = true;
      open.hidden = false;
      plKeepRow();
    });
    var open = document.createElement("button"); open.type = "button"; open.className = "secondary"; open.textContent = "Open my week"; open.hidden = true;
    open.setAttribute("data-testid", "pl-open");
    open.addEventListener("click", function () { setTab("schedule"); });
    act.appendChild(add); act.appendChild(open); act.appendChild(note);
    li.appendChild(act);
    return li;
  }

  function plMessage(text, why, warn) {
    var m = $("pl-msg");
    m.textContent = text;
    if (why) { var s = document.createElement("span"); s.className = "why"; s.textContent = why; m.appendChild(s); }
    m.className = "pl-msg" + (warn ? " warn" : "");
    m.hidden = false;
  }

  function plRun() {
    var prefs = plRead(), ul = $("pl-results");
    ul.innerHTML = "";
    if (!prefs.days.length) { plMessage("Choose at least one day.", "", true); return; }
    if (!(TT.min(prefs.to) > TT.min(prefs.from))) { plMessage("“Until” must be later than “From”.", "", true); return; }
    if (prefs.minCredits > prefs.maxCredits) {
      var lo = prefs.maxCredits; prefs.maxCredits = prefs.minCredits; prefs.minCredits = lo;
      $("pl-min").value = String(prefs.minCredits); $("pl-max").value = String(prefs.maxCredits);
    }
    plSave();
    var keep = [], busy = [];
    if (prefs.keep) {
      classes.forEach(function (k) {
        if (k.courseId && CD.courses.some(function (c) { return c.id === k.courseId; })) { if (keep.indexOf(k.courseId) < 0) keep.push(k.courseId); }
        else busy.push({ day: k.day, start: k.start, end: k.end });
      });
    }
    var r = PL.plan(CD, {
      major: prefs.major, year: prefs.year, minCredits: prefs.minCredits, maxCredits: prefs.maxCredits,
      days: prefs.days, from: prefs.from, to: prefs.to, taken: prefs.taken, keep: keep, busy: busy, maxPlans: 3
    }, C.parseTime);
    var left = [];
    if (r.counts.taken) left.push(r.counts.taken + " you passed");
    if (r.counts.outside) left.push(r.counts.outside + " outside your days or hours");
    if (r.counts.ahead) left.push(r.counts.ahead + " more than a year ahead");
    var why = left.length ? "Left out: " + left.join(", ") + "." : "";
    var where = plDayList(prefs.days) + ", " + prefs.from + "–" + prefs.to;
    if (r.plans.length) {
      var same = r.plans.every(function (p) { return p.credits === r.plans[0].credits; });
      plMessage(r.plans.length + " timetable" + (r.plans.length > 1 ? "s" : "") + " with no clashes" +
        (same ? ", " + r.plans[0].credits + " credits each" : "") + ". The best one is first: required courses for Year " + prefs.year + " come first.", why);
      r.plans.forEach(function (p, i) { ul.appendChild(plRenderPlan(p, i, prefs, false)); });
    } else if (r.partial && r.partial.credits > 0) {
      plMessage("Only " + r.partial.credits + " credits fit " + where + ", not " + prefs.minCredits + ". Add a day or longer hours, or lower the credits.", why, true);
      ul.appendChild(plRenderPlan(r.partial, 0, prefs, true));
    } else {
      plMessage("No course of your major fits " + where + ". Add more days or longer hours.", why, true);
    }
    scrollToEl($("pl-msg"));
  }

  if (PL && C && CD && TT) {
    $("pl-days").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      var on = !b.classList.contains("on");
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("pl-major").addEventListener("change", plRenderTaken);
    $("pl-year").addEventListener("change", plRenderTaken);
    $("pl-taken").addEventListener("change", plCount);
    $("planner").addEventListener("toggle", function () { if ($("planner").open) plKeepRow(); });
    $("pl-form").addEventListener("submit", function (e) { e.preventDefault(); plRun(); });
  }

  // "M-224" -> "M-224 · M Building (Continuing Education)"
  function placeLabel(place) {
    var t = placeTarget(place);
    if (!t) return place;
    var name = t.building.shortEn || t.building.nameEn;
    return place.indexOf(name) >= 0 ? place : place + " · " + name;
  }

  function renderNextClass() {
    var n = S.nextClass(classes, new Date());
    var el = $("next-class");
    $("sched-dot").hidden = !(n && (n.onNow || n.startsIn <= 60));
    if (!n) { el.hidden = true; return; }
    el.hidden = false;
    $("next-when").textContent = n.onNow ? "On now" : "Next class · " + S.formatStartsIn(n.startsIn);
    $("next-name").textContent = n.cls.name;
    $("next-where").textContent = DAYS[n.cls.day] + " " + n.cls.start + "–" + n.cls.end + " · " + placeLabel(n.cls.place);
    $("next-go").onclick = function () { goToClass(n.cls); };
  }
  setInterval(renderNextClass, 60000);

  // ---------- Tabs: Campus / Courses / Schedule ----------
  var TAB_TAGS = {
    campus: "Buildings, rooms and walking routes",
    courses: "ISE and IBT courses and professors · 2026 Fall",
    schedule: "Your classes and reminders",
    board: "Announcements from students"
  };
  var currentTab = null;
  function tabFromHash() {
    var h = (location.hash || "").replace("#", "");
    return TAB_TAGS[h] ? h : null;
  }
  function setTab(name, initial) {
    if (!TAB_TAGS[name]) name = "campus";
    if (name === currentTab) return;
    var first = currentTab === null;
    currentTab = name;
    document.body.setAttribute("data-tab", name);
    Object.keys(TAB_TAGS).forEach(function (k) {
      $("tab-" + k).hidden = k !== name;
      var b = $("tabbtn-" + k);
      if (k === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    $("page-tag").textContent = TAB_TAGS[name];
    document.body.setAttribute("data-tab", name);
    hideSuggest(); hideClassSuggest();
    if (name === "campus" && map.refresh) setTimeout(map.refresh, 0);
    if (name === "schedule") renderNextClass();
    if (name === "board") loadBoard();
    if (tabFromHash() !== name && !(initial && name === "campus" && !location.hash)) {
      try { history.replaceState(null, "", "#" + name); } catch (e) { location.hash = name; }
    }
    if (!first && window.scrollTo) window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".tabbar button"), function (b) {
    b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
  });

  // ---------- Wide screens (laptops): map on the left, panel on the right, tabs in the header ----------
  // Phones keep the one-column layout. The same elements are moved, so every button keeps working.
  (function wideLayout() {
    var mapWrap = $("map-wrap"), stage = $("stage"), tabbar = document.querySelector(".tabbar");
    var topIn = document.querySelector(".top-in"), brand = document.querySelector(".brand");
    if (!mapWrap || !stage || !tabbar || !topIn || !brand) return;
    var mapBefore = $("building-card"), tabsBefore = tabbar.nextSibling;
    function apply() {
      var wide = !!(window.matchMedia && window.matchMedia("(min-width: 1024px)").matches);
      document.documentElement.classList.toggle("wide", wide);
      if (wide && mapWrap.parentNode !== stage) stage.appendChild(mapWrap);
      if (!wide && mapWrap.parentNode === stage) mapBefore.parentNode.insertBefore(mapWrap, mapBefore);
      if (wide && tabbar.parentNode !== topIn) topIn.insertBefore(tabbar, brand.nextSibling);
      if (!wide && tabbar.parentNode === topIn) document.body.insertBefore(tabbar, tabsBefore);
      setTimeout(function () {
        if (map.home && $("building-card").hidden) map.home(); else if (map.refresh) map.refresh();
      }, 0);
    }
    if (window.matchMedia) {
      var mq = window.matchMedia("(min-width: 1024px)");
      if (mq.addEventListener) mq.addEventListener("change", apply); else if (mq.addListener) mq.addListener(apply);
    }
    apply();
    // The map changes height (taller on the phone home screen), so tell the map library when it does.
    if (window.ResizeObserver && map.refresh) new ResizeObserver(function () { map.refresh(); }).observe($("map"));
  })();
  window.addEventListener("hashchange", function () {
    var code = shareCodeFrom(location.hash);
    if (code) { openShared(code); return; }
    if (openLinkHash(location.hash)) return;
    var t = tabFromHash(); if (t) setTab(t);
  });
  Array.prototype.forEach.call(document.querySelectorAll("button.close[data-close]"), function (b) {
    b.addEventListener("click", function () { $(b.getAttribute("data-close")).hidden = true; });
  });

  // ---------- Courses tab: search ----------
  $("course-q").addEventListener("input", function () {
    var q = $("course-q").value.trim();
    var box = $("course-results"), ul = $("course-result-list");
    if (!q || !C || !CD) { box.hidden = true; $("courses-panel").hidden = false; return; }
    var ps = C.searchProfessors(q, CD, 5), cs = C.searchCourses(q, CD, 30);
    ul.innerHTML = "";
    function head(t) { var h = document.createElement("li"); h.className = "group-head"; h.textContent = t; ul.appendChild(h); }
    if (ps.length && ps[0].score >= 60) {
      head("Professors");
      ps.forEach(function (p) {
        var li = document.createElement("li"), b = document.createElement("button");
        b.type = "button"; b.className = "course-row";
        var t = document.createElement("span"); t.className = "t"; t.textContent = p.name;
        var d = document.createElement("span"); d.className = "d"; d.textContent = profSub(p);
        b.appendChild(t); b.appendChild(d);
        b.addEventListener("click", function () { showProfessor(p.name); });
        li.appendChild(b); ul.appendChild(li);
      });
    }
    if (cs.length) { head(cs.length + " course" + (cs.length > 1 ? "s" : "")); cs.forEach(function (x) { ul.appendChild(courseRow(x.course)); }); }
    if (!ul.children.length) {
      var li = document.createElement("li"); li.className = "empty-row"; li.textContent = "No course or professor matches “" + q + "”.";
      ul.appendChild(li);
    }
    box.hidden = false;
    $("courses-panel").hidden = true;
  });

  // ---------- Schedule tab: reminders ----------
  // While InhaAssist is open (or recently in the background), it checks every 30 seconds
  // and shows a notification `lead` minutes before each class. Phones stop web apps that
  // are closed, so the calendar export below is the way to be reminded with the app closed.
  var M = window.InhaReminders;
  var rem = load("reminders", { on: false, lead: 20 }) || { on: false, lead: 20 };
  var sent = (M ? M.pruneSent(load("reminded", {}) || {}, new Date()) : {});
  var customOpen = false; // the "Other time…" box is being edited
  var hasNotif = typeof window.Notification !== "undefined";
  var isiPhone = /iPhone|iPad|iPod/.test(navigator.userAgent || "");
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

  function renderReminderStatus() {
    var st = $("rem-status");
    if (!st) return;
    $("rem-on").checked = !!rem.on;
    var preset = [5, 10, 15, 20, 30, 45, 60].indexOf(rem.lead) >= 0;
    if (!customOpen) $("rem-lead").value = preset ? String(rem.lead) : "custom";
    $("rem-custom-row").hidden = !(customOpen || !preset);
    if (!customOpen && !preset) $("rem-custom").value = String(rem.lead);
    $("rem-lead").disabled = !rem.on;
    $("rem-custom").disabled = $("rem-custom-save").disabled = !rem.on;
    var cls = "rem-status", text;
    if (!rem.on) {
      text = "Off. Turn it on to get a reminder " + rem.lead + " minutes before each class.";
    } else if (!classes.length) {
      text = "On, but you have no classes yet. Add them below.";
      cls += " warn";
    } else if (hasNotif && Notification.permission === "granted") {
      text = "On: you'll get a notification " + rem.lead + " minutes before each class while InhaAssist is open or in the background.";
      cls += " on";
    } else if (hasNotif && Notification.permission === "denied") {
      text = "On inside the app only: notifications are blocked for this site. Allow them in your browser's site settings to get them outside the app.";
      cls += " warn";
    } else if (!hasNotif && isiPhone && !standalone) {
      text = "On inside the app only. On iPhone, add InhaAssist to the Home Screen (Share → Add to Home Screen) to get notifications.";
      cls += " warn";
    } else if (!hasNotif) {
      text = "On inside the app only: this browser cannot show notifications.";
      cls += " warn";
    } else {
      text = "On inside the app. Allow notifications when asked to get them outside the app too.";
      cls += " warn";
    }
    st.textContent = text;
    st.className = cls;
  }

  function askPermission() {
    if (!hasNotif || Notification.permission !== "default") return;
    try {
      var p = Notification.requestPermission(renderReminderStatus);
      if (p && p.then) p.then(renderReminderStatus);
    } catch (e) { /* old browsers */ }
  }

  function notify(title, body, cls) {
    // In-app reminder (always)
    $("toast-title").textContent = title;
    $("toast-body").textContent = body;
    $("toast-go").hidden = !cls;
    $("toast-go").onclick = function () { $("toast").hidden = true; if (cls) goToClass(cls); };
    $("toast").hidden = false;
    if (navigator.vibrate) { try { navigator.vibrate([200, 100, 200]); } catch (e) {} }
    // System notification (when allowed)
    if (!hasNotif || Notification.permission !== "granted") return;
    var opts = { body: body, tag: "inhaassist-" + (cls ? cls.id : "test"), icon: "icons/icon-192.png", badge: "icons/icon-192.png" };
    var viaSW = navigator.serviceWorker && navigator.serviceWorker.getRegistration ? navigator.serviceWorker.getRegistration() : null;
    if (viaSW && viaSW.then) {
      viaSW.then(function (reg) {
        if (reg && reg.showNotification) return reg.showNotification(title, opts);
        new Notification(title, opts);
      }).catch(function () { try { new Notification(title, opts); } catch (e) {} });
    } else {
      try { new Notification(title, opts); } catch (e) { /* Android Chrome needs the service worker */ }
    }
  }
  $("toast-close").addEventListener("click", function () { $("toast").hidden = true; });

  function checkReminders() {
    if (!M || !rem.on) return;
    var now = new Date();
    M.dueReminders(classes, now, rem.lead, sent).forEach(function (d) {
      sent[d.key] = true;
      notify(d.cls.name + " in " + d.minutesLeft + " min",
        d.cls.start + " · " + placeLabel(d.cls.place), d.cls);
    });
    save("reminded", sent);
    if (LIFE) {
      LIFE.deadlineAlerts(deadlines, now.getTime(), dueSent).forEach(function (a) {
        a.keys.forEach(function (k) { dueSent[k] = true; });
        notify(a.text, (a.item.course ? a.item.course + ", " : "") + dueLabel(a.item.due), null);
      });
      save("remindedDue", dueSent);
    }
  }

  function initReminders() {
    renderReminderStatus();
    $("rem-on").addEventListener("change", function () {
      rem.on = $("rem-on").checked; save("reminders", rem);
      if (rem.on) askPermission();
      renderReminderStatus();
      checkReminders();
    });
    function setLead(min) {
      rem.lead = min; save("reminders", rem);
      customOpen = false;
      renderReminderStatus();
      checkReminders();
    }
    $("rem-lead").addEventListener("change", function () {
      if ($("rem-lead").value === "custom") {
        customOpen = true;
        $("rem-custom-row").hidden = false;
        $("rem-custom").value = String(rem.lead);
        $("rem-custom").focus();
        return;
      }
      setLead(parseInt($("rem-lead").value, 10) || 20);
    });
    function saveCustom() {
      var v = parseInt($("rem-custom").value, 10);
      if (!(v >= 1 && v <= 180)) {
        $("rem-status").textContent = "Enter a number of minutes from 1 to 180.";
        $("rem-status").className = "rem-status warn";
        return;
      }
      setLead(v);
    }
    $("rem-custom-save").addEventListener("click", saveCustom);
    $("rem-custom").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); saveCustom(); } });
    $("rem-test").addEventListener("click", function () {
      if (rem.on) askPermission();
      var n = S.nextClass(classes, new Date());
      notify("Test reminder", n ? "Your next class: " + n.cls.name + " · " + placeLabel(n.cls.place) : "Reminders look like this.", n ? n.cls : null);
    });
    $("rem-ics").addEventListener("click", function () {
      if (!classes.length) { $("rem-status").textContent = "Add your classes first, then add them to your calendar."; $("rem-status").className = "rem-status warn"; return; }
      var ics = M.toICS(classes, { leadMin: rem.lead, now: new Date(), where: placeLabel });
      try {
        var url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
        var a = document.createElement("a");
        a.href = url; a.download = "inha-classes.ics";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        $("rem-status").textContent = "Calendar file ready: open “inha-classes.ics” and add it to your calendar. Each class repeats weekly with an alarm " + rem.lead + " minutes before.";
        $("rem-status").className = "rem-status on";
      } catch (e) {
        $("rem-status").textContent = "This browser cannot save files. Open InhaAssist in Safari or Chrome to add your classes to the calendar.";
        $("rem-status").className = "rem-status warn";
      }
      window.__inhaICS = ics; // read by e2e tests
    });
    setInterval(checkReminders, 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { renderNextClass(); checkReminders(); } });
    checkReminders();
  }

  // ---------- Board tab: announcements from students ----------
  // With accounts set up (data/cloud-config.js), posts live in the team's Supabase project:
  // posts carry the author's profile and photos, have replies and can be edited or deleted by
  // their author. Otherwise posts live in the team's Google Sheet through an Apps Script web app
  // (data/board-config.js, docs/BOARD_SETUP.md); without a URL either, the board runs in demo mode.
  var BD = window.InhaBoard, CFG = window.INHA_BOARD || { url: "", samples: [] };
  var bdCloud = cloud.mode !== "off";
  var bdPosts = load(bdCloud ? "board-cloud-cache" : "board-cache", []) || [], bdLocal = load("board-local", []) || [];
  var bdReported = load("board-reported", {}) || {};
  var bdCat = "", bdLoadedAt = 0, bdLoading = false;
  var bdLive = !bdCloud && !!(CFG.url && /^https:\/\/script\.google(usercontent)?\.com\//.test(CFG.url));
  var bdEditId = null, bdKeep = [], bdNew = [], bdOpen = {}, bdConfirm = null;

  function bdStatus(text, demo) { var el = $("bd-status"); el.textContent = text; el.className = "bd-status" + (demo ? " demo" : ""); }

  function renderBoardCats() {
    var box = $("bd-cats"); box.innerHTML = "";
    [{ id: "", label: "All" }].concat(BD.CATEGORIES).forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (c.id === bdCat ? " on" : ""); b.textContent = c.label;
      b.setAttribute("aria-pressed", c.id === bdCat ? "true" : "false");
      b.addEventListener("click", function () { bdCat = c.id; renderBoardCats(); renderBoard(); });
      box.appendChild(b);
    });
  }

  function catLabel(id) { var c = BD.CATEGORIES.filter(function (x) { return x.id === id; })[0]; return c ? c.label : "Other"; }
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function me() { return cloud.mode !== "off" ? cloud.user() : null; }

  function renderBoard() {
    var all = bdCloud ? bdPosts : (bdLive ? bdPosts : (CFG.samples || [])).concat(bdLocal.filter(function (p) { return !bdLive || p.pending; }));
    var list = BD.filterPosts(all, { category: bdCat, q: $("bd-q").value });
    var ul = $("bd-list"); ul.innerHTML = "";
    var now = new Date();
    list.forEach(function (p) {
      var li = mk("li", "bd-post"); li.setAttribute("data-id", p.id);
      var top = mk("div", "bd-top");
      top.appendChild(mk("span", "cat " + p.category, catLabel(p.category)));
      top.appendChild(mk("span", null, BD.timeAgo(p.time, now) + (p.edited ? " · edited" : "")));
      if (p.local) top.appendChild(mk("span", "local", "Only on this phone (demo mode)"));
      li.appendChild(top);
      li.appendChild(mk("h3", null, p.title));
      li.appendChild(mk("p", "body", p.body));
      if (p.photos && p.photos.length) {
        var ph = mk("div", "bd-photos n" + Math.min(3, p.photos.length)); ph.setAttribute("data-testid", "bd-post-photos");
        p.photos.forEach(function (x, i) {
          var b = mk("button", "bd-photo"); b.type = "button";
          b.setAttribute("aria-label", "Open photo " + (i + 1) + " of " + p.photos.length + ": " + p.title);
          var img = mk("img"); img.src = x.url; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
          b.appendChild(img);
          b.addEventListener("click", function () { openPhoto(x.url, p.title); });
          ph.appendChild(b);
        });
        li.appendChild(ph);
      }
      var meta = mk("div", "meta");
      var who = mk("span", "who");
      if (bdCloud) {
        var line = CLD.authorLine(p.author) || "Student";
        who.appendChild(mk("span", "author", line));
        if (p.author && p.author.languages) who.title = "Speaks " + p.author.languages;
      } else who.appendChild(document.createTextNode(p.name ? "by " + p.name : "anonymous"));
      if (p.contact) {
        who.appendChild(document.createTextNode(" · "));
        var link = BD.contactLink(p.contact);
        if (link) { var a = mk("a", null, "Contact"); a.href = link; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; who.appendChild(a); }
        else who.appendChild(document.createTextNode("Contact: " + p.contact));
      }
      meta.appendChild(who);
      var acts = mk("span", "bd-acts");
      if (bdCloud) {
        var rb = mk("button", "link-act", "Replies" + (p.replyCount ? " (" + p.replyCount + ")" : ""));
        rb.type = "button"; rb.setAttribute("data-testid", "bd-replies-btn");
        rb.setAttribute("aria-expanded", bdOpen[p.id] ? "true" : "false");
        rb.addEventListener("click", function () { bdOpen[p.id] = !bdOpen[p.id]; renderBoard(); });
        acts.appendChild(rb);
        if (CLD.canEdit(p, me())) {
          var eb = mk("button", "link-act", "Edit"); eb.type = "button"; eb.setAttribute("data-testid", "bd-edit");
          eb.addEventListener("click", function () { startEdit(p); });
          var db = mk("button", "link-act danger", bdConfirm === p.id ? "Tap again to delete" : "Delete"); db.type = "button";
          db.setAttribute("data-testid", "bd-delete");
          db.addEventListener("click", function () { deletePost(p, db); });
          acts.appendChild(eb); acts.appendChild(db);
        }
      }
      if (!p.local && !(bdCloud && CLD.canEdit(p, me()))) {
        var rep = mk("button", "report"); rep.type = "button";
        rep.setAttribute("data-testid", "bd-report");
        var done = !!bdReported[p.id];
        rep.textContent = done ? "Reported" : "⚑ Report";
        rep.disabled = done;
        rep.setAttribute("aria-label", "Report this post: " + p.title);
        rep.addEventListener("click", function () { reportPost(p, rep); });
        acts.appendChild(rep);
      }
      meta.appendChild(acts);
      li.appendChild(meta);
      if (bdCloud && bdOpen[p.id]) li.appendChild(repliesPanel(p));
      ul.appendChild(li);
    });
    $("bd-empty").hidden = list.length > 0;
    $("bd-empty").textContent = all.length ? "No posts match." : "No posts yet. Be the first: tap “New post”.";
  }

  function repliesPanel(p) {
    var box = mk("div", "bd-replies"); box.setAttribute("data-testid", "bd-replies");
    var ul = mk("ul", "bd-reply-list"); ul.appendChild(mk("li", "note-small", "Loading replies…"));
    box.appendChild(ul);
    cloud.listReplies(p.id).then(function (rs) {
      ul.innerHTML = "";
      if (!rs.length) ul.appendChild(mk("li", "note-small", "No replies yet."));
      rs.forEach(function (r) {
        var li = mk("li", "bd-reply"); li.setAttribute("data-id", r.id);
        var hd = mk("div", "bd-reply-top");
        hd.appendChild(mk("strong", null, CLD.authorLine(r.author) || "Student"));
        hd.appendChild(mk("span", null, BD.timeAgo(r.time, new Date())));
        if (CLD.canEdit(r, me())) {
          var d = mk("button", "link-act danger", "Delete"); d.type = "button";
          d.setAttribute("aria-label", "Delete your reply");
          d.addEventListener("click", function () {
            d.disabled = true;
            cloud.deleteReply(r.id).then(function () { p.replyCount = Math.max(0, (p.replyCount || 1) - 1); renderBoard(); })
              .catch(function (x) { d.disabled = false; bdStatus(x.message, true); });
          });
          hd.appendChild(d);
        }
        li.appendChild(hd);
        li.appendChild(mk("p", "body", r.body));
        ul.appendChild(li);
      });
    }).catch(function () { ul.innerHTML = ""; ul.appendChild(mk("li", "message error", "Could not load replies. Check your internet connection.")); });
    if (me()) {
      var f = mk("form", "bd-reply-form");
      var lab = mk("label", "sr-only", "Your reply"); var id = "reply-" + p.id; lab.htmlFor = id;
      var ta = mk("textarea"); ta.id = id; ta.rows = 2; ta.maxLength = CLD.LIMITS.reply; ta.placeholder = "Write a reply";
      ta.setAttribute("data-testid", "bd-reply-text");
      var b = mk("button", null, "Reply"); b.type = "submit"; b.setAttribute("data-testid", "bd-reply-send");
      var er = mk("p", "message error"); er.hidden = true;
      f.appendChild(lab); f.appendChild(ta); f.appendChild(b); f.appendChild(er);
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var r = CLD.cleanReply(ta.value);
        if (r.errors.length) { er.textContent = r.errors.join(" "); er.hidden = false; return; }
        if (!myProfile) { openAccount("Add your name first: it is shown on your replies.", true); return; }
        b.disabled = true;
        cloud.addReply(p.id, r.body).then(function () { p.replyCount = (p.replyCount || 0) + 1; renderBoard(); })
          .catch(function (x) { b.disabled = false; er.textContent = x.message; er.hidden = false; });
      });
      box.appendChild(f);
    } else {
      var sb = mk("button", "link-act", "Sign in to reply"); sb.type = "button";
      sb.addEventListener("click", function () { openAccount("Sign in with your Inha Google account to reply."); });
      box.appendChild(sb);
    }
    return box;
  }

  function loadBoard(force) {
    renderBoardCats();
    if (!bdCloud && !bdLive) {
      bdStatus("Demo mode: these are sample posts, and new posts stay on this phone. The team connects the board with docs/BOARD_SETUP.md.", true);
      renderBoard();
      return;
    }
    renderBoard();
    if (bdLoading || (!force && Date.now() - bdLoadedAt < 60000)) return;
    bdLoading = true;
    bdStatus("Loading posts…");
    var got = bdCloud ? cloud.listPosts() : fetchJson(CFG.url + "?action=list").then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || "bad answer");
      return r.posts || [];
    });
    got.then(function (posts) {
      bdPosts = posts; bdLoadedAt = Date.now(); save(bdCloud ? "board-cloud-cache" : "board-cache", bdPosts);
      bdLocal = bdLocal.filter(function (p) { return !p.pending || !bdPosts.some(function (x) { return x.id === p.id; }); });
      var who = me();
      bdStatus((cloud.mode === "demo" ? "Demo accounts (this browser only) · " : "") + "Updated " + clockIn(0) + " · " + bdPosts.length + " post" + (bdPosts.length === 1 ? "" : "s") +
        (bdCloud && !who ? ". Sign in with your Inha Google account to post or reply." : ""), cloud.mode === "demo");
      renderBoard();
    }).catch(function () {
      bdStatus(bdPosts.length ? "Offline: showing the posts from your last visit." : "Could not load the board. Check your internet connection.", true);
      renderBoard();
    }).then(function () { bdLoading = false; });
  }

  function fetchJson(url, body) {
    var opts = body ? { method: "POST", body: JSON.stringify(body) } : {}; // text/plain: no preflight request
    var t = new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 12000); });
    return Promise.race([fetch(url, opts).then(function (r) { return r.json(); }), t]);
  }

  // ---------- New post / edit post ----------
  function formMode() {
    var editing = !!bdEditId;
    $("bd-form-title").textContent = editing ? "Edit post" : "New post";
    $("bd-submit").textContent = editing ? "Save changes" : "Post";
    $("bd-name-row").hidden = bdCloud;
    $("bd-photo-row").hidden = !bdCloud;
    var as = $("bd-as");
    as.hidden = !bdCloud;
    if (bdCloud) as.textContent = myProfile ? "Posting as " + CLD.authorLine(myProfile) + "." : "";
    renderThumbs();
  }
  function renderThumbs() {
    var ul = $("bd-thumbs"); ul.innerHTML = "";
    var items = bdKeep.map(function (path) {
      var p = bdPosts.filter(function (x) { return x.id === bdEditId; })[0];
      var ph = p && p.photos.filter(function (x) { return x.path === path; })[0];
      return { url: ph ? ph.url : path, drop: function () { bdKeep = bdKeep.filter(function (x) { return x !== path; }); renderThumbs(); } };
    }).concat(bdNew.map(function (f) {
      if (!f.preview) f.preview = URL.createObjectURL(f);
      return { url: f.preview, drop: function () { bdNew = bdNew.filter(function (x) { return x !== f; }); URL.revokeObjectURL(f.preview); renderThumbs(); } };
    }));
    items.forEach(function (it, i) {
      var li = mk("li"); var img = mk("img"); img.src = it.url; img.alt = "Photo " + (i + 1);
      var x = mk("button", "thumb-x", "✕"); x.type = "button"; x.setAttribute("aria-label", "Remove photo " + (i + 1));
      x.addEventListener("click", it.drop);
      li.appendChild(img); li.appendChild(x); ul.appendChild(li);
    });
    ul.hidden = !items.length;
    $("bd-photo-label").hidden = items.length >= CLD.MAX_PHOTOS;
  }
  $("bd-photos").addEventListener("change", function () {
    var files = Array.prototype.slice.call(this.files || []);
    this.value = "";
    var errs = CLD.checkPhotos(files, bdKeep.length + bdNew.length), er = $("bd-error");
    if (errs.length) { er.textContent = errs.join(" "); er.hidden = false; files = files.filter(function (f) { return /^image\//.test(f.type); }).slice(0, Math.max(0, CLD.MAX_PHOTOS - bdKeep.length - bdNew.length)); }
    else er.hidden = true;
    bdNew = bdNew.concat(files);
    renderThumbs();
  });

  function openForm() {
    $("bd-form-card").hidden = false; $("bd-error").hidden = true;
    formMode();
    scrollToEl($("bd-form-card"));
    $("bd-title").focus();
  }
  function resetForm() {
    $("bd-form").reset(); bdEditId = null; bdKeep = [];
    bdNew.forEach(function (f) { if (f.preview) URL.revokeObjectURL(f.preview); }); bdNew = [];
  }
  function needAccount(what) {
    if (!bdCloud) return false;
    if (!me()) { openAccount("Sign in with your Inha Google account to " + what + "."); return true; }
    if (!myProfile) { openAccount("Add your name first: it is shown on your " + (what === "reply" ? "replies" : "posts") + ".", true); return true; }
    return false;
  }
  function startEdit(p) {
    if (needAccount("edit your post")) return;
    resetForm(); bdEditId = p.id; bdKeep = p.photos.map(function (x) { return x.path; });
    $("bd-cat").value = p.category; $("bd-title").value = p.title; $("bd-body").value = p.body; $("bd-contact").value = p.contact || "";
    openForm();
  }
  function deletePost(p, btn) {
    if (bdConfirm !== p.id) {
      bdConfirm = p.id; renderBoard();
      setTimeout(function () { if (bdConfirm === p.id) { bdConfirm = null; renderBoard(); } }, 4000);
      return;
    }
    bdConfirm = null; btn.disabled = true; btn.textContent = "Deleting…";
    cloud.deletePost(p.id).then(function () {
      bdPosts = bdPosts.filter(function (x) { return x.id !== p.id; }); save("board-cloud-cache", bdPosts);
      renderBoard(); bdStatus("Post deleted.");
    }).catch(function (x) { bdStatus(x.message, true); renderBoard(); });
  }

  $("bd-new").addEventListener("click", function () {
    if (needAccount("post")) return;
    if (bdEditId) resetForm();
    openForm();
  });
  $("bd-q").addEventListener("input", renderBoard);

  $("bd-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var r = BD.cleanPost({ category: $("bd-cat").value, title: $("bd-title").value, body: $("bd-body").value,
                           contact: $("bd-contact").value, name: $("bd-name").value });
    var err = $("bd-error");
    if (r.errors.length) { err.textContent = r.errors.join(" "); err.hidden = false; return; }
    err.hidden = true;
    var editing = !!bdEditId;
    function done(post) {
      resetForm(); $("bd-form-card").hidden = true;
      bdCat = ""; $("bd-q").value = "";
      renderBoardCats(); renderBoard();
      bdStatus(bdCloud ? (editing ? "Changes saved." : "Posted. Everyone using InhaAssist can see it now.")
        : bdLive ? "Posted. Everyone using InhaAssist can see it now." : "Saved on this phone (demo mode).", !bdCloud && !bdLive);
      var li = document.querySelector('.bd-post[data-id="' + post.id + '"]');
      if (li) scrollToEl(li);
    }
    var btn = $("bd-submit");
    if (bdCloud) {
      if (needAccount("post")) return;
      btn.disabled = true; btn.textContent = bdNew.length ? "Uploading photos…" : editing ? "Saving…" : "Posting…";
      var max = cloud.mode === "demo" ? 640 : CLD.PHOTO_PX;
      Promise.all(bdNew.map(function (f) { return window.InhaCloudClient.resizePhoto(f, max); })).then(function (blobs) {
        return editing ? cloud.updatePost(bdEditId, r.post, bdKeep, blobs) : cloud.createPost(r.post, blobs);
      }).then(function (post) {
        bdPosts = [post].concat(bdPosts.filter(function (x) { return x.id !== post.id; }));
        save("board-cloud-cache", bdPosts); done(post);
      }).catch(function (x) {
        err.textContent = x && x.message && !/fetch|network/i.test(x.message) ? x.message : "Could not save. Check your internet connection and try again.";
        err.hidden = false;
      }).then(function () { btn.disabled = false; formMode(); });
      return;
    }
    if (!bdLive) {
      var p = r.post; p.id = "local-" + Date.now(); p.time = new Date().toISOString(); p.local = true;
      bdLocal.push(p); save("board-local", bdLocal); done(p);
      return;
    }
    btn.disabled = true; btn.textContent = "Posting…";
    var payload = { action: "create", website: $("bd-website").value };
    Object.keys(r.post).forEach(function (k) { payload[k] = r.post[k]; });
    fetchJson(CFG.url, payload).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || "Could not post.");
      bdPosts.unshift(res.post); save("board-cache", bdPosts); done(res.post);
    }).catch(function (x) {
      err.textContent = x && x.message && x.message !== "timeout" && !/fetch|network/i.test(x.message) ? x.message : "Could not post. Check your internet connection and try again.";
      err.hidden = false;
    }).then(function () { btn.disabled = false; btn.textContent = "Post"; });
  });

  function reportPost(p, btn) {
    if (bdCloud && !me()) { openAccount("Sign in with your Inha Google account to report a post."); return; }
    btn.disabled = true; btn.textContent = "Reported";
    bdReported[p.id] = true; save("board-reported", bdReported);
    if (bdCloud) cloud.report(p.id).catch(function () {});
    else if (bdLive) fetchJson(CFG.url, { action: "report", id: p.id }).catch(function () {});
    bdStatus("Thanks. The team will check this post; posts with several reports are hidden.");
  }

  // ---------- A photo from a post, full size ----------
  var photoReturn = null;
  function openPhoto(url, title) {
    photoReturn = document.activeElement;
    $("photo-img").src = url; $("photo-img").alt = "Photo: " + title;
    $("photo-view").hidden = false; document.body.classList.add("poster-open");
    $("photo-close").focus();
  }
  function closePhoto() {
    $("photo-view").hidden = true; $("photo-img").removeAttribute("src"); document.body.classList.remove("poster-open");
    if (photoReturn && photoReturn.focus) photoReturn.focus();
  }
  $("photo-close").addEventListener("click", closePhoto);
  $("photo-view").addEventListener("click", function (e) { if (e.target === $("photo-view")) closePhoto(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("photo-view").hidden) closePhoto(); });

  // ---------- Assignments and exams ----------
  var deadlines = load("deadlines", []) || [];
  var dueSent = load("remindedDue", {}) || {};
  function courseNames() {
    var seen = {}, out = [];
    S.sortClasses(classes).forEach(function (c) { var k = c.name.trim(); if (k && !seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; out.push(k); } });
    return out;
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function dueLabel(ms) {
    var d = new Date(ms);
    return DAY_SHORT[d.getDay()] + " " + (d.getMonth() + 1) + "/" + d.getDate() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function renderDeadlines() {
    if (!LIFE || !deadlines) return;  // not set up yet during start-up
    var sel = $("dl-course"), keep = sel.value;
    sel.innerHTML = '<option value="">Other</option>' + courseNames().map(function (n) {
      return '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + "</option>";
    }).join("");
    sel.value = keep;
    var now = Date.now(), ul = $("dl-list");
    ul.innerHTML = "";
    var weekAgo = now - 7 * 86400e3;
    var shown = LIFE.sortDeadlines(deadlines).filter(function (d) { return d.due >= weekAgo || !d.done; });
    shown = shown.filter(function (d) { return !d.done; }).concat(shown.filter(function (d) { return d.done; }));
    shown.forEach(function (d) {
      var cd = LIFE.countdown(d.due, now);
      var li = document.createElement("li");
      li.className = "dl " + (d.done ? "done" : cd.level) + (d.kind === "exam" ? " exam" : "");
      li.setAttribute("data-id", d.id);
      var chk = document.createElement("input");
      chk.type = "checkbox"; chk.checked = !!d.done; chk.className = "dl-done";
      chk.setAttribute("aria-label", "Done: " + d.title);
      chk.addEventListener("change", function () { d.done = chk.checked; save("deadlines", deadlines); renderDeadlines(); });
      var main = document.createElement("div"); main.className = "dl-main";
      var t = document.createElement("span"); t.className = "dl-title"; t.textContent = d.title;
      var tag = document.createElement("span"); tag.className = "dl-kind"; tag.textContent = d.kind === "exam" ? "Exam" : "Assignment";
      var meta = document.createElement("span"); meta.className = "dl-meta";
      meta.textContent = (d.course ? d.course + ", " : "") + dueLabel(d.due);
      main.appendChild(tag); main.appendChild(t); main.appendChild(meta);
      var when = document.createElement("span"); when.className = "dl-when"; when.textContent = d.done ? "Done" : cd.text;
      var del = document.createElement("button");
      del.type = "button"; del.className = "class-del"; del.textContent = "✕";
      del.setAttribute("aria-label", "Delete " + d.title);
      del.addEventListener("click", function () {
        deadlines = deadlines.filter(function (x) { return x.id !== d.id; }); save("deadlines", deadlines); renderDeadlines();
      });
      li.appendChild(chk); li.appendChild(main); li.appendChild(when); li.appendChild(del);
      ul.appendChild(li);
    });
    $("dl-empty").hidden = shown.length > 0;
  }
  (function () {
    var t = new Date(Date.now() + 7 * 86400e3);
    $("dl-date").value = t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate());
  })();
  $("dl-kind").addEventListener("change", function () {
    if ($("dl-kind").value === "exam" && $("dl-time").value === "23:59") $("dl-time").value = "09:00";
    if ($("dl-kind").value === "assignment" && $("dl-time").value === "09:00") $("dl-time").value = "23:59";
  });
  $("dl-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var title = $("dl-title").value.trim(), date = $("dl-date").value, time = $("dl-time").value || "23:59";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), h = /^(\d{2}):(\d{2})$/.exec(time);
    if (!title || !m || !h) { $("dl-error").textContent = "Write what is due and pick a date and time."; $("dl-error").hidden = false; return; }
    var due = new Date(+m[1], +m[2] - 1, +m[3], +h[1], +h[2]).getTime();
    $("dl-error").hidden = true;
    deadlines.push({ id: "d" + Date.now().toString(36), title: title, kind: $("dl-kind").value, course: $("dl-course").value, due: due, done: false });
    save("deadlines", deadlines);
    $("dl-title").value = "";
    renderDeadlines();
  });
  setInterval(renderDeadlines, 60000);

  // ---------- Attendance: absences per course against the 1/4 rule ----------
  var absences = load("absences", {}) || {};
  var semWeeks = load("semWeeks", 16) || 16;
  $("att-weeks").value = String(semWeeks);
  $("att-weeks").addEventListener("change", function () { semWeeks = parseInt($("att-weeks").value, 10) || 16; save("semWeeks", semWeeks); renderAttendance(); });
  function renderAttendance() {
    if (!LIFE || !absences) return;
    var ul = $("att-list");
    ul.innerHTML = "";
    var byName = {};
    S.sortClasses(classes).forEach(function (c) {
      var k = c.name.trim().toLowerCase();
      (byName[k] = byName[k] || { name: c.name.trim(), days: [] }).days.push(DAY_SHORT[c.day]);
    });
    Object.keys(byName).forEach(function (k) {
      var g = byName[k], n = absences[k] || 0;
      var st = LIFE.attendance(n, semWeeks * g.days.length);
      var li = document.createElement("li");
      li.className = "att " + st.level;
      li.setAttribute("data-course", g.name);
      var info = document.createElement("div"); info.className = "att-info";
      var nm = document.createElement("span"); nm.className = "att-name"; nm.textContent = g.name;
      var meta = document.createElement("span"); meta.className = "att-status";
      meta.textContent = "Missed " + n + " of " + st.total + " (" + g.days.join(", ") + "). " + st.text;
      info.appendChild(nm); info.appendChild(meta);
      var ctr = document.createElement("div"); ctr.className = "att-ctr";
      var minus = document.createElement("button"); minus.type = "button"; minus.className = "secondary"; minus.textContent = "−";
      minus.setAttribute("aria-label", "One absence less in " + g.name);
      var num = document.createElement("span"); num.className = "att-num"; num.textContent = String(n);
      var plus = document.createElement("button"); plus.type = "button"; plus.className = "secondary"; plus.textContent = "+";
      plus.setAttribute("aria-label", "Add an absence in " + g.name);
      minus.disabled = n === 0;
      minus.addEventListener("click", function () { absences[k] = Math.max(0, n - 1); save("absences", absences); renderAttendance(); });
      plus.addEventListener("click", function () { absences[k] = n + 1; save("absences", absences); renderAttendance(); });
      ctr.appendChild(minus); ctr.appendChild(num); ctr.appendChild(plus);
      li.appendChild(info); li.appendChild(ctr);
      ul.appendChild(li);
    });
    $("att-empty").hidden = Object.keys(byName).length > 0;
  }

  // ---------- GPA calculator (4.5 scale) ----------
  var gpaState = load("gpa", null) || { rows: [], prev: { credits: "", gpa: "" } };
  var GRADE_LIST = ["A+", "A0", "B+", "B0", "C+", "C0", "D+", "D0", "F", "P"];
  function saveGpa() { save("gpa", gpaState); }
  function renderGpaResult() {
    var r = LIFE.gpa(gpaState.rows, gpaState.prev);
    var out = r.gpa === null ? "Add your courses with credits and grades." :
      "This semester: " + r.gpa.toFixed(2) + " (" + r.gpaCredits + " credits)";
    if (r.overall != null) out += ". Overall: " + r.overall.toFixed(2) + " (" + r.overallCredits + " credits)";
    $("gpa-result").textContent = out + (r.gpa === null ? "" : ".");
  }
  function renderGpa() {
    if (!LIFE) return;
    var ul = $("gpa-rows");
    ul.innerHTML = "";
    if (!gpaState.rows.length) gpaState.rows.push({ name: "", credits: 3, grade: "" });
    gpaState.rows.forEach(function (row, i) {
      var li = document.createElement("li"); li.className = "gpa-row";
      var name = document.createElement("input");
      name.value = row.name || ""; name.placeholder = "Course"; name.maxLength = 60;
      name.setAttribute("aria-label", "Course " + (i + 1));
      name.addEventListener("input", function () { row.name = name.value; saveGpa(); });
      var cr = document.createElement("select");
      cr.setAttribute("aria-label", "Credits for course " + (i + 1));
      [1, 2, 3, 4].forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; cr.appendChild(o); });
      cr.value = String(row.credits || 3);
      cr.addEventListener("change", function () { row.credits = Number(cr.value); saveGpa(); renderGpaResult(); });
      var gr = document.createElement("select");
      gr.setAttribute("aria-label", "Grade for course " + (i + 1));
      gr.innerHTML = '<option value="">–</option>' + GRADE_LIST.map(function (g) { return '<option value="' + g + '">' + g + "</option>"; }).join("");
      gr.value = row.grade || "";
      gr.addEventListener("change", function () { row.grade = gr.value; saveGpa(); renderGpaResult(); });
      var del = document.createElement("button");
      del.type = "button"; del.className = "class-del"; del.textContent = "✕";
      del.setAttribute("aria-label", "Remove course " + (i + 1));
      del.addEventListener("click", function () { gpaState.rows.splice(i, 1); saveGpa(); renderGpa(); });
      li.appendChild(name); li.appendChild(cr); li.appendChild(gr); li.appendChild(del);
      ul.appendChild(li);
    });
    $("gpa-prev-credits").value = gpaState.prev.credits;
    $("gpa-prev-gpa").value = gpaState.prev.gpa;
    renderGpaResult();
  }
  $("gpa-add").addEventListener("click", function () { gpaState.rows.push({ name: "", credits: 3, grade: "" }); saveGpa(); renderGpa(); });
  $("gpa-fill").addEventListener("click", function () {
    var have = {};
    gpaState.rows = gpaState.rows.filter(function (r) { return (r.name || "").trim() || r.grade; });
    gpaState.rows.forEach(function (r) { have[(r.name || "").trim().toLowerCase()] = 1; });
    courseNames().forEach(function (n) { if (!have[n.toLowerCase()]) gpaState.rows.push({ name: n, credits: 3, grade: "" }); });
    saveGpa(); renderGpa();
  });
  ["gpa-prev-credits", "gpa-prev-gpa"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      gpaState.prev = { credits: $("gpa-prev-credits").value, gpa: $("gpa-prev-gpa").value };
      saveGpa(); renderGpaResult();
    });
  });

  // ---------- "Meet me here": a link that opens a building or room with the way there ----------
  function meetLink(b, room) { return location.href.split("#")[0] + LIFE.meetHash(b.id, room); }
  function meetText(b, room) {
    return "Meet me at " + (room ? "room " + room + ", " : "") + b.nameEn + " (" + b.nameKo.replace(/\s*\(.*\)$/, "") + ").";
  }
  function copyText(text, done) {
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); }); }
    catch (e) { done(false); }
  }
  function shareMeet(b, room, onFallback) {
    var url = meetLink(b, room), text = meetText(b, room);
    window.__inhaMeet = { url: url, text: text }; // read by e2e tests
    if (navigator.share) {
      navigator.share({ title: "InhaAssist", text: text, url: url }).catch(function () { onFallback(url, text); });
      return;
    }
    onFallback(url, text);
  }
  $("meet-btn").addEventListener("click", function () {
    if (!current) return;
    var room = !$("indoor").hidden && indoor.b === current && indoor.loc ? indoor.loc.room : null;
    shareMeet(current, room, function (url, text) {
      $("meet-text").textContent = text;
      $("meet-link").value = url;
      $("meet-panel").hidden = false;
      copyText(text + " " + url, function (ok) { $("meet-copy").textContent = ok ? "Copied" : "Copy"; });
    });
  });
  $("meet-copy").addEventListener("click", function () {
    var inp = $("meet-link"), b = $("meet-copy");
    copyText($("meet-text").textContent + " " + inp.value, function (ok) {
      if (!ok) inp.select();
      b.textContent = ok ? "Copied" : "Select + copy";
      setTimeout(function () { b.textContent = "Copy"; }, 1500);
    });
  });
  $("indoor-share").addEventListener("click", function () {
    if (!indoor.b || !indoor.loc) return;
    var msg = $("indoor-share-msg");
    shareMeet(indoor.b, indoor.loc.room, function (url, text) {
      copyText(text + " " + url, function (ok) {
        msg.textContent = ok ? "Link copied. Paste it in KakaoTalk or a message: " + url : "Send this link: " + url;
        msg.hidden = false;
      });
    });
  });

  // A link opened on this phone: "#meet=B6/326" (from a friend) or "#b=B6" (from a door sign)
  function openLinkHash(hash) {
    if (!LIFE) return false;
    var meet = LIFE.parseMeet(hash), bid = LIFE.parseBuildingHash(hash);
    var b = byId(meet ? meet.id : bid);
    if (!b) return false;
    $("search-input").value = meet && meet.room ? meet.room : b.nameEn;
    if (meet && meet.room) {
      openRoom(b, meet.room);
      showMessage("Your friend is waiting at room " + meet.room + ", " + b.nameEn + ". The way inside is below; tap Show route to walk there.", false);
    } else if (meet) {
      selectBuilding(b);
      showMessage("Your friend is waiting at " + b.nameEn + ". Tap Show route to walk there.", false);
    } else {
      selectBuilding(b);
      showMessage("This is " + b.nameEn + ". Pick a floor and a room below to see the way inside.", false);
      if (!$("inside").hidden) scrollToEl($("inside"));
    }
    return true;
  }

  // ---------- Door sign: a printable poster with a QR code ----------
  function openPoster(b) {
    var url = location.href.split("#")[0] + LIFE.buildingHash(b.id);
    window.__inhaPoster = url; // read by e2e tests
    $("poster-sign").textContent = b.sign || "";
    $("poster-sign").setAttribute("data-len", String((b.sign || "").length));
    $("poster-name").textContent = b.nameEn;
    $("poster-ko").textContent = b.nameKo;
    var floors = IN && ID ? IN.floorsOf(ID, b.id) : [];
    $("poster-floors").textContent = floors.length ? "Floor maps with the way to every room, floors " + floors[0] + "–" + floors[floors.length - 1]
      : S.hasDirectory(b) ? "Rooms on every floor and walking directions" : "Walking directions on campus";
    $("poster-url").textContent = url.replace(/^https?:\/\//, "");
    var local = /^(file:|http:\/\/(localhost|127\.|10\.|192\.168\.|172\.))/.test(location.href);
    $("poster-warn").textContent = "This QR code opens the copy on this computer. Print the sign from the online version of InhaAssist so any phone can open it.";
    $("poster-warn").hidden = !local;
    var qr = $("poster-qr");
    qr.innerHTML = "";
    loadQr(function (ok) {
      if (!ok) { qr.textContent = "QR code needs the internet once. Link: " + url; return; }
      try { new window.QRCode(qr, { text: url, width: 240, height: 240, correctLevel: window.QRCode.CorrectLevel.M }); }
      catch (e) { qr.textContent = url; }
    });
    $("poster").hidden = false;
    document.body.classList.add("poster-open");
    $("poster-close").focus();
  }
  function closePoster() { $("poster").hidden = true; document.body.classList.remove("poster-open"); }
  $("sign-btn").addEventListener("click", function () { if (current) openPoster(current); });
  $("poster-close").addEventListener("click", closePoster);
  $("poster-print").addEventListener("click", function () { try { window.print(); } catch (e) {} });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("poster").hidden) closePoster(); });

  // ---------- Display: colours (light / dark / like my phone) and text size ----------
  var theme = load("theme", "auto"), textSize = load("textSize", "normal");
  var darkMq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyDisplay() {
    var dark = theme === "dark" || (theme === "auto" && darkMq && darkMq.matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    if (textSize === "large") document.documentElement.setAttribute("data-text", "large");
    else document.documentElement.removeAttribute("data-text");
    Array.prototype.forEach.call(document.querySelectorAll("#settings [data-theme]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-theme") === theme ? "true" : "false");
    });
    Array.prototype.forEach.call(document.querySelectorAll("#settings [data-text]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-text") === textSize ? "true" : "false");
    });
    if (indoor && indoor.loc && !$("indoor").hidden) drawIndoor();
  }
  if (darkMq && darkMq.addEventListener) darkMq.addEventListener("change", function () { if (theme === "auto") applyDisplay(); });
  $("settings").addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("button[data-theme],button[data-text]") : null;
    if (e.target === $("settings")) { closeSheet("settings"); return; }
    if (!t) return;
    if (t.hasAttribute("data-theme")) { theme = t.getAttribute("data-theme"); save("theme", theme); }
    else { textSize = t.getAttribute("data-text"); save("textSize", textSize); }
    applyDisplay();
  });
  var sheetReturn = null;
  function openSheet(id, focusId) {
    sheetReturn = document.activeElement;
    $(id).hidden = false;
    document.body.classList.add("poster-open");
    var f = focusId ? $(focusId) : $(id).querySelector("button");
    if (f) f.focus();
  }
  function closeSheet(id) {
    $(id).hidden = true;
    document.body.classList.remove("poster-open");
    if (sheetReturn && sheetReturn.focus) sheetReturn.focus();
  }
  $("settings-btn").addEventListener("click", function () { applyDisplay(); openSheet("settings"); });
  $("settings-close").addEventListener("click", function () { closeSheet("settings"); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!$("settings").hidden) closeSheet("settings");
    else if (!$("tour").hidden) finishTour();
  });
  applyDisplay();

  // ---------- Account: Inha Google sign-in, profile, and your data on every device ----------
  var myProfile = load("profile", null);
  var syncAt = load("sync-at", {}) || {};
  var syncApplying = false, syncTimer = null, syncBusy = false, syncAgain = false, lastPull = 0;
  var SYNC = CLD ? CLD.SYNC_KEYS : [];
  var cloudDomains = (window.INHA_CLOUD && window.INHA_CLOUD.domains) || (CLD && CLD.DOMAINS) || [];

  function acctMsg(text, isError) {
    var m = $("acct-msg");
    m.textContent = text || ""; m.hidden = !text;
    m.className = "message" + (isError ? " error" : "");
  }
  function initialOf(p, u) { return ((p && p.name) || (u && u.email) || "?").trim().charAt(0).toUpperCase(); }
  function syncLabel() {
    var t = load("sync-last", 0);
    if (!t) return "Your classes, deadlines, attendance, saved places and friends' timetables sync when you are online. Grades stay on this phone.";
    var d = new Date(t);
    return "Synced " + (d.toDateString() === new Date().toDateString() ? "today" : (d.getMonth() + 1) + "/" + d.getDate()) +
      " at " + (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes() +
      ": classes, deadlines, attendance, saved places and friends' timetables (grades stay on this phone).";
  }
  function renderAccount() {
    if (cloud.mode === "off") return;
    var u = cloud.user();
    $("acct").hidden = false;
    $("acct-out").hidden = !!u; $("acct-in").hidden = !u;
    $("acct-demo").hidden = cloud.mode !== "demo";
    if (u) {
      $("acct-name").textContent = myProfile ? CLD.authorLine(myProfile) : "Add your name";
      $("acct-email").textContent = u.email;
      $("acct-avatar").textContent = initialOf(myProfile, u);
      $("acct-sync").textContent = syncBusy ? "Syncing…" : syncLabel();
    } else $("profile-form").hidden = true;
    var hi = $("hdr-initial");
    hi.hidden = !u; hi.textContent = u ? initialOf(myProfile, u) : "";
    $("settings-btn").setAttribute("aria-label", u ? "Settings and account (signed in as " + u.email + ")" : "Settings and account");
  }
  function openAccount(msg, profile) {
    applyDisplay(); renderAccount();
    acctMsg(msg || "", false);
    if (profile && cloud.user()) showProfileForm();
    openSheet("settings", profile && cloud.user() ? "pf-name" : cloud.user() ? null : (cloud.mode === "demo" ? "acct-demo-email" : "acct-signin"));
  }
  function showProfileForm() {
    var p = myProfile || {};
    $("pf-name").value = p.name || ""; $("pf-major").value = p.major || "";
    $("pf-country").value = p.country || ""; $("pf-languages").value = p.languages || "";
    $("pf-error").hidden = true; $("profile-form").hidden = false;
  }

  var acctFor = null; // the account the app has set up for (sign-in events can come twice)
  function afterSignIn(u) {
    if (!u) { acctFor = null; renderAccount(); return; }
    if (acctFor === u.id) { renderAccount(); return; }
    acctFor = u.id;
    if (!CLD.isInhaEmail(u.email, cloudDomains)) {
      acctFor = null;
      cloud.signOut().then(function () {
        renderAccount();
        acctMsg(u.email + " is not an Inha account. Sign in with your Inha Google account (…@" + cloudDomains[0] + ").", true);
        if ($("settings").hidden) openAccount(u.email + " is not an Inha account. Sign in with your Inha Google account (…@" + cloudDomains[0] + ").");
        $("acct-msg").className = "message error";
      });
      return;
    }
    renderAccount();
    cloud.getProfile().then(function (p) {
      myProfile = p || null; save("profile", myProfile); renderAccount(); formModeIfOpen();
      if (!p) openAccount("Welcome! Add your name: it is shown on your posts and replies.", true);
      if (bdCloud && !$("tab-board").hidden) loadBoard(true); else renderBoard();
    }).catch(function () { renderAccount(); });
    syncNow();
  }
  function formModeIfOpen() { if (!$("bd-form-card").hidden) formMode(); }

  // Consent: the notice above the button says what is kept; signing in needs the tick.
  var PRIVACY_VERSION = 1;
  $("acct-agree").checked = load("privacy-agreed", 0) === PRIVACY_VERSION;
  $("acct-signin").disabled = !$("acct-agree").checked;
  $("acct-agree").addEventListener("change", function () {
    $("acct-signin").disabled = !this.checked;
    save("privacy-agreed", this.checked ? PRIVACY_VERSION : 0);
  });
  $("acct-signin").addEventListener("click", function () {
    if (!$("acct-agree").checked) { acctMsg("Tick the box first to agree to what is stored.", true); return; }
    acctMsg("");
    var b = $("acct-signin"); b.disabled = true;
    var email = cloud.mode === "demo" ? $("acct-demo-email").value : undefined;
    cloud.signIn(email).then(function (u) {
      if (cloud.mode === "demo") afterSignIn(u);
      // Supabase: the page now goes to Google and comes back signed in.
    }).catch(function (x) { acctMsg(x.message, true); }).then(function () { b.disabled = false; });
  });
  $("acct-signout").addEventListener("click", function () {
    cloud.signOut().then(function () {
      acctFor = null; myProfile = null; save("profile", null);
      syncAt = {}; save("sync-at", syncAt); save("sync-last", 0);
      renderAccount(); renderBoard();
      acctMsg("Signed out. Your classes and other data stay on this phone.");
    });
  });
  // Delete my account: two taps, then photos, posts, replies, profile and synced data are gone.
  var delArmed = null;
  function disarmDelete() {
    clearTimeout(delArmed); delArmed = null;
    var b = $("acct-delete"); b.classList.remove("armed"); b.textContent = "Delete my account"; b.disabled = false;
    $("acct-delete-note").hidden = true;
  }
  $("acct-delete").addEventListener("click", function () {
    var b = this;
    if (!delArmed) {
      b.classList.add("armed"); b.textContent = "Tap again to delete everything";
      $("acct-delete-note").hidden = false;
      delArmed = setTimeout(disarmDelete, 6000);
      return;
    }
    clearTimeout(delArmed);
    b.disabled = true; b.textContent = "Deleting…";
    cloud.deleteAccount().then(function () {
      acctFor = null; myProfile = null; save("profile", null);
      syncAt = {}; save("sync-at", syncAt); save("sync-last", 0);
      disarmDelete(); renderAccount();
      if (bdCloud) loadBoard(true); // their posts are gone from the board too
      acctMsg("Your account and everything in it were deleted. Your classes and other data stay on this phone.");
    }).catch(function (x) {
      disarmDelete();
      acctMsg("Could not delete the account: " + (x && x.message ? x.message : "check your internet connection") + ".", true);
    });
  });
  $("acct-profile-btn").addEventListener("click", function () { if ($("profile-form").hidden) { showProfileForm(); $("pf-name").focus(); } else $("profile-form").hidden = true; });
  $("acct-sync-btn").addEventListener("click", function () { syncNow(true); });
  $("profile-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var r = CLD.cleanProfile({ name: $("pf-name").value, major: $("pf-major").value, country: $("pf-country").value, languages: $("pf-languages").value });
    var er = $("pf-error");
    if (r.errors.length) { er.textContent = r.errors.join(" "); er.hidden = false; return; }
    var b = $("pf-save"); b.disabled = true;
    cloud.saveProfile(r.profile).then(function (p) {
      myProfile = p; save("profile", myProfile);
      $("profile-form").hidden = true; renderAccount(); renderBoard(); formModeIfOpen();
      acctMsg("Profile saved: " + CLD.authorLine(p) + ".");
    }).catch(function (x) { er.textContent = x.message; er.hidden = false; }).then(function () { b.disabled = false; });
  });

  // Sync: newest change wins for each kind of data (src/cloud.js mergeSync).
  function localRecord() {
    var data = {};
    SYNC.forEach(function (k) { var v = load(k, undefined); if (v !== undefined && v !== null) data[k] = v; });
    return { data: data, at: syncAt };
  }
  function applySynced(k, v) {
    syncApplying = true; save(k, v); syncApplying = false;
    if (k === "classes") { classes = v || []; renderClasses(); }
    else if (k === "deadlines") { deadlines = v || []; renderDeadlines(); }
    else if (k === "absences") { absences = v || {}; renderAttendance(); }
    else if (k === "semWeeks") { semWeeks = v || 16; $("att-weeks").value = String(semWeeks); renderAttendance(); }
    else if (k === "saved") { saved = (v || []).filter(byId); renderQuick(); updateStar(); }
    else if (k === "friends") { friends = v || []; renderFriends(); }
  }
  function syncNow(manual) {
    if (cloud.mode === "off" || !cloud.user() || !CLD) return;
    if (syncBusy) { syncAgain = true; return; }
    syncBusy = true; renderAccount();
    cloud.pullData().then(function (remote) {
      var m = CLD.mergeSync(localRecord(), remote || { data: {}, at: {} });
      m.changed.forEach(function (k) { applySynced(k, m.data[k]); });
      syncAt = m.at; save("sync-at", syncAt);
      lastPull = Date.now();
      if (m.push) return cloud.pushData({ data: m.data, at: m.at });
    }).then(function () {
      save("sync-last", Date.now());
      if (manual) acctMsg("Synced.");
    }).catch(function () {
      if (manual) acctMsg("Could not sync. Check your internet connection; it will try again later.", true);
    }).then(function () {
      syncBusy = false; renderAccount();
      if (syncAgain) { syncAgain = false; syncNow(); }
    });
  }
  onSaved = function (key) {
    if (syncApplying || SYNC.indexOf(key) < 0) return;
    syncAt[key] = Date.now();
    try { localStorage.setItem("inhaassist.sync-at", JSON.stringify(syncAt)); } catch (e) {}
    if (cloud.mode === "off" || !cloud.user()) return;
    clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 1500);
  };
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && cloud.mode !== "off" && cloud.user() && Date.now() - lastPull > 60000) syncNow();
  });

  if (cloud.mode !== "off") {
    renderAccount();
    cloud.onChange(function (u) { if (u) afterSignIn(u); else { acctFor = null; renderAccount(); } });
    // Load the sign-in library at start only when there is a session (or we are back from Google).
    var hasSession = false; try { hasSession = !!localStorage.getItem("inhaassist.auth"); } catch (e) {}
    if (cloud.mode === "demo" || hasSession || /[?&]code=/.test(location.search)) {
      cloud.ready().then(function (u) { if (u) afterSignIn(u); else renderAccount(); })
        .catch(function () { acctMsg("Could not reach the account service. Check your internet connection.", true); });
    }
  }

  // ---------- First-time tour: three short screens ----------
  var TOUR = [
    { title: "Find any place on campus",
      text: "Type a building or a room from your timetable, like 6-326 or 60주년기념관 302. Or tap the microphone and ask: “Where is 6-326?”",
      art: function (el) {
        el.innerHTML = '<div class="tour-signs"><span class="sign">6</span><span class="sign">60</span><span class="sign">M</span><span class="sign">L</span><span class="sign">7</span></div>' +
          '<div class="tour-search"><span>Where is 6-326?</span><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg></div>';
      } },
    { title: "Find the room inside",
      text: "For rooms in 6호관, 9호관, 7호관 and the M Building, you see that floor's escape-plan sign with the way from the stairs to your room.",
      art: function (el) {
        el.innerHTML = "";
        var loc = IN && ID ? IN.locate(ID, "B6", "326") : null;
        if (!loc) return;
        var map = loc.map, r = IN.route(map, "sW", loc.point);
        var box = document.createElement("div"); box.className = "tour-map";
        var inner = document.createElement("div"); inner.className = "tour-map-in";
        var img = document.createElement("img"); img.src = map.img; img.alt = "";
        inner.appendChild(img);
        var pts = r.points.map(function (p) { return p[0] + "," + p[1]; }).join(" ");
        inner.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 ' + map.w + " " + map.h + '"><polyline points="' + pts +
          '" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><polyline points="' + pts +
          '" fill="none" stroke="#1F6FD1" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="' +
          r.target[0] + '" cy="' + r.target[1] + '" r="14" fill="#d92d20" stroke="#fff" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>');
        box.appendChild(inner); el.appendChild(box);
        // zoom in on the route
        var xs = r.points.map(function (p) { return p[0]; }).concat([r.target[0]]), ys = r.points.map(function (p) { return p[1]; }).concat([r.target[1]]);
        var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2 / map.w, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2 / map.h;
        inner.style.transform = "translate(" + (-cx * 100).toFixed(1) + "%," + (-cy * 100).toFixed(1) + "%)";
      } },
    { title: "Your week in one place",
      text: "Add your classes. The header shows your next class, and the Schedule tab has reminders, assignments and exams, attendance and a GPA calculator.",
      art: function (el) {
        el.innerHTML = '<div class="tour-chip"><span class="nc-label">Next class in 25 min</span><span class="nc-main"><span class="sign">6</span><span class="nc-name">Software Programming</span></span><span class="nc-room">6-326</span></div>' +
          '<ul class="tour-mini"><li><b>in 5 h</b> Report 2</li><li><b>1 more</b> absence allowed</li><li><b>4.10</b> GPA this semester</li></ul>';
      } }
  ];
  var tourStep = 0;
  function showTourStep(i) {
    tourStep = i;
    var st = TOUR[i];
    $("tour-title").textContent = st.title;
    $("tour-text").textContent = st.text;
    st.art($("tour-art"));
    Array.prototype.forEach.call($("tour-dots").children, function (d, k) { d.className = k === i ? "on" : ""; });
    $("tour-next").textContent = i === TOUR.length - 1 ? "Start" : "Next";
    $("tour-skip").hidden = i === TOUR.length - 1;
  }
  function startTour() { showTourStep(0); openSheet("tour", "tour-next"); }
  function finishTour() { save("toured", true); closeSheet("tour"); }
  $("tour-next").addEventListener("click", function () { if (tourStep < TOUR.length - 1) showTourStep(tourStep + 1); else finishTour(); });
  $("tour-skip").addEventListener("click", finishTour);
  $("tour-again").addEventListener("click", function () { closeSheet("settings"); startTour(); });

  // ---------- Voice search: "Where is 6-326?" ----------
  var VQ = window.InhaVoice;
  var Recog = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recog = null;
  window.__inhaVoice = { said: [], hear: function (t) { return handleVoice(t); } }; // tests: run a sentence without a microphone
  if (VQ && Recog) $("mic-btn").hidden = false;

  function sayAnswer(text) {
    window.__inhaVoice.said.push(text);
    if (!canSpeak()) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      speechSynthesis.speak(u);
    } catch (e) { /* no voice on this device */ }
  }

  function answerFor(out) {
    if (out.kind === "room") {
      var bn = out.building.shortEn || out.building.nameEn;
      var loc = IN && ID ? IN.locate(ID, out.building.id, out.room) : null;
      if (loc) return areaLabel(out.building, loc.room) + " is in " + bn + ", on the " + IN.ordinal(loc.floor) + " floor. The way from the stairs is on the screen.";
      var msg = $("message").textContent;
      return /^Room /.test(msg) ? msg : "Here is " + bn + ". Room " + out.room + " is not on our room list yet.";
    }
    if (out.kind === "building") return "Here is " + out.building.nameEn + (out.fuzzy ? ", the closest match." : ".") + " Tap Show route to walk there.";
    if (out.kind === "course") return out.count === 1 ? "Here is " + out.course.title + "." : out.count + " courses match. Pick one on the screen.";
    if (out.kind === "professor") return out.count === 1 ? "Here are " + out.name + "'s courses." : out.count + " professors match. Pick one on the screen.";
    if (out.kind === "choices") return "I found a few matches. Pick one on the screen.";
    if (out.kind === "needBuilding") return "Which building is room " + out.room + " in? Try saying: where is 6 dash " + out.room + ".";
    return "I could not find that. Try a building or a room, like: where is 6 dash 3 2 6.";
  }

  function handleVoice(text) {
    var q = VQ.voiceQuery(text), room = VQ.roomOnly(q), out;
    if (room && current) {                       // "room 326" means a room in the building on screen
      $("search-input").value = (current.sign && /^\d/.test(current.sign) ? current.sign + "-" : "") + room;
      openRoom(current, room);
      out = { kind: "room", building: current, room: room };
    } else if (room) {
      $("search-input").value = q;
      showMessage("Which building? Say the building too, like “Where is 6-" + room + "?”", false);
      out = { kind: "needBuilding", room: room };
    } else {
      $("search-input").value = q;
      out = runSearch(q);
    }
    var answer = answerFor(out);
    sayAnswer(answer);
    return { query: q, kind: out.kind, answer: answer };
  }

  function micState(on) {
    var b = $("mic-btn");
    b.classList.toggle("listening", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.setAttribute("aria-label", on ? "Stop listening" : "Search by voice");
  }

  $("mic-btn").addEventListener("click", function () {
    if (recog) { recog.stop(); return; }
    if (window.isSecureContext === false) {
      showMessage("Voice search works on the online (https) version of InhaAssist, or on this computer at localhost.", true);
      return;
    }
    var r;
    try { r = new Recog(); } catch (e) { showMessage("Voice search is not available in this browser. Try Chrome.", true); return; }
    r.lang = /^ko/i.test(navigator.language || "") ? "ko-KR" : "en-US";
    r.interimResults = true;
    r.maxAlternatives = 1;
    var heard = "", failed = false;
    r.onstart = function () {
      micState(true);
      clearChoices(); hideSuggest();
      showMessage("Listening… say a building or room, like “Where is 6-326?”", false);
    };
    r.onresult = function (e) {
      var t = "";
      for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      $("search-input").value = t;
      if (e.results[e.results.length - 1].isFinal) heard = t;
    };
    r.onerror = function (e) {
      failed = true;
      var why = {
        "not-allowed": "Allow the microphone for this site to search by voice.",
        "service-not-allowed": "Allow the microphone for this site to search by voice.",
        "no-speech": "I didn't hear anything. Tap the microphone and try again.",
        "audio-capture": "No microphone found.",
        "network": "Voice search needs an internet connection."
      }[e.error] || "Voice search stopped. Tap the microphone to try again.";
      if (e.error !== "aborted") showMessage(why, e.error !== "no-speech");
    };
    r.onend = function () {
      recog = null; micState(false);
      if (heard) handleVoice(heard);
      else if (!failed) showMessage("I didn't hear anything. Tap the microphone and try again.", false);
    };
    recog = r;
    try { r.start(); } catch (e) { recog = null; micState(false); }
  });

  // ---------- Weather on campus (header): Open-Meteo, no key needed ----------
  var WX = window.InhaWeather;
  var CLOUD_UP = '<path d="M7 15.5h10.5a3.8 3.8 0 0 0 .4-7.6A5.8 5.8 0 0 0 6.6 9 3.3 3.3 0 0 0 7 15.5z"/>';
  var WX_ICONS = {
    clear: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
    partly: '<circle cx="8.5" cy="8.5" r="3"/><path d="M8.5 2.5v1.3M2.5 8.5h1.3M4.3 4.3l.9.9M12.7 4.3l-.9.9"/><path d="M9.5 20h8.5a3.3 3.3 0 0 0 .3-6.6 4.8 4.8 0 0 0-9.2 1A2.9 2.9 0 0 0 9.5 20z"/>',
    cloud: '<path d="M7 19h10.5a4 4 0 0 0 .4-7.98A6 6 0 0 0 6.3 12.1 3.5 3.5 0 0 0 7 19z"/>',
    fog: '<path d="M4 8h16M3 12h18M5 16h14M8 20h8"/>',
    rain: CLOUD_UP + '<path d="M9 18.5l-1 2.5M13 18.5l-1 2.5M17 18.5l-1 2.5"/>',
    snow: CLOUD_UP + '<path d="M9 19h.01M12 21h.01M15 19h.01" stroke-width="3"/>',
    storm: CLOUD_UP + '<path d="M12.5 16l-2 3h3l-2 3"/>'
  };
  function clockOf(ms) { var d = new Date(ms); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }

  function showWeather(data, at) {
    var w = WX && WX.summarize(data, new Date());
    if (!w) return;
    var old = Date.now() - at > 3600e3;
    $("wx-icon").innerHTML = WX_ICONS[w.night && w.kind === "clear" ? "moon" : w.kind] || WX_ICONS.cloud;
    $("wx-temp").textContent = w.temp + "°";
    var label = "Weather at Inha: " + w.temp + " degrees, " + w.label.toLowerCase() + (old ? ", as of " + clockOf(at) : "");
    $("wx").setAttribute("aria-label", label);
    $("wx").title = label;
    $("wx").hidden = false;
    $("wx-tip").textContent = w.tip ? w.tip + (old ? " (forecast from " + clockOf(at) + ")" : "") : "";
    $("wx-tip").setAttribute("data-kind", w.tipKind || "");
    $("wx-tip").hidden = !w.tip;
  }

  function loadWeather() {
    if (!WX) return;
    var cached = load("weather", null);
    if (cached && cached.data && Date.now() - cached.at < 6 * 3600e3) showWeather(cached.data, cached.at);
    if (cached && Date.now() - cached.at < 20 * 60e3) return;   // fresh enough
    if (!window.fetch || navigator.onLine === false) return;
    fetch(WX.URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.current) return;
      var at = Date.now();
      save("weather", { at: at, data: d });
      showWeather(d, at);
    }).catch(function () { /* offline: keep the last forecast */ });
  }
  loadWeather();
  setInterval(loadWeather, 30 * 60e3);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) loadWeather(); });

  // ---------- helpers ----------
  function showMessage(text, isError) {
    var m = $("message");
    m.textContent = text;
    m.className = "message" + (isError ? " error" : "");
  }
  function showChoices(list) {
    var ul = $("choices");
    ul.hidden = false;
    ul.innerHTML = "";
    list.forEach(function (b) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "choice-bldg";
      btn.appendChild(signEl(b));
      var nm = document.createElement("span"); nm.className = "t"; nm.textContent = b.nameEn;
      var ko = document.createElement("span"); ko.className = "d"; ko.textContent = b.nameKo;
      btn.appendChild(nm); btn.appendChild(ko);
      btn.addEventListener("click", function () { selectBuilding(b); });
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }
  function showItems(items) {
    var ul = $("choices");
    ul.hidden = false;
    ul.innerHTML = "";
    items.forEach(function (it) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "choice-item";
      var a = document.createElement("span"); a.className = "t"; a.textContent = it.label;
      var b = document.createElement("span"); b.className = "d"; b.textContent = it.sub || "";
      btn.appendChild(a); btn.appendChild(b);
      btn.addEventListener("click", function () { clearChoices(); it.onClick(); });
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }
  function clearChoices() { var ul = $("choices"); ul.hidden = true; ul.innerHTML = ""; }

  // All user-visible text goes through textContent or this escape (XSS check, Section 6).
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Initial state: show the campus with no pin selected.
  if (map.kind === "fallback") drawFallback($("map"), null);
  renderQuick();
  renderClasses();
  if (C && CD) {
    var savedMajor = load("major", "ISE");
    if (CD.majors[savedMajor]) $("cf-major").value = savedMajor;
    renderCourseList();
    plInit();
  } else { $("tabbtn-courses").hidden = true; }
  if (classes.length) $("classes-panel").open = false;
  setWeekView(weekView);
  renderDeadlines(); renderAttendance(); renderGpa();
  var startCode = shareCodeFrom(location.hash);
  var deepLink = !!startCode || /^#(meet|b)=/.test(location.hash || "");
  if (!(startCode && openShared(startCode)) && !openLinkHash(location.hash)) setTab(tabFromHash() || "campus", true);
  if (!load("toured", false) && !deepLink) startTour();  // first visit (not when opening a friend's link)
  initReminders();
  window.__inhaMapKind = map.kind; // read by e2e tests
})();
