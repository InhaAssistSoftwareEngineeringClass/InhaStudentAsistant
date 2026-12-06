// Unit tests for timetable helpers (src/timetable.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/timetable.js");
const C = require("../src/courses.js");
const D = require("../data/courses.js");

const mine = [
  { id: 1, name: "Software Engineering", day: 2, start: "09:00", end: "12:00", place: "M-224" },
  { id: 2, name: "Operating System", day: 3, start: "13:30", end: "15:00", place: "6-326" },
  { id: 3, name: "Operating System", day: 5, start: "13:30", end: "15:00", place: "6-326" }
];

test("Clash: an overlapping new class is found; back-to-back classes are not a clash", () => {
  const c = T.clashes(mine, [{ id: 9, name: "Data Structure", day: 3, start: "14:30", end: "16:00" }]);
  assert.equal(c.length, 1);
  assert.equal(c[0].existing.id, 2);
  assert.deepEqual(T.clashes(mine, [{ id: 9, day: 3, start: "15:00", end: "16:00" }]), [], "starts when the other ends");
  assert.deepEqual(T.clashes(mine, [{ id: 9, day: 4, start: "13:30", end: "15:00" }]), [], "other day");
});

test("Clash marks and side-by-side lanes for the grid", () => {
  const list = mine.concat([{ id: 4, name: "X", day: 3, start: "14:00", end: "16:00" }]);
  assert.deepEqual(Object.keys(T.clashIds(list)).sort(), ["2", "4"]);
  const l = T.lanes(list.filter((c) => c.day === 3));
  assert.deepEqual(l.map((x) => [x.cls.id, x.lane, x.lanes]), [[2, 0, 2], [4, 1, 2]]);
  assert.deepEqual(T.lanes([mine[0]]).map((x) => x.lanes), [1]);
});

test("Grid range covers every class, at least 09:00–18:00", () => {
  assert.deepEqual(T.gridRange(mine), { from: 540, to: 1080 });
  assert.deepEqual(T.gridRange([{ start: "08:30", end: "19:15" }]), { from: 480, to: 1200 });
});

test("Free together: gaps of 30 min or more when neither has class", () => {
  const friend = [{ day: 3, start: "10:00", end: "12:00" }, { day: 3, start: "16:00", end: "18:00" }];
  assert.deepEqual(T.freeTogether([mine, friend], 3, { from: "09:00", to: "21:00" }), [
    { start: "09:00", end: "10:00", minutes: 60 },
    { start: "12:00", end: "13:30", minutes: 90 },
    { start: "15:00", end: "16:00", minutes: 60 },
    { start: "18:00", end: "21:00", minutes: 180 }
  ]);
  const tight = [{ day: 1, start: "09:20", end: "21:00" }];
  assert.deepEqual(T.freeTogether([tight], 1), [], "20 min is too short");
});

test("Share code: round trip with Korean text; bad codes are refused", () => {
  const list = [{ id: 1, name: "자료구조 Data Structure", day: 1, start: "15:00", end: "18:00", place: "60주년-808" }];
  const code = T.encodeShare(list);
  assert.match(code, /^[A-Za-z0-9_-]+$/, "safe in a link");
  const back = T.decodeShare(code);
  assert.deepEqual(back.map(({ name, day, start, end, place }) => ({ name, day, start, end, place })),
    [{ name: "자료구조 Data Structure", day: 1, start: "15:00", end: "18:00", place: "60주년-808" }]);
  assert.equal(T.decodeShare("not-a-code"), null);
  assert.deepEqual(T.decodeShare(Buffer.from(JSON.stringify([1, [["x", 9, 0, 30, ""]]])).toString("base64")), [], "invalid day dropped");
});

test("Empty rooms: a room in use at that time is not listed; free-until is the next class", () => {
  // Wednesday 14:00: Operating System is in 6-326 from 13:30
  const wed = T.emptyRooms(D, 3, "14:00", C.parseTime);
  assert.ok(wed.length > 5, "several rooms free");
  assert.ok(!wed.some((r) => r.roomCode === "6-326"), "6-326 busy");
  const at9 = T.emptyRooms(D, 3, "09:00", C.parseTime).filter((r) => r.roomCode === "6-326")[0];
  assert.ok(at9 && at9.freeUntil && T.min(at9.freeUntil) <= T.min("13:30"), "free until the next class");
  assert.ok(wed.every((r) => r.buildingId), "every room has a building");
});
