/* InhaAssist UI. Depends on window.INHA_BUILDINGS and window.InhaSearch. */
(function () {
  var BUILDINGS = window.INHA_BUILDINGS;
  var S = window.InhaSearch;
  var $ = function (id) { return document.getElementById(id); };

  var CAMPUS_CENTER = [37.4507, 126.6545];
  var current = null; // selected building
  var fallbackRoute = null; // route drawn on the offline sketch

  // Browser storage for per-phone conveniences (saved places, recent, my classes).
  // It can be unavailable (private mode, blocked site data), so every access is guarded
  // and the app works without it.
  function load(key, fallback) {
    try { var v = localStorage.getItem("inhaassist." + key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem("inhaassist." + key, JSON.stringify(value)); } catch (e) {}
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
    return (b.mapNo ? '<b class="no">' + b.mapNo + "</b>" : "") +
      '<span class="nm">' + (b.mapNo ? " · " : "") + escapeHtml(b.shortEn || b.nameEn) + "</span>";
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
          radius: 5, color: "#ffffff", weight: 2, fillColor: "#0b4ea2", fillOpacity: 1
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

      var NORMAL = { radius: 5, fillColor: "#0b4ea2" }, SELECTED = { radius: 9, fillColor: "#d92d20" };
      var routeLayers = [];
      return {
        kind: "leaflet",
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
        }
      };
    }

    // Fallback: plot every building relative to the campus bounding box.
    return {
      kind: "fallback",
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
      clearRoute: function () { fallbackRoute = null; el.removeAttribute("data-route"); }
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
          '" r="5" fill="#8a97a8" stroke="#fff" stroke-width="2"/>';
      }
      return '<g data-building="' + b.id + '"' + (sel ? ' data-selected="true"' : "") + ">" +
        '<circle cx="' + x(b.lng) + '" cy="' + y(b.lat) + '" r="' + (sel ? 11 : 6) + '" fill="' +
        (sel ? "#d92d20" : "#8a97a8") + '" stroke="#fff" stroke-width="2"/>' +
        '<text x="' + x(b.lng) + '" y="' + (y(b.lat) - (sel ? 16 : 11)) + '" text-anchor="middle" font-size="' +
        (sel ? 13 : 11) + '" font-weight="' + (sel ? 700 : 400) + '" fill="#1b2430">' +
        escapeHtml(b.nameEn) + "</text></g>";
    }).join("");
    el.innerHTML = '<svg class="fallback-map" viewBox="0 0 ' + W + " " + H +
      '" role="img" aria-label="Offline campus sketch">' +
      '<rect width="' + W + '" height="' + H + '" fill="#e8edf2"/>' + routeSvg + dots +
      '<text x="8" y="' + (H - 8) + '" font-size="10" fill="#5b6676">Offline sketch — map tiles unavailable</text></svg>';
  }

  // ---------- S1: search ----------
  $("search-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = $("search-input").value;
    clearChoices();
    hideSuggest();

    // A line copied from a timetable ("60주년기념관 302", "2남301") opens the room directly.
    var line = S.parseScheduleLine(q, BUILDINGS);
    if (line) { openRoom(line.building, line.room); return; }

    var result = S.searchBuildings(q, BUILDINGS);

    if (result.status === "empty") {
      showMessage("Type a building name or code.", false);
    } else if (result.status === "not-found") {
      showMessage("Unrecognized building code: “" + q.trim() + "”", true);
      hideBuilding();
    } else if (result.status === "multiple") {
      showMessage(result.matches.length + " buildings match. Choose one:", false);
      showChoices(result.matches);
    } else {
      selectBuilding(result.matches[0]);
      if (result.fuzzy) {
        showMessage("Showing " + result.matches[0].nameEn + " (closest match to “" + q.trim() + "”).", false);
      }
    }
  });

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
    S.suggestBuildings(q, BUILDINGS, 6).forEach(function (x) {
      if (!line || x.building !== line.building) sugItems.push(x);
    });
    if (!sugItems.length) { hideSuggest(); return; }

    var fuzzy = sugItems.every(function (x) { return x.fuzzy; });
    var html = fuzzy ? '<li class="hint" role="presentation">Did you mean…</li>' : "";
    sugItems.forEach(function (x, i) {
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
    });
    sugList.innerHTML = html;
    sugList.hidden = false;
    input.setAttribute("aria-expanded", "true");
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
    if (x.room) { input.value = x.building.nameKo.replace(/\s*\(.*\)$/, "") + " " + x.room; openRoom(x.building, x.room); }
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

  function selectBuilding(b) {
    current = b;
    clearChoices();
    showMessage(hasLocation(b)
      ? "Showing " + b.nameEn + " on the map."
      : "Found " + b.nameEn + ", but its map position has not been added yet.", false);
    map.pin(b);
    $("building-card").hidden = false;
    $("building-name").textContent = b.nameEn;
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
    var found = S.findRoom(b, room);
    var floor = S.floorFromRoom(room);
    var floorText = floor === null ? "" : (String(floor).charAt(0) === "B" ? "basement " + floor : "Floor " + floor);
    if (found) {
      openDirectory(room);
      showMessage("Room " + found.room.number + " is on Floor " + found.floor + " of " + b.nameEn +
        " (" + found.room.nameEn + ").", false);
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
  }

  // ---------- S2: floor directory ----------
  $("view-directory").addEventListener("click", function () { openDirectory(""); });

  function openDirectory(filter) {
    if (!current || !S.hasDirectory(current)) return;
    $("directory").hidden = false;
    $("room-filter").value = filter || "";
    $("data-badge").textContent = { sample: "Sample data", partial: "Partial list" }[current.dataStatus] || "";
    renderDirectory();
    var d = $("directory");
    if (d.scrollIntoView) d.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("room-filter").addEventListener("input", renderDirectory);

  function renderDirectory() {
    var q = $("room-filter").value;
    var floors = S.filterDirectory(current, q);
    var list = $("floor-list");
    list.innerHTML = floors.map(function (f) {
      return '<li data-floor="' + f.floor + '"><h3>Floor ' + f.floor + "</h3><ul>" +
        f.rooms.map(function (r) {
          return '<li data-room="' + escapeHtml(r.number) + '"><span class="room-no">' +
            escapeHtml(r.number) + "</span><span>" + escapeHtml(r.nameEn) +
            ' <span class="room-ko">' + escapeHtml(r.nameKo) + "</span></span></li>";
        }).join("") + "</ul></li>";
    }).join("");
    var empty = $("dir-empty");
    empty.hidden = floors.length > 0;
    empty.textContent = floors.length ? "" : "No room matches “" + q.trim() + "” in this building.";
  }

  // ---------- Walking directions: my location ----------
  function setRouteInfo(text, isError, ok) {
    var r = $("route-info");
    r.textContent = text;
    r.className = "route-info" + (isError ? " error" : ok ? " ok" : "");
    if (!text || isError) $("route-steps").hidden = true;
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
    var route = R.routeBetween(from, dest, window.INHA_PATHS || { nodes: [], edges: [] });
    map.drawRoute(route, startIsMe);
    var mins = S.walkingMinutes(route.meters);
    if (route.viaPaths) {
      setRouteInfo(S.formatDistance(route.meters) + " · about " + mins + " min walk along campus paths.", false, true);
    } else {
      setRouteInfo("About " + S.formatDistance(route.meters) + " · " + mins + " min (straight line). " +
        (((window.INHA_PATHS || {}).nodes || []).length
          ? "No drawn path reaches this start point, so follow the walkways you see."
          : "Campus walkways have not been added to the app yet, so follow the paths you see."), false, true);
    }
    var ol = $("route-steps");
    ol.innerHTML = "";
    var steps = route.steps.slice(0, 8);
    steps.forEach(function (st, i) {
      var li = document.createElement("li");
      li.textContent = (i === 0 ? "From " + startName + ", head " : "Then ") + DIR_WORDS[st.dir] + " for about " +
        (Math.round(st.meters / 10) * 10 || st.meters) + "\u00a0m";
      ol.appendChild(li);
    });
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
      if (S.distanceMeters(me, dest) > 3000) {
        setRouteInfo("You are " + S.formatDistance(S.distanceMeters(me, dest)) +
          " from campus. Use Kakao Map or Google Maps below to get here first.", false);
        return;
      }
      showRoute(me, dest, true, "your location");
    }, function (err) {
      setRouteInfo(err && err.code === 1
        ? "Location permission was denied. Choose a building in “From” instead."
        : "Could not get your location. Try again outdoors, or choose a building in “From”.", true);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  });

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
    c.type = "button"; c.className = "chip";
    c.textContent = b.shortEn || b.nameEn;
    c.setAttribute("data-id", b.id);
    c.addEventListener("click", function () { $("search-input").value = b.nameEn; selectBuilding(b); });
    return c;
  }

  function renderQuick() {
    var sv = saved.map(byId).filter(Boolean);
    var rc = recent.filter(function (id) { return saved.indexOf(id) < 0; }).map(byId).filter(Boolean).slice(0, 4);
    var sc = $("saved-chips"), rcEl = $("recent-chips");
    sc.innerHTML = ""; rcEl.innerHTML = "";
    sv.forEach(function (b) { sc.appendChild(chip(b)); });
    rc.forEach(function (b) { rcEl.appendChild(chip(b)); });
    $("saved-row").hidden = sv.length === 0;
    $("recent-row").hidden = rc.length === 0;
    $("quick").hidden = sv.length === 0 && rc.length === 0;
  }

  // ---------- My classes ----------
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var classes = load("classes", []) || [];

  $("class-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var c = {
      id: Date.now(),
      name: $("c-name").value.trim(),
      day: parseInt($("c-day").value, 10),
      start: $("c-start").value,
      end: $("c-end").value,
      place: $("c-place").value.trim()
    };
    var err = $("class-error");
    if (!c.name || !c.place || S.minutesOf(c.start) === null) { err.textContent = "Fill in the course, time and room."; err.hidden = false; return; }
    if (S.minutesOf(c.end) !== null && S.minutesOf(c.end) <= S.minutesOf(c.start)) { err.textContent = "The end time must be after the start time."; err.hidden = false; return; }
    if (!placeTarget(c.place)) { err.textContent = "We could not find “" + c.place + "”. Use a building name and room, e.g. 60주년기념관 302."; err.hidden = false; return; }
    err.hidden = true;
    classes.push(c); save("classes", classes);
    $("c-name").value = ""; $("c-place").value = "";
    renderClasses();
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
    var top = $("map-wrap");
    if (top.scrollIntoView) top.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderClasses() {
    var ul = $("class-list");
    ul.innerHTML = "";
    S.sortClasses(classes).forEach(function (c) {
      var li = document.createElement("li");
      var go = document.createElement("button");
      go.type = "button"; go.className = "class-go";
      var when = document.createElement("span"); when.className = "when";
      when.textContent = DAYS[c.day] + " " + c.start + "–" + c.end;
      var what = document.createElement("span"); what.className = "what";
      what.textContent = c.name;
      var where = document.createElement("span"); where.className = "where";
      where.textContent = c.place;
      go.appendChild(when); go.appendChild(what); go.appendChild(where);
      go.addEventListener("click", function () { goToClass(c); });
      var del = document.createElement("button");
      del.type = "button"; del.className = "class-del"; del.setAttribute("aria-label", "Delete " + c.name);
      del.textContent = "✕";
      del.addEventListener("click", function () {
        classes = classes.filter(function (x) { return x.id !== c.id; }); save("classes", classes); renderClasses();
      });
      li.appendChild(go); li.appendChild(del);
      ul.appendChild(li);
    });
    renderNextClass();
  }

  function renderNextClass() {
    var n = S.nextClass(classes, new Date());
    var el = $("next-class");
    if (!n) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = (n.onNow ? "Now: " : "Next class " + S.formatStartsIn(n.startsIn) + ": ") +
      n.cls.name + " · " + n.cls.place + " ›";
    el.onclick = function () { goToClass(n.cls); };
  }
  setInterval(renderNextClass, 60000);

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
      btn.type = "button";
      btn.textContent = b.nameEn + " · " + b.nameKo;
      btn.addEventListener("click", function () { selectBuilding(b); });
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
  if (classes.length) $("classes-panel").open = false;
  window.__inhaMapKind = map.kind; // read by e2e tests
})();
