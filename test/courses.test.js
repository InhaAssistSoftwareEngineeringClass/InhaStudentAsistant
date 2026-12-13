// Unit tests for courses and professors (src/courses.js, data/courses.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../data/courses.js");
const C = require("../src/courses.js");
const BUILDINGS = require("../data/buildings.js");
const S = require("../src/search.js");
const course = (id) => D.courses.find((c) => c.id === id);

test("Data: both majors loaded, ids unique, every course has a professor and a time", () => {
  const ids = new Set(D.courses.map((c) => c.id));
  assert.equal(ids.size, D.courses.length, "unique ids");
  assert.equal(D.courses.filter((c) => c.majors.includes("ISE")).length, 41);
  assert.equal(D.courses.filter((c) => c.majors.includes("IBT")).length, 42);
  for (const c of D.courses) {
    assert.ok(c.professors.length && c.professors[0], c.id + " professor");
    assert.ok(c.time, c.id + " time");
  }
});

test("Data: every room code points to a building that exists and has a map position", () => {
  for (const c of D.courses) {
    const t = C.parseTime(c.time, D);
    if (t.online) continue;
    assert.ok(t.blocks.length, c.id + " has class times");
    for (const b of t.blocks) {
      const bld = BUILDINGS.find((x) => x.id === b.buildingId);
      assert.ok(bld, `${c.id}: room ${b.roomCode} -> building ${b.buildingId}`);
      assert.notEqual(bld.coordStatus, "missing", `${c.id}: ${bld.id} has a position`);
      assert.ok(b.room, c.id + " room number");
    }
  }
});

test("Time: periods become clock times (period 1 = 09:00, 30 min each)", () => {
  const t = C.parseTime(course("ISE4133-001").time, D);
  assert.deepEqual(t.blocks.map((b) => [b.day, b.start, b.end, b.buildingId, b.room]), [["TUE", "09:00", "12:00", "CCE", "224"]]);
  const vip = C.parseTime(course("ISE3141-001").time, D).blocks[0];
  assert.equal(vip.start, "18:00"); assert.equal(vip.end, "20:00");
});

test("Time: two rooms in one course ('… (6-326) /WEDWED13,… (9-203)')", () => {
  const t = C.parseTime(course("IGS1905-001").time, D);
  assert.deepEqual(t.blocks.map((b) => [b.day, b.start, b.buildingId, b.room]),
    [["MON", "15:00", "B6", "326"], ["WED", "15:00", "B9", "203"]]);
});

test("Time: '5E116A' is Building #5 East wing room E116A; 'CEL0(WEB)' is online", () => {
  const b = C.parseTime(course("IGS3931-001").time, D).blocks[0];
  assert.equal(b.buildingId, "B5"); assert.equal(b.room, "E116A");
  assert.equal(C.parseTime(course("IGS1904-001").time, D).online, true);
});

test("Search courses by number, title (shortened or misspelled) and professor", () => {
  const top = (q) => C.searchCourses(q, D, 10)[0];
  assert.equal(top("ISE4133").course.id, "ISE4133-001");
  assert.equal(top("ise 4133").course.id, "ISE4133-001");
  assert.deepEqual(C.searchCourses("IGS1931", D).map((x) => x.course.id).sort(), ["IGS1931-001", "IGS1931-002", "IGS1931-003"]);
  assert.equal(top("software eng").course.id, "ISE4133-001");
  assert.equal(top("databse design").course.id, "ISE3235-001");
  assert.equal(top("정민오").course.id, "ISE4133-001");
  assert.ok(C.searchCourses("marketing", D).every((x) => /Marketing/.test(x.course.title)));
  assert.deepEqual(C.searchCourses("xyz", D), []);
});

