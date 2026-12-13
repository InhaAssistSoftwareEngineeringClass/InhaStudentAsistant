/*
 * InhaAssist automatic timetable (no DOM). Uses data/courses.js and parseTime from src/courses.js.
 *
 *   plan(data, prefs, parseTime) -> { plans, partial, counts }
 *
 * prefs = {
 *   major: "ISE" | "IBT", year: 1..4,
 *   minCredits: 15, maxCredits: 18,
 *   days: [1, 2, 3, 4, 5]            days the student can come (0 = Sun),
 *   from: "09:00", to: "18:00"       every class must start and end inside these hours,
 *   taken: ["GEB1109", ...]          course numbers already passed (all sections are skipped),
 *   keep: ["ISE2101-001", ...]       courses already chosen (in every plan, counted in the credits),
 *   busy: [{ day, start, end }]      other times that must stay free (e.g. personal classes),
 *   maxPlans: 3
 * }
 *
 * A plan is { courses: [{ course, blocks, why, priority, kept }], credits, days, freeDays, score }.
 * plans: the best timetables with no time clashes and credits between min and max, best first;
 *        each plan has a different set of courses.
 * partial: when no timetable reaches minCredits, the one with the most credits that fits.
 * counts: { candidates, taken, outside, ahead, otherMajor } numbers of course numbers left out and why.
 *
 * How plans are ranked: required courses of the student's year first, then required courses of
 * earlier years not taken yet, foundation courses, then electives; one year ahead only as
 * electives would be. More than one year ahead is left out. Among equal choices, fewer days on
 * campus and shorter gaps between classes win.
 */
