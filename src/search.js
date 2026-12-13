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

  // ---------- Matching ----------
  // Scores for one name (higher is better):
  //   100 exact name            "library"
  //    90 name starts with it   "lib", "60주년"
  //    80 every typed word starts a word of the name, any order
  //                             "anniv hall", "build 5", "hi te", "second dorm"
  //    60 name contains it      "tech" in "Hi-Tech Center"
  //  30-49 small spelling mistakes in words of 4+ letters
  //                             "libary", "anniversery", "studnt center"
  var EXACT = 100, PREFIX = 90, WORDS = 80, CONTAINS = 60, FUZZY = 50;

  function wordsOf(text) {
    return String(text == null ? "" : text).normalize("NFC").toLowerCase()
      .split(/[\s\-_.,()'"\/·#&]+/).filter(Boolean);
  }

  // Edit distance with swaps (optimal string alignment), stopping early above `max`.
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev2 = null, prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var rowMin = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }

  // How many typos we forgive: none under 4 letters, 1 up to 6, 2 from 7.
  // Numbers must always be typed exactly ("Building 5" is not "Building 1").
  function allowedTypos(word) {
    if (/\d/.test(word)) return 0;
    return word.length < 4 ? 0 : word.length <= 6 ? 1 : 2;
  }

  // Each typed word must match a different word of the name: as a prefix, or
  // (for longer words) within a few typos of the word or of its start.
  // Returns { typos, inOrder } or null.
  function matchWords(qWords, nWords) {
    var used = [], typos = 0, lastIdx = -1, inOrder = true;
    for (var i = 0; i < qWords.length; i++) {
      var qw = qWords[i], best = -1, bestD = 99;
      for (var j = 0; j < nWords.length; j++) {
        if (used[j]) continue;
        var nw = nWords[j], d;
        if (nw.indexOf(qw) === 0) d = 0;
        else {
          var max = allowedTypos(qw);
          if (!max) continue;
          d = Math.min(editDistance(qw, nw, max), editDistance(qw, nw.slice(0, qw.length), max));
          if (d > max) continue;
        }
        if (d < bestD) { bestD = d; best = j; }
      }
      if (best < 0) return null;
      used[best] = true; typos += bestD;
      if (best < lastIdx) inOrder = false;
      lastIdx = best;
    }
    return { typos: typos, inOrder: inOrder };
  }

  function scoreName(query, name) {
    var q = normalize(query), n = normalize(name);
    if (!q || !n) return 0;
    if (n === q) return EXACT;
    if (n.indexOf(q) === 0) return PREFIX;
    var m = matchWords(wordsOf(query), wordsOf(name));
    if (m && m.typos === 0) return WORDS + (m.inOrder ? 2 : 0);
    if (q.length >= 2 && n.indexOf(q) !== -1) return CONTAINS;
    if (m) return Math.max(30, FUZZY - 1 - m.typos * 5 + (m.inOrder ? 1 : 0));
    // Whole query as one word against the name written without spaces ("hitec" vs "hitech")
    var max = allowedTypos(q);
    if (max && editDistance(q, n.slice(0, q.length), max) <= max) return FUZZY - 5;
    return 0;
  }

  // Best-matching buildings for what has been typed so far, best first.
  // [{ building, score, matchedName, fuzzy }]
  function suggestBuildings(query, buildings, max) {
    if (!normalize(query)) return [];
    var out = [];
    buildings.forEach(function (b) {
      var best = 0, matched = null;
      [b.nameEn, b.shortEn, b.nameKo].concat(b.aliases || [], [b.id]).forEach(function (name) {
        if (!name) return;
        var s = scoreName(query, name);
        if (s > best) { best = s; matched = name; }
      });
      if (best > 0) out.push({ building: b, score: best, matchedName: matched, fuzzy: best < CONTAINS });
    });
    out.sort(function (a, z) { return z.score - a.score || (a.building.mapNo || 99) - (z.building.mapNo || 99); });
    // When there are real matches, hide the guesses based on spelling mistakes.
    if (out.length && !out[0].fuzzy) out = out.filter(function (x) { return !x.fuzzy; });
    return out.slice(0, max || 8);
  }

  // Search on submit: one clear winner opens directly; otherwise a list to choose from.
  //   status: "found" | "multiple" | "not-found" | "empty"; fuzzy: true when it was a spelling guess
  function searchBuildings(query, buildings) {
    if (!normalize(query)) return { status: "empty", matches: [] };
    var s = suggestBuildings(query, buildings, 50);
    if (!s.length) return { status: "not-found", matches: [] };
    var top = s[0], second = s[1];
    var clear = !second || top.score - second.score >= 10 || (top.score === EXACT && second.score < EXACT);
    if (clear) return { status: "found", matches: [top.building], fuzzy: top.fuzzy };
    return { status: "multiple", matches: s.map(function (x) { return x.building; }), fuzzy: top.fuzzy };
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
  // Course numbers ("ISE4133", "IGS1931-002") are not timetable rooms.
  function looksLikeCourseCode(text) {
    return /^[A-Za-z]{3}\s*-?\s*\d{4}(\s*-\s*\d{3})?$/.test(String(text || "").trim());
  }

  function parseScheduleLine(text, buildings) {
    var raw = String(text == null ? "" : text).trim();
    if (!raw || isExactBuildingName(raw, buildings) || looksLikeCourseCode(raw)) return null;
    var m = raw.match(/^(.*?)[\s\-_.:#]*([A-Za-z]?\d{2,4}[A-Za-z]?)(?:\s*호)?$/);
    if (!m || !m[1].trim()) return null;
    // Portal codes like "5E116A": the letter belongs to the building ("5E" = Building #5 East).
    if (/^[A-Za-z]/.test(m[2]) && isExactBuildingName(m[1] + m[2].charAt(0), buildings)) {
      m = [m[0], m[1] + m[2].charAt(0), m[2].slice(1)];
    }
    // The building part must really name a building (whole name, start of the name or of
    // its words), not just appear inside one ("IS" in "Tennis"), and be the clear best.
    var sg = suggestBuildings(m[1], buildings, 2);
    if (!sg.length || sg[0].score < WORDS || (sg[1] && sg[1].score === sg[0].score)) return null;
    var room = m[2].toUpperCase();
    // Buildings whose wings number their rooms separately (Building #5): keep the wing as a letter,
    // "5S307" / "5남 307" / "5호관 남관 307" -> "S307", "5E116A" -> "E116A".
    if (sg[0].building.wingRooms && /^\d/.test(room)) {
      var w = wingOf(m[1]);
      if (w) room = w + room;
    }
    return { building: sg[0].building, room: room };
  }

  var WING_KO = { "동": "E", "남": "S", "서": "W", "북": "N" };
  function wingOf(text) {
    var t = String(text || "").trim().replace(/관$/, "");
    var latin = t.match(/\d\s*([ESNW])$/i);
    if (latin) return latin[1].toUpperCase();
    var ko = t.charAt(t.length - 1);
    return WING_KO[ko] || null;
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
    var byWing = [];
    for (var i = 0; i < building.floors.length; i++) {
      var f = building.floors[i];
      for (var j = 0; j < f.rooms.length; j++) {
        var n = normalize(f.rooms[j].number);
        if (n === want) return { floor: f.floor, room: f.rooms[j] };
        // "307" in a building whose rooms carry a wing letter ("S307"): use it when only one wing has it
        if (building.wingRooms && n.slice(1) === want && /^[eswn]$/.test(n.charAt(0))) byWing.push({ floor: f.floor, room: f.rooms[j] });
      }
    }
    return byWing.length === 1 ? byWing[0] : null;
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
    suggestBuildings: suggestBuildings,
    scoreName: scoreName,
    editDistance: editDistance,
    filterDirectory: filterDirectory,
    hasDirectory: hasDirectory,
    parseScheduleLine: parseScheduleLine,
    looksLikeCourseCode: looksLikeCourseCode,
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
