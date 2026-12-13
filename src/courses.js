/*
 * InhaAssist courses and professors (no DOM). Uses data/courses.js and src/search.js.
 *
 *   parseTime(raw, data)            -> { online, blocks: [{ day, dayIdx, periods, start, end, roomCode, buildingId, room }] }
 *   searchCourses(query, data, max) -> [{ course, score, by: "code" | "title" | "professor" }]
 *   professorsOf(data)              -> [{ name, courses, office, tel }] (offices from data.people)
 *   telLink("032-860-9045")         -> "tel:+82328609045"
 *   searchProfessors(query, data)   -> [{ name, courses, score }]
 *   toClasses(course, data)         -> entries for "My classes"
 */
(function (root) {
  var S = (typeof module !== "undefined" && module.exports) ? require("./search.js") : root.InhaSearch;

  var DAYS = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
  var DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  // Period p starts at firstStart + (p-1) * minutes.
  function periodStart(p, periods) {
    var m = periods.firstStart.split(":");
    var t = parseInt(m[0], 10) * 60 + parseInt(m[1], 10) + (p - 1) * periods.minutes;
    return pad(Math.floor(t / 60)) + ":" + pad(t % 60);
  }
  function periodEnd(p, periods) { return periodStart(p + 1, periods); }

  // "60주년-511" -> { buildingId: "B60", room: "511" }
  function parseRoom(code, data) {
    var c = String(code || "").trim();
    for (var i = 0; i < data.locations.length; i++) {
      var L = data.locations[i];
      if (c.indexOf(L.prefix) === 0) return { buildingId: L.building, room: (L.wingLetter || "") + c.slice(L.prefix.length), wing: L.wing || null, label: L.label || null };
    }
    return { buildingId: null, room: c, wing: null, label: null };
  }

  // Portal format: "MON1,MON2,MON3,WED1,WED2,WED3(60주년-511)", rooms per segment, segments split by "/".
  // Typos like "/WEDWED13" are tolerated (the last three letters before the number are the day).
  function parseTime(raw, data) {
    var text = String(raw || "").trim();
    if (/WEB\)?$/i.test(text) || /^CEL\d/i.test(text)) return { online: true, blocks: [] };
    var blocks = [];
    text.split("/").forEach(function (seg) {
      var m = seg.trim().match(/^(.*)\(([^)]*)\)\s*$/);
      if (!m) return;
      var where = parseRoom(m[2], data);
      var byDay = {};
      m[1].split(",").forEach(function (tok) {
        var t = tok.trim().toUpperCase().match(/([A-Z]{3})(\d+)$/);
        if (!t || !(t[1] in DAYS)) return;
        (byDay[t[1]] = byDay[t[1]] || []).push(parseInt(t[2], 10));
      });
      Object.keys(byDay).forEach(function (d) {
        var ps = byDay[d].sort(function (a, b) { return a - b; });
        // split into runs of consecutive periods
        var run = [ps[0]];
        for (var i = 1; i <= ps.length; i++) {
          if (i < ps.length && ps[i] === ps[i - 1] + 1) { run.push(ps[i]); continue; }
          blocks.push({
            day: d, dayIdx: DAYS[d], periods: run.slice(),
            start: periodStart(run[0], data.periods), end: periodEnd(run[run.length - 1], data.periods),
            roomCode: m[2].trim(), buildingId: where.buildingId, room: where.room, wing: where.wing, label: where.label
          });
          if (i < ps.length) run = [ps[i]];
        }
      });
    });
    blocks.sort(function (a, b) { return ((a.dayIdx + 6) % 7) - ((b.dayIdx + 6) % 7) || a.periods[0] - b.periods[0]; });
    return { online: false, blocks: blocks };
  }

  // "Mon 09:00–10:30 (periods 1–3)"
  function formatBlock(b) {
    var p = b.periods.length > 1 ? "periods " + b.periods[0] + "–" + b.periods[b.periods.length - 1] : "period " + b.periods[0];
    return DAY_NAMES[b.dayIdx] + " " + b.start + "–" + b.end + " (" + p + ")";
  }

  function normCode(s) { return String(s || "").toLowerCase().replace(/[\s\-_]/g, ""); }

  // Courses matching a query by course number, title or professor, best first.
  function searchCourses(query, data, max) {
    var q = String(query || "").trim();
    if (!q) return [];
    var qc = normCode(q), out = [];
    data.courses.forEach(function (c) {
      var best = 0, by = null;
      var id = normCode(c.id), code = normCode(c.code);
      if (/\d/.test(qc) && qc.length >= 3 && (id.indexOf(qc) === 0 || code.indexOf(qc) === 0)) {
        best = id === qc || code === qc ? 100 : 95; by = "code";
      }
      var t = S.scoreName(q, c.title);
      if (t > best) { best = t; by = "title"; }
      c.professors.forEach(function (p) {
        var s = S.scoreName(q, p) - 2; // a title match wins over a name match of the same strength
        if (s > best) { best = s; by = "professor"; }
      });
      if (best > 0) out.push({ course: c, score: best, by: by });
    });
    out.sort(function (a, b) { return b.score - a.score || (a.course.id < b.course.id ? -1 : 1); });
    if (out.length && out[0].score >= 60) out = out.filter(function (x) { return x.score >= 60; });
    return out.slice(0, max || 50);
  }

  // Professors from the course list, joined with data.people (offices, data/professors.js):
  // { name, courses, office, tel, email, lab, title, major } – office "" when the faculty page lists none,
  // undefined when the professor is not on the faculty pages we have. People with no course
  // this semester are listed too (courses: []).
  function professorsOf(data) {
    var map = {};
    data.courses.forEach(function (c) {
      c.professors.forEach(function (p) {
        var k = p.toLowerCase();
        if (!map[k]) map[k] = { name: p, courses: [] };
        map[k].courses.push(c);
      });
    });
    (data.people || []).forEach(function (person) {
      var k = person.name.toLowerCase();
      if (!map[k]) map[k] = { name: person.name, courses: [] };
      map[k].office = person.office || "";
      map[k].tel = person.tel || "";
      map[k].email = person.email || "";
      map[k].lab = person.lab || "";
      map[k].title = person.title || "Professor";
      map[k].major = person.major || null;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  // "032-860-9045" -> "tel:+82328609045" (Korean numbers without the leading 0, with +82)
  function telLink(tel) {
    var d = String(tel || "").replace(/[^\d+]/g, "");
    if (!d) return "";
    if (d.indexOf("+") === 0) return "tel:" + d;
    return "tel:+82" + d.replace(/^0/, "");
  }

  function searchProfessors(query, data, max) {
    var q = String(query || "").trim();
    if (!q) return [];
    var out = professorsOf(data).map(function (p) {
      return { name: p.name, courses: p.courses, score: S.scoreName(q, p.name) };
    }).filter(function (x) { return x.score > 0; });
    out.sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name); });
    if (out.length && out[0].score >= 60) out = out.filter(function (x) { return x.score >= 60; });
    return out.slice(0, max || 20);
  }

  function coursesFor(data, major, year) {
    return data.courses.filter(function (c) {
      return (!major || c.majors.indexOf(major) >= 0) && (!year || c.year === year);
    }).sort(function (a, b) {
      var ya = a.year === "ALL" ? 0 : +a.year, yb = b.year === "ALL" ? 0 : +b.year;
      return ya - yb || (a.id < b.id ? -1 : 1);
    });
  }

  // One "My classes" entry per day block. The place is the portal room code ("M-224"),
  // which the app's timetable-line search understands.
  function toClasses(course, data) {
    var t = parseTime(course.time, data);
    return t.blocks.map(function (b, i) {
      return {
        id: course.id + "-" + i, name: course.code + " " + course.title,
        day: b.dayIdx, start: b.start, end: b.end, place: b.roomCode, courseId: course.id
      };
    });
  }

  var api = {
    parseTime: parseTime, parseRoom: parseRoom, formatBlock: formatBlock, periodStart: periodStart,
    searchCourses: searchCourses, professorsOf: professorsOf, searchProfessors: searchProfessors,
    coursesFor: coursesFor, toClasses: toClasses, telLink: telLink, DAY_NAMES: DAY_NAMES
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaCourses = api;
})(this);