test("Search professors: one name, shared first names, Korean name", () => {
  assert.equal(C.searchProfessors("kabir", D)[0].name, "KABIR HUMAYUN");
  assert.equal(C.searchProfessors("humayun", D)[0].name, "KABIR HUMAYUN");
  assert.deepEqual(C.searchProfessors("mehdi", D).map((p) => p.name).sort(), ["MEHDI PIRAHANDEH", "MEHDI SHAMOHAMMADI"]);
  const vk = C.searchProfessors("victoria kim", D)[0];
  assert.equal(vk.name, "Victoria Kim");
  assert.ok(vk.courses.length >= 6, "co-taught courses count for each professor");
});

test("Add a course to My classes: one entry per day, place understood by the room search", () => {
  const cls = C.toClasses(course("IBT2102-001"), D);
  assert.deepEqual(cls.map((c) => [c.day, c.start, c.end, c.place]), [[1, "09:00", "10:30", "6-326"], [3, "09:00", "10:30", "9-203"]]);
  for (const c of cls) {
    const p = S.parseScheduleLine(c.place, BUILDINGS);
    assert.ok(p, "place " + c.place);
  }
  assert.deepEqual(C.toClasses(course("IGS1904-001"), D), [], "online course has no room");
});

test("Courses by major and year", () => {
  const y1 = C.coursesFor(D, "IBT", "1");
  assert.ok(y1.length > 0 && y1.every((c) => c.year === "1" && c.majors.includes("IBT")));
  assert.ok(C.coursesFor(D, "ISE").some((c) => c.id === "ISE4133-001"));
  assert.ok(!C.coursesFor(D, "IBT").some((c) => c.id === "ISE4133-001"));
});

test("Professor offices: joined from data/professors.js; people without a course this semester are listed too", () => {
  const P = require("../data/professors.js");
  const data = Object.assign({}, D, { people: P.people });
  const all = C.professorsOf(data);
  const mehdi = all.find((p) => p.name === "MEHDI PIRAHANDEH");
  assert.equal(mehdi.office, "6-708");
  assert.equal(mehdi.email, "mehdi@inha.ac.kr");
  assert.equal(mehdi.title, "Assistant Teaching Professor");
  const kabir = all.find((p) => p.name === "KABIR HUMAYUN");
  assert.ok(kabir.courses.length >= 6 && kabir.office === "6-321B");
  const so = all.find((p) => p.name === "So Won Jeong");
  assert.ok(so && so.courses.length === 0 && so.office === "9-613", "faculty member with no course this semester");
  assert.equal(all.find((p) => p.name === "Gyutae Kim").office, "", "no office listed");
  assert.equal(all.find((p) => p.name === "Steve Kontic").office, undefined, "not on the faculty pages we have");
  assert.equal(C.searchProfessors("so won", data)[0].name, "So Won Jeong");
  assert.equal(C.professorsOf(D).find((p) => p.name === "MEHDI PIRAHANDEH").office, undefined, "without people: no offices");
  // every person's name matches the course list exactly (except faculty with no course now)
  const teaching = new Set(C.professorsOf(D).map((p) => p.name));
  P.people.filter((p) => p.name !== "So Won Jeong").forEach((p) => assert.ok(teaching.has(p.name), p.name + " teaches"));
});

test("Office room codes open the right building: 6-708, 6-321B, 5S135C (Building 5 South), 60주년-1222; phone links", () => {
  const S = require("../src/search.js");
  const B = require("../data/buildings.js");
  const BS = B.BUILDINGS || B;
  const t = (x) => { const r = S.parseScheduleLine(x, BS); return r && r.building.id + " " + r.room; };
  assert.equal(t("6-708"), "B6 708");
  assert.equal(t("6-321B"), "B6 321B");
  const ms = require("../data/professors.js").people.find((p) => p.name === "MEHDI SHAMOHAMMADI");
  assert.equal(ms.office, "6-321B");
  assert.equal(t("5S135C"), "B5 S135C");
  assert.equal(t("60주년-1222"), "B60 1222");
  assert.equal(S.floorFromRoom("1222"), 12);
  assert.equal(C.telLink("032-860-9045"), "tel:+82328609045");
  assert.equal(C.telLink("+82-32-860-9431"), "tel:+82328609431");
  assert.equal(C.telLink(""), "");
});
