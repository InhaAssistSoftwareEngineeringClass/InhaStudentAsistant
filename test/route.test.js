// Unit tests for campus routing (src/route.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../src/route.js");

// A small test campus near Inha (about 11 m per 0.0001° of latitude, 9 m per 0.0001° of longitude).
//   A ---- B ---- C        Two ways from A to E:
//   |             |        A-B-C-E (short) and A-F-G-E (long detour south).
//   F ---- G ---- E
//   (G-E is long: G is far west of E)
const O = { lat: 37.4500, lng: 126.6540 };
const p = (dy, dx) => ({ lat: +(O.lat + dy * 0.0001).toFixed(6), lng: +(O.lng + dx * 0.0001).toFixed(6) });
const paths = {
  nodes: [
    { id: "A", ...p(0, 0) }, { id: "B", ...p(0, 5) }, { id: "C", ...p(0, 10) },
    { id: "F", ...p(-8, 0) }, { id: "G", ...p(-8, 2) }, { id: "E", ...p(-4, 10) },
    { id: "X", ...p(30, 30) } // island: not connected to anything
  ],
  edges: [["A", "B"], ["B", "C"], ["C", "E"], ["A", "F"], ["F", "G"], ["G", "E"]]
};

test("Graph: edges are two-way with lengths in metres", () => {
  const g = R.buildGraph(paths);
  const ab = g.adj.A.find((e) => e.to === "B");
  assert.ok(ab.w > 40 && ab.w < 50, `A-B ${ab.w} m`);
  assert.ok(g.adj.B.some((e) => e.to === "A"), "B-A exists");
});

test("Dijkstra picks the shorter of two ways (A-B-C-E, not A-F-G-E)", () => {
  const sp = R.shortestPath(R.buildGraph(paths), "A", "E");
  assert.deepEqual(sp.path, ["A", "B", "C", "E"]);
});

test("Dijkstra: an unconnected point is unreachable", () => {
  assert.equal(R.shortestPath(R.buildGraph(paths), "A", "X"), null);
});

test("Route follows the paths and is longer than the straight line", () => {
  const from = p(1, -1), to = p(-4, 11); // next to A, next to E
  const r = R.routeBetween(from, to, paths);
  assert.equal(r.viaPaths, true);
  assert.deepEqual(r.points.slice(1, -1).map((q) => q.join()), ["A", "B", "C", "E"].map((id) => {
    const n = paths.nodes.find((x) => x.id === id); return [n.lat, n.lng].join();
  }));
  assert.ok(r.meters > R.dist(from, to), "path longer than straight line");
  assert.ok(r.steps.length >= 2 && r.steps[0].dir, "has direction steps");
});

test("No path data: straight line, marked as not via paths", () => {
  const r = R.routeBetween(p(0, 0), p(-4, 10), { nodes: [], edges: [] });
  assert.equal(r.viaPaths, false);
  assert.equal(r.points.length, 2);
});

test("Start far from every path (outside campus): straight line", () => {
  const r = R.routeBetween({ lat: 37.47, lng: 126.70 }, p(-4, 10), paths);
  assert.equal(r.viaPaths, false);
});

test("Compass directions", () => {
  assert.equal(R.bearingName(p(0, 0), p(5, 0)), "north");
  assert.equal(R.bearingName(p(0, 0), p(0, 5)), "east");
  assert.equal(R.bearingName(p(0, 0), p(-5, -5)), "south-west");
});

test("Real data file loads and every edge joins two existing points", () => {
  const data = require("../data/paths.js");
  const ids = new Set(data.nodes.map((n) => n.id));
  assert.equal(ids.size, data.nodes.length, "unique ids");
  for (const [a, b] of data.edges) assert.ok(ids.has(a) && ids.has(b), `edge ${a}-${b}`);
});
