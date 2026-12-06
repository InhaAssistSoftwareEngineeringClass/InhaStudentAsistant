/*
 * InhaAssist timetable helpers (no DOM).
 *
 *   clashes(classes, added)         -> [{ added, existing }] pairs that overlap in time
 *   clashIds(classes)               -> { id: true } for every class that overlaps another
 *   lanes(dayClasses)               -> [{ cls, lane, lanes }] side-by-side columns for the grid
 *   gridRange(classes)              -> { from, to } whole hours to draw (at least 09:00–18:00)
 *   freeTogether(lists, day, opts)  -> [{ start, end, minutes }] when everyone is free that day
 *   emptyRooms(courseData, day, hhmm, parseTime) -> [{ roomCode, buildingId, room, freeUntil }]
 *   encodeShare(classes) / decodeShare(text) -> short text for a link or QR code, and back
 *
 * A class is { id, name, day (0 = Sun), start "HH:MM", end "HH:MM", place }.
 */
(function (root) {
  function min(hhmm) {
    var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }
  function hhmm(m) { return (m < 600 ? "0" : "") + Math.floor(m / 60) + ":" + (m % 60 < 10 ? "0" : "") + (m % 60); }

  function overlap(a, b) {
    return a.day === b.day && min(a.start) < min(b.end) && min(b.start) < min(a.end);
  }

  function clashes(classes, added) {
    var out = [];
    (added || []).forEach(function (n) {
      (classes || []).forEach(function (c) {
        if (c.id !== n.id && overlap(c, n)) out.push({ added: n, existing: c });
      });
    });
    return out;
  }

  function clashIds(classes) {
    var ids = {};
    for (var i = 0; i < classes.length; i++)
      for (var j = i + 1; j < classes.length; j++)
        if (overlap(classes[i], classes[j])) { ids[classes[i].id] = true; ids[classes[j].id] = true; }
    return ids;
  }

  // Overlapping classes on one day share the column width: each gets a lane.
  function lanes(dayClasses) {
    var list = dayClasses.slice().sort(function (a, b) { return min(a.start) - min(b.start); });
    var out = [], group = [], groupEnd = -1, laneEnds = [];
    function flush() { group.forEach(function (g) { g.lanes = laneEnds.length; }); group = []; laneEnds = []; }
    list.forEach(function (c) {
      var s = min(c.start), e = min(c.end);
      if (s >= groupEnd) { flush(); groupEnd = -1; }
      var lane = 0;
      while (lane < laneEnds.length && laneEnds[lane] > s) lane++;
      laneEnds[lane] = e;
      var item = { cls: c, lane: lane, lanes: 1 };
      group.push(item); out.push(item);
      groupEnd = Math.max(groupEnd, e);
    });
    flush();
    return out;
  }

  function gridRange(classes) {
    var from = 9 * 60, to = 18 * 60;
    (classes || []).forEach(function (c) {
      var s = min(c.start), e = min(c.end);
      if (s !== null) from = Math.min(from, Math.floor(s / 60) * 60);
      if (e !== null) to = Math.max(to, Math.ceil(e / 60) * 60);
    });
    return { from: from, to: to };
  }

  // Times on `day` (between opts.from and opts.to, default 09:00–21:00) when nobody in
  // `lists` (one class list per person) has a class, at least opts.minMinutes long (30).
  function freeTogether(lists, day, opts) {
    opts = opts || {};
    var from = min(opts.from || "09:00"), to = min(opts.to || "21:00"), need = opts.minMinutes || 30;
    var busy = [];
    lists.forEach(function (l) {
      (l || []).forEach(function (c) {
        if (c.day !== day) return;
        var s = Math.max(min(c.start), from), e = Math.min(min(c.end), to);
        if (e > s) busy.push([s, e]);
      });
    });
    busy.sort(function (a, b) { return a[0] - b[0]; });
    var out = [], t = from;
    busy.forEach(function (b) {
      if (b[0] - t >= need) out.push({ start: hhmm(t), end: hhmm(b[0]), minutes: b[0] - t });
      t = Math.max(t, b[1]);
    });
    if (to - t >= need) out.push({ start: hhmm(t), end: hhmm(to), minutes: to - t });
    return out;
  }

  // Rooms used by the courses in the data that have no class at `time` on `day`.
  // freeUntil: start of the next class in that room that day, or null.
  function emptyRooms(data, day, time, parseTime) {
    var t = min(time), rooms = {};
    data.courses.forEach(function (c) {
      parseTime(c.time, data).blocks.forEach(function (b) {
        if (!b.buildingId) return;
        var r = rooms[b.roomCode] || (rooms[b.roomCode] = { roomCode: b.roomCode, buildingId: b.buildingId, room: b.room, label: b.label, wing: b.wing, busy: [] });
        if (b.dayIdx === day) r.busy.push([min(b.start), min(b.end)]);
      });
    });
    return Object.keys(rooms).map(function (k) { return rooms[k]; }).filter(function (r) {
      return !r.busy.some(function (b) { return b[0] <= t && t < b[1]; });
    }).map(function (r) {
      var next = r.busy.filter(function (b) { return b[0] > t; }).sort(function (a, b) { return a[0] - b[0]; })[0];
      return { roomCode: r.roomCode, buildingId: r.buildingId, room: r.room, label: r.label, wing: r.wing,
               freeUntil: next ? hhmm(next[0]) : null };
    }).sort(function (a, b) {
      // longest free first, then by building and room
      var fa = a.freeUntil ? min(a.freeUntil) : 9999, fb = b.freeUntil ? min(b.freeUntil) : 9999;
      return fb - fa || (a.roomCode < b.roomCode ? -1 : 1);
    });
  }

  // ---------- Sharing ----------
  // Compact JSON [[name, day, startMin, durMin, place], ...] as URL-safe base64 of UTF-8.
  function toB64(str) {
    if (typeof Buffer !== "undefined") return Buffer.from(str, "utf8").toString("base64");
    return btoa(unescape(encodeURIComponent(str)));
  }
  function fromB64(b64) {
    if (typeof Buffer !== "undefined") return Buffer.from(b64, "base64").toString("utf8");
    return decodeURIComponent(escape(atob(b64)));
  }
  function encodeShare(classes) {
    var rows = (classes || []).map(function (c) {
      var s = min(c.start), e = min(c.end);
      return [String(c.name).slice(0, 60), c.day, s, e - s, String(c.place || "").slice(0, 40)];
    });
    return toB64(JSON.stringify([1, rows])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeShare(text) {
    try {
      var b64 = String(text || "").trim().replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      var v = JSON.parse(fromB64(b64));
      if (!Array.isArray(v) || v[0] !== 1 || !Array.isArray(v[1])) return null;
      var out = [];
      v[1].slice(0, 60).forEach(function (r, i) {
        if (!Array.isArray(r) || r.length < 5) return;
        var day = +r[1], s = +r[2], d = +r[3];
        if (!(day >= 0 && day <= 6) || !(s >= 0 && s < 1440) || !(d > 0 && s + d <= 1440)) return;
        out.push({ id: "f" + i, name: String(r[0]).slice(0, 60), day: day, start: hhmm(s), end: hhmm(s + d), place: String(r[4]).slice(0, 40) });
      });
      return out;
    } catch (e) { return null; }
  }

  var api = { clashes: clashes, clashIds: clashIds, lanes: lanes, gridRange: gridRange, freeTogether: freeTogether,
              emptyRooms: emptyRooms, encodeShare: encodeShare, decodeShare: decodeShare, min: min, hhmm: hhmm };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaTimetable = api;
})(this);
