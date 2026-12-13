// Unit tests for the core logic. Run: npm test   (Node 18+, no dependencies)
const test = require("node:test");
const assert = require("node:assert/strict");
const BUILDINGS = require("../data/buildings.js");
const { searchBuildings, filterDirectory, hasDirectory, normalize } = require("../src/search.js");

const byId = (id) => BUILDINGS.find((b) => b.id === id);

// ---------- S1: search a building ----------
test("S1-AC1: '60th Anniversary' finds 60th Anniversary Hall", () => {
  const r = searchBuildings("60th Anniversary", BUILDINGS);
  assert.equal(r.status, "found");
  assert.equal(r.matches[0].id, "B60");
});

test("S1-AC1 (added): Korean name '60주년기념관' from the schedule finds the same building", () => {
  const r = searchBuildings("60주년기념관", BUILDINGS);
  assert.equal(r.status, "found");
  assert.equal(r.matches[0].id, "B60");
});

test("S1-AC1: case, spaces and hyphens do not matter", () => {
  for (const q of ["  60TH anniversary hall ", "60th-anniversary-hall", "hi tech center", "HITECH"]) {
    assert.equal(searchBuildings(q, BUILDINGS).status, "found", q);
  }
});

test("S1-AC1: every building is reachable by its English and Korean name", () => {
  for (const b of BUILDINGS) {
    assert.equal(searchBuildings(b.nameEn, BUILDINGS).matches[0].id, b.id, b.nameEn);
    assert.equal(searchBuildings(b.nameKo, BUILDINGS).matches[0].id, b.id, b.nameKo);
  }
});

test("S1-AC2: unrecognized code 'XYZ99' returns not-found", () => {
  const r = searchBuildings("XYZ99", BUILDINGS);
  assert.equal(r.status, "not-found");
  assert.equal(r.matches.length, 0);
});

test("S1: empty or whitespace query returns empty (no error shown)", () => {
  assert.equal(searchBuildings("", BUILDINGS).status, "empty");
  assert.equal(searchBuildings("   ", BUILDINGS).status, "empty");
});

test("S1: ambiguous query 'Building' returns a list to choose from", () => {
  const r = searchBuildings("Building", BUILDINGS);
  assert.equal(r.status, "multiple");
  assert.ok(r.matches.length >= 2);
});

