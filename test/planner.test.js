// Unit tests for the automatic timetable (src/planner.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../src/planner.js");
const C = require("../src/courses.js");
const D = require("../data/courses.js");

const base = { major: "ISE", year: 2, minCredits: 15, maxCredits: 18, days: [1, 2, 3, 4, 5], from: "09:00", to: "18:00", taken: [] };
const run = (extra) => P.plan(D, Object.assign({}, base, extra), C.parseTime);
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

function noClash(plan) {
  const blocks = [];
  plan.courses.forEach((x) => x.blocks.forEach((b) => blocks.push(b)));
  for (let i = 0; i < blocks.length; i++)
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i], b = blocks[j];
      if (a.day === b.day && a.s < b.e && b.s < a.e) return false;
    }
  return true;
}

test("Plans: no clashes, credits inside the range, only the chosen major, each course number once", () => {
  const r = run({});
  assert.ok(r.plans.length >= 1 && r.plans.length <= 3, "1–3 plans");
  r.plans.forEach((p) => {
    assert.ok(noClash(p), "no time clash");
    assert.ok(p.credits >= 15 && p.credits <= 18, "credits " + p.credits);
    assert.equal(p.credits, p.courses.reduce((s, x) => s + x.course.credits, 0), "credits add up");
    p.courses.forEach((x) => assert.ok(x.course.majors.includes("ISE"), x.course.id + " is ISE"));
    const codes = p.courses.map((x) => x.course.code);
    assert.equal(new Set(codes).size, codes.length, "one section per course number");
  });
  const keys = r.plans.map((p) => p.courses.map((x) => x.course.code).sort().join());
  assert.equal(new Set(keys).size, keys.length, "every plan has a different set of courses");
});

test("Plans: every class is on an allowed day and inside the hours", () => {
  const r = run({ days: [1, 3, 5], from: "10:00", to: "17:00", minCredits: 3 });
  assert.ok(r.plans.length >= 1);
  r.plans.forEach((p) => p.courses.forEach((x) => x.blocks.forEach((b) => {
    assert.ok([1, 3, 5].includes(b.day), x.course.id + " day " + b.day);
    assert.ok(toMin(b.start) >= 600 && toMin(b.end) <= 1020, x.course.id + " " + b.start + "–" + b.end);
  })));
});

test("Plans: courses already taken are never suggested, in any section", () => {
  const first = run({});
  const code = first.plans[0].courses[0].course.code;
  const r = run({ taken: [code] });
  r.plans.forEach((p) => assert.ok(!p.courses.some((x) => x.course.code === code), code + " left out"));
  assert.ok(r.counts.taken >= 1);
});

test("Plans: required courses of the student's year come before electives", () => {
  const r = run({ year: 2 });
  const whys = r.plans[0].courses.map((x) => x.why);
  assert.ok(whys.filter((w) => /^Required, Year 2$/.test(w)).length >= 3, whys.join(" / "));
  assert.ok(!whys.some((w) => /^Elective/.test(w)), "no electives while required courses still fit: " + whys.join(" / "));
});

test("Priority: own year > earlier required > electives; one year ahead is low; two years ahead is left out", () => {
  const c = (type, year) => ({ type, year });
  const own = P.priority(c("Major-Required", "2"), 2).p;
  const earlier = P.priority(c("Major-Required", "1"), 2).p;
  const elective = P.priority(c("Major-Elective", "2"), 2).p;
  const ahead = P.priority(c("Major-Required", "3"), 2).p;
  assert.ok(own > earlier && earlier > elective && elective > ahead, [own, earlier, elective, ahead].join(" "));
  assert.equal(P.priority(c("Major-Elective", "4"), 2), null);
  assert.match(P.priority(c("Major-Required", "1"), 2).why, /not taken yet/);
});

test("Too little time: no full plan, the best partial one is given with the most credits that fit", () => {
  const r = run({ days: [2, 4], from: "10:00", to: "16:00", minCredits: 15 });
  assert.equal(r.plans.length, 0);
  assert.ok(r.partial && r.partial.credits > 0 && r.partial.credits < 15, "partial " + (r.partial && r.partial.credits));
  assert.ok(noClash(r.partial));
  assert.ok(r.counts.outside > 0, "courses outside the hours are counted");
});

test("Kept courses are in every plan and count toward the credits; busy times stay free", () => {
  const keep = D.courses.find((c) => c.id.startsWith("ISE2132"));
  const r = run({ keep: [keep.id], busy: [{ day: 5, start: "09:00", end: "18:00" }] });
  r.plans.forEach((p) => {
    assert.ok(p.courses.some((x) => x.course.id === keep.id && x.kept), "kept course in plan");
    assert.ok(p.courses.filter((x) => x.course.code === keep.code).length === 1);
    p.courses.filter((x) => !x.kept).forEach((x) => x.blocks.forEach((b) => assert.notEqual(b.day, 5, "Friday is busy")));
  });
});

test("Plans list the days on campus and the free days", () => {
  const r = run({ minCredits: 6, maxCredits: 9 });
  const p = r.plans[0];
  const used = new Set();
  p.courses.forEach((x) => x.blocks.forEach((b) => used.add(b.day)));
  assert.deepEqual(p.days, [...used].sort((a, b) => a - b));
  assert.deepEqual(p.freeDays, [1, 2, 3, 4, 5].filter((d) => !used.has(d)));
  assert.ok(r.complete, "search finished");
});

test("Taken list: courses of earlier years, the same year and any year, once per course number", () => {
  const l = P.takenChoices(D, "ISE", 2);
  assert.ok(l.length > 5);
  assert.ok(l.every((x) => x.year === "ALL" || +x.year <= 2));
  assert.equal(new Set(l.map((x) => x.code)).size, l.length);
  assert.ok(l.some((x) => x.code === "GEB1109"), "English Communication (Year 1) is offered");
  assert.ok(!P.takenChoices(D, "ISE", 1).some((x) => x.year === "2"));
});
