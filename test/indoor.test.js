// Directions inside buildings: the floor maps (data/indoor.js) and the routing (src/indoor.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const I = require("../src/indoor.js");
const D = require("../data/indoor.js");
const BUILDINGS = require("../data/buildings.js");

const ROOT = path.join(__dirname, "..");
const byId = (id) => BUILDINGS.find((b) => b.id === id);

test("Every floor map is complete: image exists, edges and exits point at real nodes, points lie on the image", () => {
  for (const [key, m] of Object.entries(D.maps)) {
    assert.ok(fs.existsSync(path.join(ROOT, m.img)), key + ": image missing");
    assert.ok(m.w > 100 && m.h > 100 && m.mpp > 0, key + ": size/scale");
    const inside = (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= m.w && p[1] <= m.h;
    for (const [a, b] of m.edges) assert.ok(m.nodes[a] && m.nodes[b], key + ": edge " + a + "-" + b);
    for (const n of Object.values(m.nodes)) assert.ok(inside(n), key + ": node off the image");
    for (const e of m.exits) {
      assert.ok(m.nodes[e.node], key + ": exit " + e.id + " joins a missing node");
      assert.ok(inside(e.at), key + ": exit " + e.id + " off the image");
      assert.match(e.kind, /^(stairs|lift|entrance|door|sign)$/);
    }
    assert.ok(m.exits.some((e) => e.kind === "stairs" || e.kind === "lift"), key + ": no stairs or lift");
  }
});

test("Every room on a floor map can be reached from every stairs, lift and door on that floor", () => {
  for (const [bid, floors] of Object.entries(D.buildings)) {
    for (const [floor, e] of Object.entries(floors)) {
      const m = D.maps[e.map];
      for (const [num, p] of Object.entries(e.rooms)) {
        assert.ok(p[0] >= 0 && p[1] >= 0 && p[0] <= m.w && p[1] <= m.h, bid + " " + num + " off the image");
        for (const ex of m.exits) {
          const r = I.route(m, ex.id, p);
          assert.ok(r && r.points.length >= 2, bid + " F" + floor + " " + num + " unreachable from " + ex.id);
        }
      }
    }
  }
});

test("The floor maps cover the room lists of buildings 6, 7, 9 and M (except rooms the signs do not show)", () => {
  for (const id of ["B6", "B7", "B9", "CCE"]) {
    const b = byId(id);
    for (const f of b.floors) {
      const e = D.buildings[id][f.floor];
      assert.ok(e, id + " floor " + f.floor + " has no map");
      const missing = f.rooms.filter((r) => !e.rooms[r.number]).map((r) => r.number);
      assert.deepEqual(missing, e.missing || [], id + " F" + f.floor + " rooms without a position");
    }
  }
});

test("cleanRoom reads the forms students type", () => {
  assert.equal(I.cleanRoom("6-326"), "326");
  assert.equal(I.cleanRoom(" 326호 "), "326");
  assert.equal(I.cleanRoom("m-224"), "224");
  assert.equal(I.cleanRoom("7호관 432a"), "432A");
  assert.equal(I.cleanRoom("60주년-511"), "511");
});

test("locate finds the floor from the room number, and flags rooms placed from another floor", () => {
  const a = I.locate(D, "B6", "6-326");
  assert.equal(a.floor, 3); assert.equal(a.mapKey, "B6-B9-3F"); assert.equal(a.approx, "");
  assert.equal(I.locate(D, "B6", "523B").floor, 5);
  assert.equal(I.locate(D, "B7", "A", 2).room, "A");
  assert.ok(I.locate(D, "B9", "413").approx, "9-4xx numbers were unreadable, so they are marked approximate");
  assert.equal(I.locate(D, "B6", "999"), null);
  assert.equal(I.locate(D, "LIB", "101"), null);
  assert.deepEqual(I.floorsOf(D, "B6"), [2, 3, 4, 5, 6, 7]);
  assert.deepEqual(I.floorsOf(D, "CCE"), [2, 3]);
});

test("6-326: from the west stairs, turn right, the room is on the right (checked against the 3rd-floor sign)", () => {
  const loc = I.locate(D, "B6", "326");
  const best = I.bestStart(loc.map, loc.point, {});
  assert.equal(best.exit.id, "sW", "the stairs beside 6-327 are the closest");
  const s = I.steps(loc.map, best.route, { floor: 3, label: "Room 326" });
  assert.match(s[0], /3rd floor .*stairs beside 6-327/);
  assert.ok(s.some((x) => /^Turn right/.test(x)), s.join(" | "));
  assert.equal(s[s.length - 1], "Room 326 is on your right.");
});

test("6-312: from the corner stairs, turn left; the room is on the left", () => {
  const loc = I.locate(D, "B6", "312");
  const r = I.route(loc.map, "sNW", loc.point);
  const s = I.steps(loc.map, r, { floor: 3, label: "Room 312" });
  assert.ok(s.some((x) => /^Turn left/.test(x)), s.join(" | "));
  assert.equal(s[s.length - 1], "Room 312 is on your left.");
});

test("A route starts at the chosen exit, ends at the corridor point nearest the room, and has a sane length", () => {
  const loc = I.locate(D, "CCE", "M-224");
  const r = I.route(loc.map, "sE", loc.point);
  assert.deepEqual(r.points[0], loc.map.exits.find((e) => e.id === "sE").at);
  assert.deepEqual(r.points[r.points.length - 1], r.door);
  const m = I.metres(loc.map, r.length);
  assert.ok(m > 20 && m < 80, "224 from the far stairs is a corridor-length walk, got " + m.toFixed(1) + " m");
  assert.equal(I.route(loc.map, "nope", loc.point), null);
});

test("Avoid stairs: uses the lift where the sign shows one, otherwise says no lift is marked", () => {
  const sc = I.locate(D, "B7", "601G");
  const a = I.bestStart(sc.map, sc.point, { avoidSteps: true });
  assert.equal(a.exit.kind, "lift"); assert.equal(a.liftMissing, false);
  assert.match(I.steps(sc.map, a.route, { floor: 6, label: "Room 601G" })[0], /Take the lift to the 6th floor/);
  const six = I.locate(D, "B6", "326");
  const b = I.bestStart(six.map, six.point, { avoidSteps: true });
  assert.equal(b.exit.kind, "stairs"); assert.equal(b.liftMissing, true);
});

test("Turn words follow image coordinates (y grows downwards)", () => {
  assert.ok(I.angle([1, 0], [0, 1]) > 80, "east then south (down) is a right turn");
  assert.ok(I.angle([1, 0], [0, -1]) < -80, "east then north (up) is a left turn");
  assert.ok(Math.abs(I.angle([1, 0], [1, 0.05])) < 5, "almost straight");
});

test("New buildings: 60th Anniversary Hall floors with ISE/IBT classes and offices, Building 5 South wing", () => {
  const where = (bid, room) => { const r = I.locate(D, bid, room); return r && r.floor + " " + r.mapKey; };
  assert.equal(where("B60", "107"), "1 B60-1F");
  assert.equal(where("B60", "302"), "3 B60-3F");
  assert.equal(where("B60", "511"), "5 B60-5F");
  assert.equal(where("B60", "701"), "7 B60-7F");
  assert.equal(where("B60", "705"), "7 B60-7F");
  assert.equal(where("B60", "808"), "8 B60-8F");
  assert.equal(where("B60", "1222"), "12 B60-12F", "Kyung Mi Bae's office");
  assert.equal(where("B5", "S135C"), "1 B5-1F", "Victoria Kim's office");
  assert.equal(where("B5", "S116"), "1 B5-1F");
  assert.equal(where("B5", "S307"), "3 B5S-3F", "Bona Kim's office");
  assert.equal(where("B60", "1408"), "14 B60-14F");
  assert.equal(where("B60", "904"), "9 B60-9F", "reading room");
  assert.equal(where("LIB", "3W"), "3 LIB-3F", "library reading area");
  assert.deepEqual(I.floorsOf(D, "B60"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(I.floorsOf(D, "LIB"), [1, 2, 3, 4, 5]);
  const r = I.locate(D, "B60", "1222");
  const best = I.bestStart(r.map, r.point, {});
  assert.ok(best && best.route && best.route.points.length >= 2, "a way from the stairs to 1222");
});

test("Every room on the new floor maps is in the building's room list, and the other way round", () => {
  for (const bid of ["B60", "B5", "LIB"]) {
    const listed = new Set();
    byId(bid).floors.forEach((f) => f.rooms.forEach((r) => listed.add(r.number)));
    const mapped = new Set();
    Object.values(D.buildings[bid]).forEach((e) => Object.keys(e.rooms).forEach((n) => mapped.add(n)));
    for (const n of mapped) assert.ok(listed.has(n), bid + " " + n + " is on a map but not in the list");
    const extra = [...listed].filter((n) => !mapped.has(n));
    assert.deepEqual(extra.sort(), bid === "B5" ? ["S112", "S112A", "S125B", "S130"] : [], bid + " listed but not on a map");
  }
});