// ---------- S2: floor directory ----------
test("S2-AC1: directory lists floors bottom-to-top, every room has an English name", () => {
  const floors = filterDirectory(byId("B60"), "");
  assert.deepEqual(floors.map((f) => f.floor), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  for (const f of floors) for (const r of f.rooms) assert.match(r.nameEn, /[A-Za-z]/);
});

test("S2-AC2: filter '302' shows only room 302 on floor 3", () => {
  const floors = filterDirectory(byId("B60"), "302");
  assert.equal(floors.length, 1);
  assert.equal(floors[0].floor, 3);
  assert.deepEqual(floors[0].rooms.map((r) => r.number), ["302"]);
});

test("S2-AC2: filter with no match returns an empty list", () => {
  assert.deepEqual(filterDirectory(byId("B60"), "999"), []);
});

test("S2 rule: building without floor data has no directory", () => {
  assert.equal(hasDirectory(byId("B4")), false);
  assert.deepEqual(filterDirectory(byId("B4"), ""), []);
});

// ---------- data integrity ----------
test("Data: ids unique; every position is inside the Inha campus area", () => {
  const ids = new Set(BUILDINGS.map((b) => b.id));
  assert.equal(ids.size, BUILDINGS.length);
  for (const b of BUILDINGS) {
    assert.ok(["missing", "approximate", "map", "verified"].includes(b.coordStatus), `${b.id} coordStatus`);
    if (b.coordStatus === "missing") {
      assert.equal(b.lat, null, `${b.id} missing but has lat`);
      continue;
    }
    assert.ok(b.lat > 37.445 && b.lat < 37.456, `${b.id} lat ${b.lat}`);
    assert.ok(b.lng > 126.646 && b.lng < 126.662, `${b.id} lng ${b.lng}`);
  }
});

test("Data: the 24 numbered places of the official campus map are listed, numbers unique", () => {
  assert.equal(BUILDINGS.filter((b) => b.mapNo).length, 24);
  const nums = BUILDINGS.filter((b) => b.mapNo).map((b) => b.mapNo);
  assert.equal(new Set(nums).size, nums.length);
  for (const ko of ["본관 (1호관)", "60주년기념관", "하이테크센터", "정석학술정보관", "서호관", "로스쿨관", "학군단"]) {
    assert.ok(BUILDINGS.some((b) => b.nameKo === ko), ko);
  }
});

test("S1: wing codes from schedules find the building ('2남' -> Building #2, '5서' -> Building #5)", () => {
  for (const [q, id] of [["2남", "B2"], ["2북", "B2"], ["2호관", "B2"], ["5서", "B5"], ["5동", "B5"], ["Building #5", "B5"]]) {
    const r = searchBuildings(q, BUILDINGS);
    assert.equal(r.status, "found", q);
    assert.equal(r.matches[0].id, id, q);
  }
});

test("S1: official English map names work ('West Building' = 서호관, 'Student Center' = 학생회관)", () => {
  assert.equal(searchBuildings("West Building", BUILDINGS).matches[0].nameKo, "서호관");
  assert.equal(searchBuildings("Student Center", BUILDINGS).matches[0].id, "B7");
  assert.equal(searchBuildings("International Center", BUILDINGS).matches[0].id, "B7");
});

test("S2: real rooms from the campus map can be filtered ('502B' -> Global Education Center, 5F)", () => {
  const floors = filterDirectory(byId("DREAM"), "502B");
  assert.equal(floors.length, 1);
  assert.equal(floors[0].floor, 5);
  assert.equal(floors[0].rooms[0].nameEn, "Global Education Center");
});

test("S1: a building without a map position is still found by search", () => {
  // Use a copy with West Building's position removed, so the test does not depend on the data.
  const copy = BUILDINGS.map((b) => (b.id === "WEST" ? { ...b, lat: null, lng: null, coordStatus: "missing" } : b));
  const r = searchBuildings("West Building", copy);
  assert.equal(r.status, "found");
  assert.equal(r.matches[0].coordStatus, "missing");
});

test("Data: every building has a position, and no two are within 10 m (catches copy-paste mistakes)", () => {
  const rad = Math.PI / 180;
  const distanceMeters = (a, c) => { // haversine
    const h = Math.sin((c.lat - a.lat) * rad / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(c.lat * rad) * Math.sin((c.lng - a.lng) * rad / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
  };
  // Every numbered place of the campus map must have a position (unnumbered extras may wait).
  for (const b of BUILDINGS) if (b.mapNo) assert.notEqual(b.coordStatus, "missing", `${b.id} has no position`);
  const placed = BUILDINGS.filter((b) => b.coordStatus !== "missing");
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], c = placed[j];
      const d = distanceMeters(a, c);
      assert.ok(d > 10, `${a.id} and ${c.id} are only ${d.toFixed(1)} m apart`);
    }
  }
});

test("Data: no two buildings share an alias (avoids wrong pins)", () => {
  const seen = new Map();
  for (const b of BUILDINGS) {
    for (const n of [b.nameEn, b.nameKo, ...b.aliases]) {
      const k = normalize(n);
      assert.ok(!seen.has(k) || seen.get(k) === b.id, `alias "${n}" used by ${seen.get(k)} and ${b.id}`);
      seen.set(k, b.id);
    }
  }
});

// ================= Final-demo features =================
const S = require("../src/search.js");

// ---------- Schedule-line search ----------
test("Schedule line: building + room in many timetable formats", () => {
  const cases = [
    ["60주년기념관 302", "B60", "302"], ["60주년기념관302", "B60", "302"], ["60주년기념관-302", "B60", "302"],
    ["2남301", "B2", "301"], ["2남 301", "B2", "301"], ["5동-305", "B5", "E305"],
    ["하이테크센터 232", "HT", "232"], ["Hi-Tech 232", "HT", "232"],
    ["60th Anniversary Hall 302", "B60", "302"], ["Center for Continuing Education 221", "CCE", "221"],
    ["김현태 인하드림센터 502B", "DREAM", "502B"], ["본관 204호", "MAIN", "204"]
  ];
  for (const [q, id, room] of cases) {
    const r = S.parseScheduleLine(q, BUILDINGS);
    assert.ok(r, q);
    assert.equal(r.building.id, id, q);
    assert.equal(r.room, room, q);
  }
});

