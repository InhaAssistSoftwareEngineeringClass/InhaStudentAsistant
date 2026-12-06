/*
 * InhaAssist walking routes on campus (no DOM, no network).
 *
 * The walkways are a graph: points (nodes) joined by straight segments (edges).
 * data/paths.js holds them, either in the compact OpenStreetMap format made by
 * tools/osm-to-paths.mjs ({ origin, pts, edges, classes, names }) or as drawn with
 * tools/draw-paths.html ({ nodes: [{ id, lat, lng }], edges: [[idA, idB]] }).
 * To route from A to B:
 *   1. A and B are joined to their nearest path points (a short walk onto the path),
 *   2. Dijkstra's algorithm finds the best way through the network: footpaths count
 *      as their length, busy roads count a little longer, so quiet walkways win,
 *   3. the result is a list of [lat, lng] points to draw, its length, and steps
 *      with street names where the map has them.
 * Without path data (or when A or B is far from any path) the route is the
 * straight line, and the result says so, so the app can label it honestly.
 *
 *   routeBetween(from, to, paths, opts) -> { points, meters, viaPaths, steps }
 */
(function (root) {
  var R = 6371000, RAD = Math.PI / 180;
  var OFF_PATH = 3; // cost factor for walking where there is no drawn path

  function dist(a, b) {
    var dLat = (b.lat - a.lat) * RAD, dLng = (b.lng - a.lng) * RAD;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // How much longer each kind of way "feels" than its length (index = class in the data).
  // footpath, steps, street, road, main road
  var CLASS_COST = [1, 1.15, 1.05, 1.15, 1.3];

  // Adjacency list { id: [{ to, w, c, n }] }: w = metres, c = cost, n = street name.
  // Built once per data object (the OpenStreetMap network has thousands of points).
  function buildGraph(paths) {
    if (paths && paths.__graph) return paths.__graph;
    var nodes = {}, adj = {}, list = [];
    function add(id, lat, lng) { var n = { id: id, lat: lat, lng: lng }; nodes[id] = n; adj[id] = []; list.push(n); }
    function link(a, b, cls, name) {
      if (!a || !b || a === b) return;
      var w = dist(a, b), c = w * (CLASS_COST[cls] || 1);
      var st = cls === 1; // steps
      adj[a.id].push({ to: b.id, w: w, c: c, n: name || "", s: st });
      adj[b.id].push({ to: a.id, w: w, c: c, n: name || "", s: st });
    }
    if (paths && paths.pts) {
      var o = paths.origin || [0, 0], pts = paths.pts, ed = paths.edges || [], names = paths.names || [];
      for (var i = 0; i + 1 < pts.length; i += 2) add(String(i / 2), o[0] + pts[i] / 1e6, o[1] + pts[i + 1] / 1e6);
      for (var j = 0; j + 3 < ed.length; j += 4) link(nodes[ed[j]], nodes[ed[j + 1]], ed[j + 2], names[ed[j + 3]]);
    } else {
      ((paths && paths.nodes) || []).forEach(function (n) { add(n.id, n.lat, n.lng); });
      ((paths && paths.edges) || []).forEach(function (e) { link(nodes[e[0]], nodes[e[1]], e[2] || 0, e[3] || ""); });
    }
    var g = { nodes: nodes, adj: adj, list: list };
    if (paths && Object.defineProperty && list.length) {
      try { Object.defineProperty(paths, "__graph", { value: g, enumerable: false }); } catch (e) { /* frozen */ }
    }
    return g;
  }

  // Small binary heap of [cost, id] for Dijkstra.
  function Heap() { this.a = []; }
  Heap.prototype.push = function (x) {
    var a = this.a; a.push(x);
    for (var i = a.length - 1; i > 0;) {
      var p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break;
      var t = a[p]; a[p] = a[i]; a[i] = t; i = p;
    }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (var i = 0;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        var t = a[m]; a[m] = a[i]; a[i] = t; i = m;
      }
    }
    return top;
  };

  // Dijkstra from several start points (each with a starting cost) until the cheapest
  // goal is settled. goals: { id: extra cost to finish from there }.
  // Returns { path: [ids], cost, meters, names: [street name per segment] } or null.
  // opts.avoidSteps: steps count 25 times their cost, so any step-free way of a
  // sensible length wins; if there is none, the route still uses the steps.
  var STEP_PENALTY = 25;
  function search(graph, sources, goals, opts) {
    var avoid = !!(opts && opts.avoidSteps);
    var cost = {}, prev = {}, prevEdge = {}, done = {}, h = new Heap(), left = Object.keys(goals).length;
    var best = null;
    sources.forEach(function (s) {
      if (!(s.id in graph.adj)) return;
      if (!(s.id in cost) || s.cost < cost[s.id]) { cost[s.id] = s.cost; prev[s.id] = null; h.push([s.cost, s.id]); }
    });
    while (h.a.length) {
      var top = h.pop(), u = top[1];
      if (done[u]) continue;
      done[u] = true;
      if (best && top[0] >= best.total) break;
      if (u in goals) {
        var total = cost[u] + goals[u];
        if (!best || total < best.total) best = { id: u, total: total };
        if (--left === 0) break;
      }
      var es = graph.adj[u];
      for (var i = 0; i < es.length; i++) {
        var e = es[i], nc = cost[u] + (avoid && e.s ? e.c * STEP_PENALTY : e.c);
        if (!(e.to in cost) || nc < cost[e.to]) { cost[e.to] = nc; prev[e.to] = u; prevEdge[e.to] = e; h.push([nc, e.to]); }
      }
    }
    if (!best) return null;
    var path = [best.id], names = [], meters = 0, plain = 0, steps = 0;
    while (prev[path[0]] !== null && prev[path[0]] !== undefined) {
      var ed = prevEdge[path[0]];
      meters += ed.w; plain += ed.c; if (ed.s) steps++; names.unshift(ed.n);
      path.unshift(prev[path[0]]);
    }
    var startCost = 0;
    sources.forEach(function (src) { if (src.id === path[0]) startCost = src.cost; });
    // plain: the total without the stairs penalty (to compare with walking straight across)
    return { path: path, cost: cost[best.id], meters: meters, names: names, total: best.total,
             plain: startCost + plain + goals[best.id], steps: steps };
  }

  // Shortest path between two points of the graph. Returns { path: [ids], meters } or null.
  function shortestPath(graph, start, goal) {
    var goals = {}; goals[goal] = 0;
    var r = search(graph, [{ id: start, cost: 0 }], goals);
    return r ? { path: r.path, meters: r.meters, names: r.names } : null;
  }

  // The k path points closest to p, within maxMeters.
  function nearestNodes(graph, p, k, maxMeters) {
    var out = [], dLat = maxMeters / 111000;
    for (var i = 0; i < graph.list.length; i++) {
      var n = graph.list[i];
      if (Math.abs(n.lat - p.lat) > dLat) continue; // quick reject before the exact distance
      var d = dist(p, n);
      if (d <= maxMeters) out.push({ id: n.id, d: d });
    }
    return out.sort(function (a, b) { return a.d - b.d; }).slice(0, k);
  }

  // Compass direction from a to b, e.g. "north-east".
  function bearingName(a, b) {
    var y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
    var x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
            Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
    var deg = (Math.atan2(y, x) / RAD + 360) % 360;
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
  }

  // Merge the route into simple steps: [{ dir: "north-east", meters: 120, name: "Inha-ro" }, ...]
  // names[i] is the street name of the leg from points[i] to points[i+1] ("" if none).
  // Legs on the same named street become one step; unnamed legs merge while they keep
  // the same direction.
  function stepsOf(points, names) {
    var steps = [];
    for (var i = 1; i < points.length; i++) {
      var a = { lat: points[i - 1][0], lng: points[i - 1][1] }, b = { lat: points[i][0], lng: points[i][1] };
      var d = dist(a, b);
      if (d < 1) continue;
      var name = (names && names[i - 1]) || "", dir = bearingName(a, b);
      var last = steps[steps.length - 1];
      if (last && ((name && last.name === name) || (!name && !last.name && last.dir === dir))) {
        last.meters += d; last.to = b;
      } else steps.push({ dir: dir, meters: d, name: name, from: a, to: b });
    }
    steps.forEach(function (s) { if (s.name) s.dir = bearingName(s.from, s.to); });
    // fold tiny wiggles (< 15 m) into the step before
    var out = [];
    steps.forEach(function (s, i) {
      if (i > 0 && s.meters < 15 && out.length) { out[out.length - 1].meters += s.meters; return; }
      out.push(s);
    });
    return out.map(function (s) { return { dir: s.dir, meters: Math.round(s.meters), name: s.name }; });
  }

  // Is p inside the area the walkway data covers (with a small margin)?
  function covers(paths, p) {
    var b = paths && paths.bounds;
    if (!b) {
      var g = buildGraph(paths);
      return g.list.length > 0 && nearestNodes(g, p, 1, 300).length > 0;
    }
    var m = 0.002; // about 200 m
    return p.lat >= b[0][0] - m && p.lat <= b[1][0] + m && p.lng >= b[0][1] - m && p.lng <= b[1][1] + m;
  }

  function straight(from, to) {
    var pts = [[from.lat, from.lng], [to.lat, to.lng]];
    return { points: pts, names: [""], meters: dist(from, to), viaPaths: false, steps: stepsOf(pts) };
  }

  // from, to: { lat, lng }. opts.snapMeters: how far a point may be from a path (default 120);
  // opts.avoidSteps: prefer step-free ways. The result's `stairs` counts step segments used.
  function routeBetween(from, to, paths, opts) {
    var snap = (opts && opts.snapMeters) || 120;
    var g = buildGraph(paths);
    if (!g.list.length) return straight(from, to);

    var starts = nearestNodes(g, from, 6, snap), ends = nearestNodes(g, to, 6, snap);
    if (!starts.length || !ends.length) return straight(from, to);

    // Walking off the paths (onto and off the network) counts 3x, so the route joins
    // the nearest path instead of cutting across buildings and lawns.
    var goals = {};
    ends.forEach(function (e) { goals[e.id] = OFF_PATH * e.d; });
    var r = search(g, starts.map(function (s) { return { id: s.id, cost: OFF_PATH * s.d }; }), goals, opts);
    if (!r) return straight(from, to);
    var s0 = starts.filter(function (s) { return s.id === r.path[0]; })[0];
    var e0 = ends.filter(function (e) { return e.id === r.path[r.path.length - 1]; })[0];
    var total = s0.d + r.meters + e0.d;

    // Walking straight across (counted 3x, like any walk off the paths) is the better choice
    // when the mapped paths only go a long way round, e.g. two buildings side by side.
    var direct = dist(from, to);
    if (OFF_PATH * direct <= r.plain || (direct < 40 && total > direct * 3)) {
      var st = straight(from, to); st.short = true; return st;
    }

    var pts = [[from.lat, from.lng]];
    r.path.forEach(function (id) { pts.push([g.nodes[id].lat, g.nodes[id].lng]); });
    pts.push([to.lat, to.lng]);
    var names = [""].concat(r.names, [""]);
    return { points: pts, names: names, meters: total, viaPaths: true, steps: stepsOf(pts, names),
             stairs: r.steps, avoidSteps: !!(opts && opts.avoidSteps) };
  }

  var api = {
    buildGraph: buildGraph, shortestPath: shortestPath, nearestNodes: nearestNodes,
    routeBetween: routeBetween, bearingName: bearingName, stepsOf: stepsOf, dist: dist, covers: covers
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaRoute = api;
})(this);
