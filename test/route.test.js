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

test("Quiet footpath beats a main road that is only a little shorter", () => {
  // S -> T: main road straight (100 units), footpath with a small bend (about 104 units)
  const q = (dy, dx) => [Math.round(dy * 100), Math.round(dx * 100)];
  const data = {
    origin: [O.lat, O.lng], classes: ["footpath", "steps", "street", "road", "main road"], names: ["", "Main Rd", "Garden Walk"],
    //      0: S        1: T         2: bend
    pts: [...q(0, 0), ...q(0, 10), ...q(1.5, 5)],
    edges: [0, 1, 4, 1, 0, 2, 0, 2, 2, 1, 0, 2]
  };
  const g = R.buildGraph(data);
  const sp = R.shortestPath(g, "0", "1");
  assert.deepEqual(sp.path, ["0", "2", "1"], "takes the footpath");
  assert.deepEqual(sp.names, ["Garden Walk", "Garden Walk"]);
});

test("Steps name the street and merge legs on the same street", () => {
  const pts = [[37.45, 126.654], [37.4501, 126.6541], [37.4502, 126.6543], [37.4505, 126.6543]];
  const st = R.stepsOf(pts, ["Inha-ro", "Inha-ro", ""]);
  assert.equal(st.length, 2);
  assert.equal(st[0].name, "Inha-ro");
  assert.equal(st[1].dir, "north");
});

test("Two places side by side with no path between them: walk straight across", () => {
  // A and C are 90 m apart, but the only path between them goes far round (A-F-G-E-C)
  const loop = { nodes: paths.nodes, edges: [["A", "F"], ["F", "G"], ["G", "E"], ["E", "C"]] };
  const r = R.routeBetween(p(0, 0.5), p(0, 9.5), loop);
  assert.equal(r.viaPaths, false);
  assert.equal(r.short, true);
});

test("Real OpenStreetMap data: compact file is valid and covers the campus", () => {
  const data = require("../data/paths.js");
  assert.ok(data.pts.length % 2 === 0 && data.edges.length % 4 === 0, "flat lists");
  const n = data.pts.length / 2;
  for (let i = 0; i < data.edges.length; i += 4) {
    assert.ok(data.edges[i] < n && data.edges[i + 1] < n, "edge points exist");
    assert.ok(data.edges[i + 2] < data.classes.length && data.edges[i + 3] < data.names.length, "class and name exist");
  }
  assert.ok(/OpenStreetMap/.test(data.source), "credits OpenStreetMap");
  assert.equal(R.covers(data, { lat: 37.4505, lng: 126.6535 }), true, "campus is covered");
  assert.equal(R.covers(data, { lat: 37.5665, lng: 126.978 }), false, "Seoul City Hall is not");
});

test("Real data: every building is reachable, routes are quick to compute", () => {
  const data = require("../data/paths.js");
  const all = require("../data/buildings.js");
  const B = (all.buildings || all).filter((b) => b.lat);
  const t = Date.now();
  let viaPaths = 0, n = 0;
  for (const a of B) for (const b of B) {
    if (a === b) continue;
    const r = R.routeBetween(a, b, data);
    n++;
    if (r.viaPaths) viaPaths++;
    assert.ok(r.meters >= R.dist(a, b) - 1, "never shorter than the straight line");
  }
  const ms = (Date.now() - t) / n;
  assert.ok(ms < 20, `about ${ms.toFixed(1)} ms per route`);
  assert.ok(viaPaths / n > 0.8, `${viaPaths}/${n} routes follow mapped paths`);
});

test("Avoid stairs: takes the longer step-free way when there is one; says so when there is none", () => {
  // A -> B: 300 m with steps, or about 450 m around on a footpath through C
  const q = (dy, dx) => [Math.round(dy * 100), Math.round(dx * 100)];
  const data = {
    origin: [O.lat, O.lng], classes: ["footpath", "steps", "street", "road", "main road"], names: [""],
    pts: [...q(0, 0), ...q(0, 34), ...q(15, 17)],
    edges: [0, 1, 1, 0, 0, 2, 0, 0, 2, 1, 0, 0]
  };
  const a = { lat: O.lat, lng: O.lng }, b = { lat: O.lat, lng: O.lng + 34 / 1e4 };
  const normal = R.routeBetween(a, b, data);
  assert.equal(normal.stairs, 1, "shortest way uses the steps");
  const free = R.routeBetween(a, b, data, { avoidSteps: true });
  assert.equal(free.stairs, 0, "step-free way");
  assert.equal(free.avoidSteps, true);
  assert.ok(free.meters > normal.meters);
  const onlySteps = { ...data, edges: [0, 1, 1, 0] };
  assert.equal(R.routeBetween(a, b, onlySteps, { avoidSteps: true }).stairs, 1, "no step-free way: still a route, with stairs");
});