test("Schedule line: plain building names and unknown text are not treated as building + room", () => {
  for (const q of ["60th Anniversary Hall", "Library", "Building #2", "2호관", "XYZ99", "Building 22", "", "302"]) {
    assert.equal(S.parseScheduleLine(q, BUILDINGS), null, q);
  }
});

test("Floor from room number: 302 -> 3, 1205 -> 12, B102 -> B1, 502B -> 5", () => {
  assert.equal(S.floorFromRoom("302"), 3);
  assert.equal(S.floorFromRoom("1205"), 12);
  assert.equal(S.floorFromRoom("B102"), "B1");
  assert.equal(S.floorFromRoom("502B"), 5);
  assert.equal(S.floorFromRoom("99"), null);
});

test("Find a room in the directory, or null when it is not listed", () => {
  assert.deepEqual(S.findRoom(byId("B60"), "302").floor, 3);
  assert.equal(S.findRoom(byId("DREAM"), "502b").room.nameEn, "Global Education Center");
  assert.equal(S.findRoom(byId("B60"), "999"), null);
  assert.equal(S.findRoom(byId("LIB"), "101"), null);
});

// ---------- Directions ----------
test("Directions: distance, walking time and map links", () => {
  const main = byId("MAIN"), ht = byId("HT");
  const d = S.distanceMeters(main, ht);
  assert.ok(d > 100 && d < 600, `Main -> Hi-Tech ${d} m`);
  assert.equal(S.walkingMinutes(400), 5);
  assert.equal(S.walkingMinutes(10), 1);
  assert.equal(S.formatDistance(347), "350 m");
  assert.equal(S.formatDistance(1420), "1.4 km");
  const links = S.directionsLinks(ht);
  assert.ok(links.kakao.startsWith("https://map.kakao.com/link/to/"));
  assert.ok(links.kakao.includes(encodeURIComponent("하이테크센터")));
  assert.ok(links.google.includes(`destination=${ht.lat},${ht.lng}`) && links.google.includes("travelmode=walking"));
});

// ---------- Saved and recent ----------
test("Saved places toggle on and off; recent keeps newest first, no duplicates, max 5", () => {
  assert.deepEqual(S.toggleSaved([], "B60"), ["B60"]);
  assert.deepEqual(S.toggleSaved(["B60", "HT"], "B60"), ["HT"]);
  let r = [];
  for (const id of ["A", "B", "C", "A", "D", "E", "F"]) r = S.addRecent(r, id, 5);
  assert.deepEqual(r, ["F", "E", "D", "A", "C"]);
});

// ---------- My classes ----------
test("Next class: on now, later today, and wrapping to next week", () => {
  const classes = [
    { id: 1, name: "Software Eng.", day: 1, start: "10:30", end: "11:45", place: "60주년기념관 302" }, // Mon
    { id: 2, name: "Calculus", day: 3, start: "09:00", end: "10:15", place: "2남301" }                 // Wed
  ];
  const mon1100 = new Date(2026, 10, 16, 11, 0);   // Mon 16 Nov 2026 11:00
  let n = S.nextClass(classes, mon1100);
  assert.equal(n.cls.id, 1); assert.equal(n.onNow, true); assert.equal(n.startsIn, 0);

  const mon0800 = new Date(2026, 10, 16, 8, 0);
  n = S.nextClass(classes, mon0800);
  assert.equal(n.cls.id, 1); assert.equal(n.startsIn, 150);

  const thu1200 = new Date(2026, 10, 19, 12, 0);   // after both -> next Monday
  n = S.nextClass(classes, thu1200);
  assert.equal(n.cls.id, 1); assert.equal(S.formatStartsIn(n.startsIn), "in 4 days");

  assert.equal(S.nextClass([], mon0800), null);
  assert.equal(S.formatStartsIn(25), "in 25 min");
  assert.equal(S.formatStartsIn(125), "in 2 h 5 min");
});

test("Classes are listed Monday to Sunday, then by start time", () => {
  const sorted = S.sortClasses([
    { day: 0, start: "10:00" }, { day: 3, start: "09:00" }, { day: 1, start: "13:00" }, { day: 1, start: "09:00" }
  ]);
  assert.deepEqual(sorted.map((c) => c.day + "@" + c.start), ["1@09:00", "1@13:00", "3@09:00", "0@10:00"]);
});