(function (root) {
  var TYPE = {
    "General Education-Required": { w: 30, label: "Required" },
    "Major-Required": { w: 30, label: "Required" },
    "Major-Foundation": { w: 24, label: "Foundation" },
    "Major-Elective": { w: 10, label: "Elective" }
  };
  var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var NODE_LIMIT = 200000;

  function mins(hhmm) {
    var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }

  // How much a course matters for this student, and a short reason to show. null = leave it out.
  function priority(course, year) {
    var t = TYPE[course.type] || { w: 8, label: "Course" };
    var required = t.w >= 24;
    if (course.year === "ALL") return { p: t.w + 10, why: t.label + ", any year" };
    var cy = parseInt(course.year, 10);
    if (!(cy > 0) || !(year > 0)) return { p: t.w, why: t.label };
    if (cy === year) return { p: t.w + 20, why: t.label + ", Year " + cy };
    if (cy < year) return required ? { p: t.w + 15, why: t.label + ", Year " + cy + " (not taken yet)" }
                                   : { p: t.w + 4, why: t.label + ", Year " + cy };
    if (cy === year + 1) return { p: Math.min(t.w, 10), why: t.label + ", Year " + cy + " (one year ahead)" };
    return null;
  }

  function overlaps(a, list) {
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (a.day === b.day && a.s < b.e && b.s < a.e) return true;
    }
    return false;
  }

  function blocksOf(course, data, parseTime) {
    var t = parseTime(course.time, data);
    return t.blocks.map(function (b) {
      return { day: b.dayIdx, s: mins(b.start), e: mins(b.end), start: b.start, end: b.end, roomCode: b.roomCode, periods: b.periods };
    });
  }

  // Among plans with the same courses: fewer days and shorter waits between classes are better.
  function compactness(blocks) {
    var byDay = {}, days = 0, gap = 0;
    blocks.forEach(function (b) { (byDay[b.day] = byDay[b.day] || []).push(b); });
    Object.keys(byDay).forEach(function (d) {
      days++;
      var l = byDay[d].sort(function (a, b) { return a.s - b.s; });
      for (var i = 1; i < l.length; i++) gap += Math.max(0, l[i].s - l[i - 1].e);
    });
    return days * 4 + gap / 30; // 4 points a day, 1 point for each half hour of waiting
  }

  function plan(data, prefs, parseTime) {
    prefs = prefs || {};
    var year = parseInt(prefs.year, 10) || 1;
    var minC = Math.max(0, parseInt(prefs.minCredits, 10) || 0);
    var maxC = Math.max(minC, parseInt(prefs.maxCredits, 10) || 18);
    var days = {}; (prefs.days || [1, 2, 3, 4, 5]).forEach(function (d) { days[d] = true; });
    var from = mins(prefs.from) == null ? 0 : mins(prefs.from);
    var to = mins(prefs.to) == null ? 24 * 60 : mins(prefs.to);
    var taken = {}; (prefs.taken || []).forEach(function (c) { taken[String(c).toUpperCase()] = true; });
    var keepIds = {}; (prefs.keep || []).forEach(function (id) { keepIds[id] = true; });
    var busy = (prefs.busy || []).map(function (b) { return { day: b.day, s: mins(b.start), e: mins(b.end) }; })
      .filter(function (b) { return b.s != null && b.e != null; });
    var maxPlans = prefs.maxPlans || 3;
    var counts = { candidates: 0, taken: 0, outside: 0, ahead: 0, otherMajor: 0 };

    // Courses already chosen: in every plan, their times are busy, their numbers are not suggested again.
    var kept = [], keptCodes = {}, keptCredits = 0, fixed = busy.slice();
    data.courses.forEach(function (c) {
      if (!keepIds[c.id] || keptCodes[c.code]) return;
      var bl = blocksOf(c, data, parseTime);
      var pr = priority(c, year) || { p: 0, why: (TYPE[c.type] || { label: "Course" }).label };
      kept.push({ course: c, blocks: bl, why: pr.why, priority: pr.p, kept: true });
      keptCodes[c.code] = true; keptCredits += c.credits;
      fixed = fixed.concat(bl);
    });

    // One group per course number; each group has the sections that fit the student's days and hours.
    var groups = {}, order = [], seen = {};
    data.courses.forEach(function (c) {
      if (keptCodes[c.code]) return;
      var code = c.code.toUpperCase();
      var first = !seen[code]; seen[code] = true;
      if (c.majors.indexOf(prefs.major) < 0) { if (first) counts.otherMajor++; return; }
      if (taken[code]) { if (first) counts.taken++; return; }
      var pr = priority(c, year);
      if (!pr) { if (first) counts.ahead++; return; }
      var bl = blocksOf(c, data, parseTime);
      var fits = bl.every(function (b) { return days[b.day] && b.s >= from && b.e <= to && !overlaps(b, fixed); });
      if (!groups[code]) { groups[code] = { code: code, sections: [], p: pr.p, why: pr.why, credits: c.credits }; order.push(code); }
      if (fits) groups[code].sections.push({ course: c, blocks: bl });
    });
    var list = order.map(function (k) { return groups[k]; });
    list.forEach(function (g) { if (!g.sections.length) counts.outside++; });
    list = list.filter(function (g) { return g.sections.length; });
    counts.candidates = list.length;
    // value of a course: its priority, scaled by its credits (a 1-credit course counts a third of a 3-credit one)
    list.forEach(function (g) { g.v = g.p * g.credits / 3; });
    list.sort(function (a, b) { return b.v - a.v || b.credits - a.credits || (a.code < b.code ? -1 : 1); });

    // Depth-first search: for each course number take one section or skip it.
    var best = [], bestByKey = {}, partial = null, nodes = 0;
    var chosen = [], chosenBlocks = fixed.slice();

    var minLeft = [];
    for (var m = list.length - 1, lo = Infinity; m >= 0; m--) { lo = Math.min(lo, list[m].credits); minLeft[m] = lo; }

    function kth() { return best.length < maxPlans ? -Infinity : best[best.length - 1].score; }

    // Best value still possible from group i on with `room` credits left (ignores time clashes).
    function optimistic(i, room) {
      var v = 0;
      for (var j = i; j < list.length && room > 0; j++) {
        if (list[j].credits <= room) { v += list[j].v; room -= list[j].credits; }
      }
      return v;
    }

    function record(credits, value) {
      var all = kept.concat(chosen);
      var key = all.map(function (x) { return x.course.code; }).sort().join("|");
      var blocks = [];
      all.forEach(function (x) { blocks = blocks.concat(x.blocks); });
      var score = value - compactness(blocks);
      if (credits < minC) {
        if (!partial || credits > partial.credits || (credits === partial.credits && score > partial.score)) {
          partial = { items: all.slice(), credits: credits, score: score, blocks: blocks };
        }
        return;
      }
      var old = bestByKey[key];
      if (old) {
        if (score <= old.score) return;
        old.items = all.slice(); old.score = score; old.blocks = blocks;
      } else {
        if (best.length >= maxPlans && score <= kth()) return;
        old = { key: key, items: all.slice(), credits: credits, score: score, blocks: blocks };
        bestByKey[key] = old; best.push(old);
      }
      best.sort(function (a, b) { return b.score - a.score || b.credits - a.credits || (a.key < b.key ? -1 : 1); });
      while (best.length > maxPlans) delete bestByKey[best.pop().key];
    }

    function dfs(i, credits, value) {
      if (++nodes > NODE_LIMIT) return;
      if (i === list.length || maxC - credits < minLeft[i]) { record(credits, value); return; }
      if (value + optimistic(i, maxC - credits) <= kth()) return;
      var g = list[i];
      if (credits + g.credits <= maxC) {
        for (var s = 0; s < g.sections.length; s++) {
          var sec = g.sections[s];
          var clash = false;
          for (var k = 0; k < sec.blocks.length && !clash; k++) clash = overlaps(sec.blocks[k], chosenBlocks);
          if (clash) continue;
          chosen.push({ course: sec.course, blocks: sec.blocks, why: g.why, priority: g.p });
          var before = chosenBlocks.length;
          chosenBlocks = chosenBlocks.concat(sec.blocks);
          dfs(i + 1, credits + g.credits, value + g.v);
          chosenBlocks.length = before;
          chosen.pop();
        }
      }
      dfs(i + 1, credits, value);
    }
    dfs(0, keptCredits, 0);

    function finish(p) {
      var used = {};
      p.blocks.forEach(function (b) { used[b.day] = true; });
      var items = p.items.slice().sort(function (a, b) {
        var fa = a.blocks[0], fb = b.blocks[0];
        if (!fa || !fb) return fa ? -1 : fb ? 1 : 0;
        return ((fa.day + 6) % 7) - ((fb.day + 6) % 7) || fa.s - fb.s;
      });
      return {
        courses: items, credits: p.credits, score: Math.round(p.score * 10) / 10,
        days: Object.keys(used).map(Number).sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); }),
        freeDays: Object.keys(days).map(Number).filter(function (d) { return !used[d]; }).sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); })
      };
    }

    return {
      plans: best.map(finish),
      partial: best.length ? null : (partial ? finish(partial) : null),
      counts: counts,
      complete: nodes <= NODE_LIMIT
    };
  }

  // Course numbers a student of this major and year may already have passed (for the "taken" list):
  // earlier years, the same year and "any year", one entry per course number.
  function takenChoices(data, major, year) {
    var seen = {}, out = [];
    data.courses.forEach(function (c) {
      if (c.majors.indexOf(major) < 0 || seen[c.code]) return;
      var cy = c.year === "ALL" ? 0 : parseInt(c.year, 10);
      if (cy > (parseInt(year, 10) || 1)) return;
      seen[c.code] = true;
      out.push({ code: c.code, title: c.title, year: c.year, credits: c.credits, type: c.type });
    });
    return out.sort(function (a, b) {
      var ya = a.year === "ALL" ? 9 : +a.year, yb = b.year === "ALL" ? 9 : +b.year;
      return ya - yb || (a.code < b.code ? -1 : 1);
    });
  }

  var api = { plan: plan, priority: priority, takenChoices: takenChoices, DAY: DAY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaPlanner = api;
})(this);
