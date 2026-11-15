/*
 * InhaAssist walking routes on campus (no DOM, no network).
 *
 * The campus walkways are a graph: points (nodes) joined by straight path
 * segments (edges), drawn by the team with tools/draw-paths.html and stored in
 * data/paths.js. To route from A to B:
 *   1. A and B are joined to their nearest path points (a short walk onto the path),
 *   2. Dijkstra's algorithm finds the shortest way through the path network,
 *   3. the result is a list of [lat, lng] points to draw, plus its length.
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

  // Adjacency list { id: [{ to, w }] } with edge weights in metres.
  function buildGraph(paths) {
    var nodes = {}, adj = {};
    ((paths && paths.nodes) || []).forEach(function (n) { nodes[n.id] = n; adj[n.id] = []; });
    ((paths && paths.edges) || []).forEach(function (e) {
      var a = nodes[e[0]], b = nodes[e[1]];
      if (!a || !b || a === b) return;
      var w = dist(a, b);
      adj[a.id].push({ to: b.id, w: w });
      adj[b.id].push({ to: a.id, w: w });
    });
    return { nodes: nodes, adj: adj };
  }

  // Dijkstra's shortest path. Returns { path: [ids], meters } or null if unreachable.
  // A simple array scan is fast enough for a campus-sized graph (hundreds of nodes).
  function shortestPath(graph, start, goal) {
    var distTo = {}, prev = {}, done = {}, open = [start];
    distTo[start] = 0;
    while (open.length) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (distTo[open[i]] < distTo[open[bi]]) bi = i;
      var u = open.splice(bi, 1)[0];
      if (done[u]) continue;
      done[u] = true;
      if (u === goal) break;
      (graph.adj[u] || []).forEach(function (e) {
        var nd = distTo[u] + e.w;
        if (!(e.to in distTo) || nd < distTo[e.to]) {
          distTo[e.to] = nd; prev[e.to] = u; open.push(e.to);
        }
      });
    }
    if (!(goal in distTo)) return null;
    var path = [goal];
    while (path[0] !== start) path.unshift(prev[path[0]]);
    return { path: path, meters: distTo[goal] };
  }

  // The k path points closest to p, within maxMeters.
  function nearestNodes(graph, p, k, maxMeters) {
    return Object.keys(graph.nodes)
      .map(function (id) { return { id: id, d: dist(p, graph.nodes[id]) }; })
      .filter(function (x) { return x.d <= maxMeters; })
      .sort(function (a, b) { return a.d - b.d; })
      .slice(0, k);
  }

  // Compass direction from a to b, e.g. "north-east".
  function bearingName(a, b) {
    var y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
    var x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
            Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
    var deg = (Math.atan2(y, x) / RAD + 360) % 360;
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
  }

  // Merge consecutive legs that go roughly the same way into simple steps:
  // [{ dir: "north-east", meters: 120 }, ...]
  function stepsOf(points) {
    var steps = [];
    for (var i = 1; i < points.length; i++) {
      var a = { lat: points[i - 1][0], lng: points[i - 1][1] }, b = { lat: points[i][0], lng: points[i][1] };
      var d = dist(a, b);
      if (d < 1) continue;
      var dir = bearingName(a, b);
      var last = steps[steps.length - 1];
      if (last && last.dir === dir) last.meters += d; else steps.push({ dir: dir, meters: d });
    }
    // fold tiny wiggles (< 15 m) into the previous step
    return steps.filter(function (s, i) { return i === 0 || s.meters >= 15; })
      .map(function (s) { return { dir: s.dir, meters: Math.round(s.meters) }; });
  }

  function straight(from, to) {
    var pts = [[from.lat, from.lng], [to.lat, to.lng]];
    return { points: pts, meters: dist(from, to), viaPaths: false, steps: stepsOf(pts) };
  }

  // from, to: { lat, lng }. opts.snapMeters: how far a point may be from a path (default 120).
  function routeBetween(from, to, paths, opts) {
    var snap = (opts && opts.snapMeters) || 120;
    var g = buildGraph(paths);
    if (!Object.keys(g.nodes).length) return straight(from, to);

    var starts = nearestNodes(g, from, 3, snap), ends = nearestNodes(g, to, 3, snap);
    if (!starts.length || !ends.length) return straight(from, to);

    var best = null;
    starts.forEach(function (s) {
      ends.forEach(function (e) {
        var sp = shortestPath(g, s.id, e.id);
        if (!sp) return;
        // Walking off the paths (onto and off the network) counts 3x, so the route joins
        // the nearest path instead of cutting across buildings and lawns.
        var cost = OFF_PATH * s.d + sp.meters + OFF_PATH * e.d;
        var total = s.d + sp.meters + e.d;
        if (!best || cost < best.cost) best = { cost: cost, total: total, path: sp.path };
      });
    });
    // No connected way, or the path detour is absurd compared with the straight line.
    var direct = dist(from, to);
    if (!best || (direct < 40 && best.total > direct * 3)) return straight(from, to);

    var pts = [[from.lat, from.lng]];
    best.path.forEach(function (id) { pts.push([g.nodes[id].lat, g.nodes[id].lng]); });
    pts.push([to.lat, to.lng]);
    return { points: pts, meters: best.total, viaPaths: true, steps: stepsOf(pts) };
  }

  var api = {
    buildGraph: buildGraph, shortestPath: shortestPath, nearestNodes: nearestNodes,
    routeBetween: routeBetween, bearingName: bearingName, stepsOf: stepsOf, dist: dist
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaRoute = api;
})(this);