// ---------- Suggestions while typing / forgiving search ----------
test("Suggestions: a few letters already list the right building first", () => {
  const first = (q) => S.suggestBuildings(q, BUILDINGS, 6)[0].building.id;
  assert.equal(first("lib"), "LIB");
  assert.equal(first("hi"), "HT");
  assert.equal(first("anni"), "B60");
  assert.equal(first("gym"), "GYM");
  assert.equal(first("west"), "WEST");
  assert.equal(first("하이"), "HT");
});

test("Suggestions: several matches are all offered (e.g. 'dorm', 'bui', 'inha')", () => {
  const ids = (q) => S.suggestBuildings(q, BUILDINGS, 8).map((x) => x.building.id);
  assert.deepEqual(ids("dorm").sort(), ["DORM1", "DORM23"]);
  for (const id of ["B2", "B4", "B5", "B6"]) assert.ok(ids("bui").includes(id), "bui -> " + id);
  assert.deepEqual(ids("inha").sort(), ["DREAM", "HT"]);
});

test("Search: words can be shortened and in any order ('anniv hall', 'build 5', 'center student')", () => {
  for (const [q, id] of [["anniv hall", "B60"], ["build 5", "B5"], ["center student", "B7"],
                         ["hi te", "HT"], ["second dorm", "DORM23"], ["first dorm", "DORM1"]]) {
    const r = S.searchBuildings(q, BUILDINGS);
    assert.equal(r.status, "found", q);
    assert.equal(r.matches[0].id, id, q);
    assert.ok(!r.fuzzy, q + " is not a spelling guess");
  }
});

test("Search: small spelling mistakes still find the building (marked as a guess)", () => {
  for (const [q, id] of [["libary", "LIB"], ["anniversery", "B60"], ["studnt center", "B7"],
                         ["buidling 5", "B5"], ["gymnasuim", "GYM"], ["60th aniversary", "B60"]]) {
    const r = S.searchBuildings(q, BUILDINGS);
    assert.equal(r.status, "found", q);
    assert.equal(r.matches[0].id, id, q);
  }
  assert.equal(S.searchBuildings("libary", BUILDINGS).fuzzy, true);
});

test("Search: numbers must match exactly, and nonsense finds nothing", () => {
  assert.equal(S.searchBuildings("buidling 5", BUILDINGS).matches[0].id, "B5");
  assert.ok(!S.suggestBuildings("building 5", BUILDINGS, 8).some((x) => x.building.id === "MAIN"), "Building 1 not offered for 5");
  for (const q of ["XYZ99", "xy", "qqqq"]) assert.equal(S.searchBuildings(q, BUILDINGS).status, "not-found", q);
});

test("Edit distance counts swaps as one mistake", () => {
  assert.equal(S.editDistance("libary", "library", 2), 1);
  assert.equal(S.editDistance("studnet", "student", 2), 1);
  assert.equal(S.editDistance("abc", "xyz", 1), 2); // stops early above the limit
});

test("Schedule line: course numbers and partial-word matches are not rooms ('ISE4133', 'IS 4133')", () => {
  for (const q of ["ISE4133", "IGS1931-002", "ise 4133", "IS 4133", "en 302"]) {
    assert.equal(S.parseScheduleLine(q, BUILDINGS), null, q);
  }
  assert.equal(S.parseScheduleLine("M-224", BUILDINGS).building.id, "CCE");
  assert.equal(S.parseScheduleLine("library 101", BUILDINGS).building.id, "LIB");
});

test("Floor plans from the team's photos: course room codes open real rooms", () => {
  const S2 = require("../src/search.js");
  const all = require("../data/buildings.js");
  const list = all.buildings || all;
  const cases = [["6-326", "B6", 3], ["9-203", "B9", 2], ["M-224", "CCE", 2], ["M-322", "CCE", 3], ["7호관 432A", "B7", 4]];
  for (const [q, id, floor] of cases) {
    const r = S2.parseScheduleLine(q, list);
    assert.equal(r.building.id, id, q);
    const f = S2.findRoom(r.building, r.room);
    assert.ok(f, q + " is in the directory");
    assert.equal(f.floor, floor, q + " floor");
  }
});
