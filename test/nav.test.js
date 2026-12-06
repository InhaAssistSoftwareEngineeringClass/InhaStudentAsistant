// Unit tests for live walking guidance (src/nav.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../src/nav.js");
const R = require("../src/route.js");

// An L-shaped route near campus: 200 m east along "Inha-ro", then 100 m north on "Campus Walk".
// 0.0001° latitude ≈ 11.1 m; 0.0001° longitude ≈ 8.8 m here.
const O = [37.4500, 126.6540];
const at = (north, east) => [+(O[0] + north / 111195).toFixed(7), +(O[1] + east / (111195 * Math.cos(O[0] * Math.PI / 180))).toFixed(7)];
const route = {
  points: [at(0, 0), at(0, 100), at(0, 200), at(100, 200)],
  names: ["Inha-ro", "Inha-ro", "Campus Walk"]
};

test("Turn names from two bearings", () => {
  assert.equal(N.turnName(90, 0), "left");
  assert.equal(N.turnName(90, 180), "right");
  assert.equal(N.turnName(90, 100), "straight");
  assert.equal(N.turnName(90, 130), "slight right");
  assert.equal(N.turnName(0, 185), "u-turn");
  assert.equal(N.turnName(0, 210), "sharp left");
});

test("At the start: 200 m on Inha-ro, then turn left onto Campus Walk", () => {
  const g = N.guidance(route, at(0, 0), 0);
  assert.equal(g.dir, "east");
  assert.equal(g.name, "Inha-ro");
  assert.ok(Math.abs(g.toTurn - 200) < 2, `toTurn ${g.toTurn}`);
  assert.equal(g.turn, "left");
  assert.equal(g.onto, "Campus Walk");
  assert.ok(Math.abs(g.remaining - 300) < 3);
  assert.equal(g.arrived, false);
  assert.equal(N.sentence(g, "Library"), "Then turn left onto Campus Walk");
});

test("Walking along: a GPS fix 8 m beside the road snaps to it and counts down", () => {
  const g = N.guidance(route, at(8, 150), 0);
  assert.ok(g.off > 6 && g.off < 10, `off ${g.off}`);
  assert.equal(g.offRoute, false);
  assert.ok(Math.abs(g.toTurn - 50) < 2, `toTurn ${g.toTurn}`);
  assert.ok(Math.abs(g.remaining - 150) < 3);
});

test("After the turn: last leg, then arrival within 20 m", () => {
  const g = N.guidance(route, at(40, 200), 1);
  assert.equal(g.last, true);
  assert.equal(g.dir, "north");
  assert.equal(N.sentence(g, "Library"), "Continue to Library");
  assert.equal(N.guidance(route, at(90, 201), 2).arrived, true);
});

test("Off route: 60 m away from the line", () => {
  const g = N.guidance(route, at(-60, 100), 0);
  assert.equal(g.offRoute, true);
});

test("Works on a real route between two buildings", () => {
  const paths = require("../data/paths.js");
  const B = require("../data/buildings.js");
  const list = B.buildings || B;
  const main = list.find((b) => b.id === "MAIN"), ht = list.find((b) => b.id === "HT");
  const r = R.routeBetween(main, ht, paths);
  assert.equal(r.names.length, r.points.length - 1, "one name per segment");
  const mid = r.points[Math.floor(r.points.length / 2)];
  const g = N.guidance(r, mid, 0);
  assert.ok(g.remaining > 0 && g.remaining < r.meters, "remaining shrinks along the way");
  assert.ok(N.guidance(r, [ht.lat, ht.lng], 0).arrived, "arrives at the building");
});

test("Voice: start, 30 m before the turn, after the turn, arrival — each said once", () => {
  const st = {};
  const say = (n, e, hint) => N.speechFor(N.guidance(route, at(n, e), hint), st, "Library");
  assert.equal(say(0, 0, 0), "Head east on Inha-ro for 200 meters, then turn left onto Campus Walk.");
  assert.equal(say(0, 50, 0), null, "nothing new to say");
  assert.equal(say(0, 170, 1), "In 30 meters, turn left onto Campus Walk.");
  assert.equal(say(0, 180, 1), null, "not repeated");
  assert.equal(say(10, 200, 2), "Continue north on Campus Walk. Your destination is in 90 meters.");
  assert.equal(say(65, 200, 2), "Your destination is ahead.");
  assert.equal(say(95, 200, 2), "You have arrived at Library.");
  assert.equal(say(98, 200, 2), null);
});

test("Spoken distances are rounded like a maps app", () => {
  assert.equal(N.spokenDistance(27), "30 meters");
  assert.equal(N.spokenDistance(4), "10 meters");
  assert.equal(N.spokenDistance(163), "150 meters");
  assert.equal(N.spokenDistance(1260), "1.3 kilometers");
});
