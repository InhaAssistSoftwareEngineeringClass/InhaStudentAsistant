// Campus life helpers: meet links, attendance, deadlines, GPA, class now.
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/campuslife.js");

test("Meet and building links round-trip", () => {
  assert.equal(L.meetHash("B6", "326"), "#meet=B6/326");
  assert.deepEqual(L.parseMeet("#meet=B6/326"), { id: "B6", room: "326" });
  assert.deepEqual(L.parseMeet("#meet=b7/432a"), { id: "B7", room: "432A" });
  assert.deepEqual(L.parseMeet(L.meetHash("LIB")), { id: "LIB", room: null });
  assert.equal(L.parseMeet("#schedule"), null);
  assert.equal(L.parseMeet("#meet=B6/32<script>"), null);
  assert.equal(L.buildingHash("CCE"), "#b=CCE");
  assert.equal(L.parseBuildingHash("#b=CCE"), "CCE");
  assert.equal(L.parseBuildingHash("#board"), null);
});

test("Attendance: 16 weeks allow 4 absences; the 5th is over 1/4", () => {
  assert.equal(L.attendance(0, 16).allowed, 4);
  assert.equal(L.attendance(0, 16).text, "4 more absences allowed.");
  assert.equal(L.attendance(3, 16).level, "warn");
  assert.equal(L.attendance(3, 16).text, "1 more absence allowed.");
  assert.equal(L.attendance(4, 16).level, "last");
  assert.equal(L.attendance(5, 16).level, "over");
  assert.equal(L.attendance(2, 15).allowed, 3, "15 weeks: 3 allowed");
  assert.equal(L.attendance(-1, 16).absent, 0);
});

test("Countdown text for deadlines", () => {
  const now = new Date(2026, 11, 7, 10, 0).getTime();
  const at = (h) => now + h * 3600e3;
  assert.deepEqual(L.countdown(at(0.5), now), { level: "soon", text: "in 30 min" });
  assert.deepEqual(L.countdown(at(5), now), { level: "soon", text: "in 5 h" });
  assert.deepEqual(L.countdown(at(30), now), { level: "week", text: "in 1 day" });
  assert.deepEqual(L.countdown(at(24 * 3), now), { level: "week", text: "in 3 days" });
  assert.deepEqual(L.countdown(new Date(2026, 11, 20, 23, 59).getTime(), now), { level: "later", text: "Dec 20" });
  assert.deepEqual(L.countdown(at(-2), now), { level: "overdue", text: "Was due 2 h ago" });
});

test("Deadline reminders: a day before and an hour before, never twice", () => {
  const now = new Date(2026, 11, 7, 10, 0).getTime();
  const items = [
    { id: "a", kind: "assignment", title: "Report 2", due: now + 20 * 3600e3 },
    { id: "e", kind: "exam", title: "Midterm", due: now + 30 * 60e3 },
    { id: "far", kind: "exam", title: "Final", due: now + 5 * 86400e3 },
    { id: "old", kind: "assignment", title: "Lab 1", due: now - 3600e3 },
    { id: "done", kind: "assignment", title: "Done one", due: now + 3600e3 - 1, done: true },
  ];
  const a = L.deadlineAlerts(items, now, {});
  assert.deepEqual(a.map((x) => x.text), ["Due tomorrow: Report 2", "Exam in 1 hour: Midterm"]);
  assert.deepEqual(a[1].keys.sort(), ["e:1440", "e:60"], "the late one marks both reminders as sent");
  const sent = {}; a.forEach((x) => x.keys.forEach((k) => { sent[k] = true; }));
  assert.deepEqual(L.deadlineAlerts(items, now + 60e3, sent), []);
  assert.deepEqual(L.deadlineAlerts(items, now + 19.5 * 3600e3, sent).map((x) => x.text), ["Due in 1 hour: Report 2"]);
});

test("GPA on the 4.5 scale, with P/NP and earlier semesters", () => {
  const rows = [
    { credits: 3, grade: "A+" }, { credits: 3, grade: "B0" }, { credits: 2, grade: "A0" },
    { credits: 1, grade: "P" }, { credits: 3, grade: "" }, { credits: 0, grade: "A+" },
  ];
  const r = L.gpa(rows);
  assert.equal(r.gpa, 3.81, "(13.5 + 9 + 8) / 8");
  assert.equal(r.gpaCredits, 8);
  assert.equal(r.earned, 9, "P counts for credits");
  assert.equal(L.gpa([{ credits: 3, grade: "F" }, { credits: 3, grade: "A+" }]).earned, 3, "F earns no credits");
  const all = L.gpa(rows, { credits: 30, gpa: 3.5 });
  assert.equal(all.overall, 3.57, "(105 + 30.5) / 38");
  assert.equal(all.overallCredits, 38);
  assert.equal(L.gpa([]).gpa, null);
});

test("The class happening now", () => {
  const classes = [{ name: "SP", day: 1, start: "12:00", end: "13:15" }, { name: "Late", day: 1, start: "16:30", end: "18:00" }];
  const mon = (h, m) => new Date(2026, 11, 7, h, m); // Dec 7, 2026 is a Monday
  assert.equal(L.classNow(classes, mon(12, 30)).cls.name, "SP");
  assert.equal(L.classNow(classes, mon(12, 30)).left, 45);
  assert.equal(L.classNow(classes, mon(13, 15)), null, "ended");
  assert.equal(L.classNow(classes, mon(11, 59)), null);
  assert.equal(L.classNow(classes, new Date(2026, 11, 8, 12, 30)), null, "other day");
});
