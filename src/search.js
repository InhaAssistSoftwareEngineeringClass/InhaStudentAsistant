/*
 * InhaAssist core logic (no DOM). Shared by the browser UI and the Node tests.
 *
 *   searchBuildings(query, buildings) -> { status, matches }
 *     status: "found" | "multiple" | "not-found" | "empty"
 *   filterDirectory(building, query)  -> floors[] containing only matching rooms
 *   hasDirectory(building)            -> boolean (floor data available?)
 */
(function (root) {
  // Lowercase, Unicode-normalise, drop spaces and punctuation so that
  // "60th Anniversary Hall", "60th-anniversary hall" and "60thanniversaryhall"
  // all compare equal. Korean characters are kept.
  function normalize(text) {
    return String(text == null ? "" : text)
      .normalize("NFC")
      .toLowerCase()
      .replace(/[\s\-_.,()'"/]+/g, "");
  }

  function namesOf(b) {
    return [b.id, b.nameEn, b.nameKo].concat(b.aliases || []);
  }

  // Score how well a query matches one building: 3 exact, 2 prefix, 1 contains.
  function score(building, q) {
    var best = 0;
    namesOf(building).forEach(function (name) {
      var n = normalize(name);
      if (!n) return;
      if (n === q) best = Math.max(best, 3);
      else if (n.indexOf(q) === 0) best = Math.max(best, 2);
      else if (q.length >= 2 && n.indexOf(q) !== -1) best = Math.max(best, 1);
    });
    return best;
  }

  function searchBuildings(query, buildings) {
    var q = normalize(query);
    if (!q) return { status: "empty", matches: [] };

    var scored = buildings
      .map(function (b) { return { b: b, s: score(b, q) }; })
      .filter(function (x) { return x.s > 0; })
      .sort(function (a, z) { return z.s - a.s; });

    if (scored.length === 0) return { status: "not-found", matches: [] };

    // One clear winner (only match, or the only exact match) -> pin it.
    var top = scored[0].s;
    var tied = scored.filter(function (x) { return x.s === top; });
    if (scored.length === 1 || (top === 3 && tied.length === 1)) {
      return { status: "found", matches: [scored[0].b] };
    }
    return { status: "multiple", matches: scored.map(function (x) { return x.b; }) };
  }

  function hasDirectory(building) {
    return !!(building && building.floors && building.floors.length > 0);
  }

  // Keep floor order; within each floor keep rooms whose number starts with the
  // query, or whose English/Korean name contains it. Floors with no match are
  // removed. An empty query returns the full directory.
  function filterDirectory(building, query) {
    if (!hasDirectory(building)) return [];
    var q = normalize(query);
    return building.floors
      .map(function (f) {
        var rooms = f.rooms.filter(function (r) {
          if (!q) return true;
          return normalize(r.number).indexOf(q) === 0 ||
                 normalize(r.nameEn).indexOf(q) !== -1 ||
                 normalize(r.nameKo).indexOf(q) !== -1;
        });
        return { floor: f.floor, rooms: rooms };
      })
      .filter(function (f) { return f.rooms.length > 0; })
      .sort(function (a, z) { return a.floor - z.floor; });
  }

  // ---------- Schedule lines: "60주년기념관 302", "2남301", "Hi-Tech 232" ----------

  // True when the text is exactly one of a building's names or aliases.
  function isExactBuildingName(text, buildings) {
    var q = normalize(text);
    return !!q && buildings.some(function (b) {
      return namesOf(b).some(function (n) { return normalize(n) === q; });
    });
  }

  // Split a timetable entry into building + room. The room is the last token:
  // 2–4 digits with an optional letter before or after (302, 1205, B102, 502B).
  // Returns { building, room } or null when the text is not "building + room".
  function parseScheduleLine(text, buildings) {
    var raw = String(text == null ? "" : text).trim();
    if (!raw || isExactBuildingName(raw, buildings)) return null;
    var m = raw.match(/^(.*?)[\s\-_.:#]*([A-Za-z]?\d{2,4}[A-Za-z]?)(?:\s*호)?$/);
    if (!m || !m[1].trim()) return null;
    var r = searchBuildings(m[1], buildings);
    if (r.status !== "found") return null;
    return { building: r.matches[0], room: m[2].toUpperCase() };
  }

  // Korean room numbers usually start with the floor: 302 -> 3, 1205 -> 12,
  // B102 -> "B1" (basement). Returns null when it cannot tell.
  function floorFromRoom(room) {
    var s = String(room || "").toUpperCase();
    var b = s.match(/^B(\d)/);
    if (b) return "B" + b[1];
    var d = s.match(/(\d{3,4})/);
    if (!d) return null;
    return parseInt(d[1].slice(0, d[1].length - 2), 10) || null;
  }

  // Find a room in a building's directory by its number (exact, case-insensitive).
  function findRoom(building, room) {
    if (!hasDirectory(building)) return null;
    var want = normalize(room);
    for (var i = 0; i < building.floors.length; i++) {
      var f = building.floors[i];
      for (var j = 0; j < f.rooms.length; j++) {
        if (normalize(f.rooms[j].number) === want) return { floor: f.floor, room: f.rooms[j] };
      }
    }
    return null;
  }

  // ---------- Directions ----------

  // Straight-line distance in metres (haversine formula).
  function distanceMeters(a, b) {
    var R = 6371000, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Walking time at about 80 m per minute (4.8 km/h). Paths are longer than the
  // straight line, so the UI calls this "about". Minimum 1 minute.
  function walkingMinutes(meters) {
    return Math.max(1, Math.round(meters / 80));
  }

  // "120 m" or "1.4 km".
  function formatDistance(meters) {
    return meters < 1000 ? Math.round(meters / 10) * 10 + " m" : (meters / 1000).toFixed(1) + " km";
  }

  // Links that open walking directions to the building in a maps app or site.
  function directionsLinks(b) {
    return {
      kakao: "https://map.kakao.com/link/to/" + encodeURIComponent(b.nameKo) + "," + b.lat + "," + b.lng,
      google: "https://www.google.com/maps/dir/?api=1&destination=" + b.lat + "," + b.lng + "&travelmode=walking"
    };
  }

  // ---------- Saved and recent places (lists of building ids) ----------

  function toggleSaved(list, id) {
    var l = (list || []).slice();
    var i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    return l;
  }

  // Most recent first, no duplicates, at most `max` entries.
  function addRecent(list, id, max) {
    var l = (list || []).filter(function (x) { return x !== id; });
    l.unshift(id);
    return l.slice(0, max || 5);
  }

  // ---------- My classes ----------
  // A class: { id, name, day (0=Sun..6=Sat), start "HH:MM", end "HH:MM", place "60주년기념관 302" }

  function minutesOf(hhmm) {
    var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }

  // The class that is on now or comes next within the coming week.
  // Returns { cls, startsIn (minutes, 0 if on now), onNow } or null.
  function nextClass(classes, now) {
    var nowMin = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes();
    var best = null;
    (classes || []).forEach(function (c) {
      var s = minutesOf(c.start), e = minutesOf(c.end);
      if (s === null || c.day == null) return;
      var start = c.day * 1440 + s, end = c.day * 1440 + (e === null ? s + 75 : e);
      var onNow = nowMin >= start && nowMin < end;
      var diff = onNow ? 0 : (start - nowMin + 7 * 1440) % (7 * 1440);
      if (!best || diff < best.startsIn) best = { cls: c, startsIn: diff, onNow: onNow };
    });
    return best;
  }

  // Classes ordered Monday→Sunday, then by start time.
  function sortClasses(classes) {
    return (classes || []).slice().sort(function (a, b) {
      var da = (a.day + 6) % 7, db = (b.day + 6) % 7; // Monday first
      return da - db || (minutesOf(a.start) || 0) - (minutesOf(b.start) || 0);
    });
  }

  // "in 25 min", "in 2 h 5 min", "tomorrow", "in 3 days"
  function formatStartsIn(min) {
    if (min <= 0) return "now";
    if (min < 60) return "in " + min + " min";
    if (min < 24 * 60) {
      var h = Math.floor(min / 60), m = min % 60;
      return "in " + h + " h" + (m ? " " + m + " min" : "");
    }
    var d = Math.round(min / 1440);
    return d <= 1 ? "tomorrow" : "in " + d + " days";
  }

  var api = {
    normalize: normalize,
    searchBuildings: searchBuildings,
    filterDirectory: filterDirectory,
    hasDirectory: hasDirectory,
    parseScheduleLine: parseScheduleLine,
    floorFromRoom: floorFromRoom,
    findRoom: findRoom,
    distanceMeters: distanceMeters,
    walkingMinutes: walkingMinutes,
    formatDistance: formatDistance,
    directionsLinks: directionsLinks,
    toggleSaved: toggleSaved,
    addRecent: addRecent,
    nextClass: nextClass,
    sortClasses: sortClasses,
    formatStartsIn: formatStartsIn,
    minutesOf: minutesOf
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.InhaSearch = api;
  }
})(this);
