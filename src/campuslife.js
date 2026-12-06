/*
 * Campus life helpers: meet-me links, attendance (the 1/4 rule), assignment and exam
 * deadlines, GPA on Inha's 4.5 scale, and the class happening right now.
 * Pure logic (no DOM), so it runs in Node tests too.
 */
(function (root) {
  "use strict";

  // ---------- Links: "#meet=B6/326" opens a room with the way there; "#b=B6" opens a building ----------
  function meetHash(buildingId, room) {
    return "#meet=" + encodeURIComponent(buildingId) + (room ? "/" + encodeURIComponent(room) : "");
  }
  function parseMeet(hash) {
    var m = /^#?meet=([A-Za-z0-9]+)(?:\/([A-Za-z0-9-]+))?$/.exec(String(hash || ""));
    return m ? { id: m[1].toUpperCase(), room: m[2] ? decodeURIComponent(m[2]).toUpperCase() : null } : null;
  }
  function buildingHash(buildingId) { return "#b=" + encodeURIComponent(buildingId); }
  function parseBuildingHash(hash) {
    var m = /^#?b=([A-Za-z0-9]+)$/.exec(String(hash || ""));
    return m ? m[1].toUpperCase() : null;
  }

  // ---------- Attendance: missing more than 1/4 of the classes usually means an F ----------
  // Each class in "My week" meets once a week, so a semester of `weeks` weeks has `weeks` sessions.
  function attendance(absent, weeks) {
    absent = Math.max(0, absent | 0);
    var total = Math.max(1, weeks | 0 || 16);
    var allowed = Math.floor(total / 4);
    var left = allowed - absent;
    var level, text;
    if (left < 0) { level = "over"; text = "Over the limit: more than 1/4 missed. Talk to your professor."; }
    else if (left === 0) { level = "last"; text = "No more absences allowed."; }
    else if (left === 1) { level = "warn"; text = "1 more absence allowed."; }
    else { level = "ok"; text = left + " more absences allowed."; }
    return { absent: absent, total: total, allowed: allowed, left: left, level: level, text: text };
  }

  // ---------- Assignments and exams ----------
  var MIN = 60000, HOUR = 3600000, DAY = 86400000;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function countdown(dueMs, nowMs) {
    var d = dueMs - nowMs;
    if (d < 0) {
      var ago = -d;
      return { level: "overdue", text: ago < HOUR ? "Was due " + Math.max(1, Math.round(ago / MIN)) + " min ago"
        : ago < DAY ? "Was due " + Math.round(ago / HOUR) + " h ago" : "Was due " + Math.round(ago / DAY) + " days ago" };
    }
    if (d < HOUR) return { level: "soon", text: "in " + Math.max(1, Math.round(d / MIN)) + " min" };
    if (d < DAY) return { level: "soon", text: "in " + Math.round(d / HOUR) + " h" };
    if (d < 7 * DAY) { var n = Math.round(d / DAY); return { level: "week", text: n === 1 ? "in 1 day" : "in " + n + " days" }; }
    var due = new Date(dueMs);
    return { level: "later", text: MONTHS[due.getMonth()] + " " + due.getDate() };
  }

  function sortDeadlines(items) {
    return items.slice().sort(function (a, b) { return a.due - b.due; });
  }

  // Reminders one day and one hour before; opening the app late gives only the nearest one.
  var LEADS = [24 * 60, 60];
  function deadlineAlerts(items, nowMs, sent) {
    sent = sent || {};
    var out = [];
    items.forEach(function (it) {
      if (it.done || !(it.due > nowMs)) return;
      var due = LEADS.filter(function (m) { return nowMs >= it.due - m * MIN && !sent[it.id + ":" + m]; });
      if (!due.length) return;
      var lead = Math.min.apply(null, due);
      var label = it.kind === "exam" ? "Exam" : "Due";
      out.push({ keys: due.map(function (m) { return it.id + ":" + m; }), item: it,
        text: label + (lead >= 24 * 60 ? " tomorrow: " : " in 1 hour: ") + it.title });
    });
    return out;
  }

  // ---------- GPA on Inha's 4.5 scale (P/NP courses count for credits, not for the GPA) ----------
  var GRADES = { "A+": 4.5, "A0": 4.0, "B+": 3.5, "B0": 3.0, "C+": 2.5, "C0": 2.0, "D+": 1.5, "D0": 1.0, "F": 0 };
  function round2(x) { return Math.round(x * 100) / 100; }
  function gpa(rows, prev) {
    var points = 0, gpaCredits = 0, total = 0;
    rows.forEach(function (r) {
      var c = Number(r.credits);
      if (!(c > 0)) return;
      if (r.grade === "P") { total += c; return; }
      if (!(r.grade in GRADES)) return;
      points += GRADES[r.grade] * c; gpaCredits += c;
      if (r.grade !== "F" && r.grade !== "NP") total += c;
    });
    var term = gpaCredits ? round2(points / gpaCredits) : null;
    var out = { gpa: term, gpaCredits: gpaCredits, earned: total };
    if (prev && Number(prev.credits) > 0 && prev.gpa !== "" && prev.gpa != null && !isNaN(Number(prev.gpa))) {
      var pc = Number(prev.credits), pg = Math.min(4.5, Math.max(0, Number(prev.gpa)));
      var allC = pc + gpaCredits;
      out.overall = allC ? round2((pg * pc + points) / allC) : null;
      out.overallCredits = allC;
    }
    return out;
  }

  // ---------- The class happening now ----------
  function minutes(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function classNow(classes, now) {
    var t = now.getHours() * 60 + now.getMinutes();
    for (var i = 0; i < classes.length; i++) {
      var c = classes[i], s = minutes(c.start), e = minutes(c.end);
      if (c.day === now.getDay() && s !== null && e !== null && t >= s && t < e) return { cls: c, left: e - t };
    }
    return null;
  }

  var api = {
    meetHash: meetHash, parseMeet: parseMeet, buildingHash: buildingHash, parseBuildingHash: parseBuildingHash,
    attendance: attendance, countdown: countdown, sortDeadlines: sortDeadlines, deadlineAlerts: deadlineAlerts,
    GRADES: GRADES, gpa: gpa, classNow: classNow
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaLife = api;
})(this);
