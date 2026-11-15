#!/usr/bin/env node
/*
 * Turn an OpenStreetMap export (GeoJSON from overpass-turbo.eu) into data/paths.js.
 *
 *   node tools/osm-to-paths.mjs export.geojson [south,west,north,east] > data/paths.js
 *
 * The optional box is the area of the query (default below). The app routes from "my
 * location" only inside it; outside, it points to Kakao Map / Google Maps.
 *
 * Query used (overpass-turbo.eu, then Export -> GeoJSON):
 *   [out:json][timeout:120];
 *   way["highway"~"footway|path|pedestrian|steps|service|living_street|residential|track|unclassified|tertiary|secondary|primary|cycleway"]
 *     (37.4300,126.6300,37.4700,126.6850);
 *   out geom;
 *
 * What it does:
 *   - drops ways people may not walk on (foot=no, access=no, car tunnels),
 *   - joins ways where they share a point, and closes tiny gaps (< 3 m) at dead ends,
 *   - removes points that do not change the shape (Douglas–Peucker, 2 m), keeping every junction,
 *   - keeps the connected networks that are big enough to be useful,
 *   - writes a compact file: points as integers (1e-6 degrees from an origin), edges with
 *     a walking class (footpath, steps, street, road, main road) and a street name.
 */
import fs from "node:fs";

const file = process.argv[2];
if (!file) { console.error("usage: node tools/osm-to-paths.mjs export.geojson > data/paths.js"); process.exit(1); }
const gj = JSON.parse(fs.readFileSync(file, "utf8"));
const BOX = (process.argv[3] || "37.4300,126.6300,37.4700,126.6850").split(",").map(Number);

const CLASSES = ["footpath", "steps", "street", "road", "main road"];
function classOf(h) {
  if (/^(footway|pedestrian|path|living_street|track|cycleway)$/.test(h)) return 0;
  if (h === "steps") return 1;
  if (/^(service|residential|unclassified)$/.test(h)) return 2;
  if (/^tertiary(_link)?$/.test(h)) return 3;
  if (/^(secondary|primary|trunk)(_link)?$/.test(h)) return 4;
  return -1;
}

const R = 6371000, RAD = Math.PI / 180;
function meters(a, b) { // a, b: [lng, lat]
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD), y = (b[1] - a[1]) * RAD;
  return Math.sqrt(x * x + y * y) * R;
}
function segDist(p, a, b) { // distance from p to segment a-b, in metres (local flat projection)
  const k = Math.cos(a[1] * RAD) * RAD * R, ky = RAD * R;
  const px = (p[0] - a[0]) * k, py = (p[1] - a[1]) * ky, bx = (b[0] - a[0]) * k, by = (b[1] - a[1]) * ky;
  const L = bx * bx + by * by;
  let t = L ? (px * bx + py * by) / L : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - t * bx, py - t * by);
}
const key = (c) => c[0].toFixed(7) + "," + c[1].toFixed(7);

// 1. Walkable ways
const ways = [];
let skipped = 0;
for (const f of gj.features) {
  const p = f.properties || {}, cls = classOf(p.highway || "");
  if (cls < 0 || p.foot === "no" || (p.access === "no" && p.foot !== "yes") ||
      (p.tunnel === "yes" && cls >= 2 && p.foot !== "yes")) { skipped++; continue; }
  const g = f.geometry;
  const coords = g.type === "LineString" ? g.coordinates : g.type === "Polygon" ? g.coordinates[0] : null;
  if (!coords || coords.length < 2) { skipped++; continue; }
  ways.push({ coords, cls, name: p["name:en"] || p.name || "" });
}

// 2. Junctions: points used more than once (by several ways, or twice in one way) and way ends
const uses = new Map();
for (const w of ways) w.coords.forEach((c, i) => {
  const k = key(c);
  uses.set(k, (uses.get(k) || 0) + (i === 0 || i === w.coords.length - 1 ? 2 : 1));
});

// 3. Simplify each way, keeping junctions
function simplify(coords, keep, tol) {
  const out = new Array(coords.length).fill(false);
  keep.forEach((k, i) => { if (k) out[i] = true; });
  out[0] = out[coords.length - 1] = true;
  const stack = [];
  let last = 0;
  for (let i = 1; i < coords.length; i++) if (out[i]) { stack.push([last, i]); last = i; }
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) { const d = segDist(coords[i], coords[a], coords[b]); if (d > bd) { bd = d; best = i; } }
    if (best >= 0) { out[best] = true; stack.push([a, best], [best, b]); }
  }
  return coords.filter((_, i) => out[i]);
}

const idOf = new Map(), pts = [];
function nodeId(c) {
  const k = key(c);
  if (!idOf.has(k)) { idOf.set(k, pts.length); pts.push(c); }
  return idOf.get(k);
}
const names = [""], nameIdx = new Map([["", 0]]);
const edges = new Map(); // "a-b" -> [a, b, cls, name]
for (const w of ways) {
  const kept = simplify(w.coords, w.coords.map((c) => (uses.get(key(c)) || 0) > 1), 2);
  if (!nameIdx.has(w.name)) { nameIdx.set(w.name, names.length); names.push(w.name); }
  const n = nameIdx.get(w.name);
  for (let i = 1; i < kept.length; i++) {
    const a = nodeId(kept[i - 1]), b = nodeId(kept[i]);
    if (a === b) continue;
    const k = a < b ? a + "-" + b : b + "-" + a;
    const old = edges.get(k);
    if (!old || w.cls < old[2]) edges.set(k, [Math.min(a, b), Math.max(a, b), w.cls, n]);
  }
}

// 4. Close tiny gaps at dead ends (mapping errors): join a dead end to the nearest point within 3 m
const degree = new Array(pts.length).fill(0);
for (const e of edges.values()) { degree[e[0]]++; degree[e[1]]++; }
const grid = new Map(), cell = (c) => Math.floor(c[0] / 0.0001) + ":" + Math.floor(c[1] / 0.0001);
pts.forEach((c, i) => { const k = cell(c); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
let joined = 0;
pts.forEach((c, i) => {
  if (degree[i] !== 1) return;
  const cx = Math.floor(c[0] / 0.0001), cy = Math.floor(c[1] / 0.0001);
  let best = -1, bd = 3;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    for (const j of grid.get(cx + dx + ":" + (cy + dy)) || []) {
      if (j === i) continue;
      const d = meters(c, pts[j]);
      const k = i < j ? i + "-" + j : j + "-" + i;
      if (d < bd && !edges.has(k)) { bd = d; best = j; }
    }
  }
  if (best >= 0) {
    edges.set(i < best ? i + "-" + best : best + "-" + i, [Math.min(i, best), Math.max(i, best), 0, 0]);
    joined++;
  }
});

// 5. Connected networks: keep those with at least 300 m of walkways
const adj = pts.map(() => []);
for (const e of edges.values()) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); }
const comp = new Array(pts.length).fill(-1), compLen = [];
for (let s = 0; s < pts.length; s++) {
  if (comp[s] >= 0 || !adj[s].length) continue;
  const id = compLen.length; compLen.push(0);
  const stack = [s]; comp[s] = id;
  while (stack.length) { const u = stack.pop(); for (const v of adj[u]) if (comp[v] < 0) { comp[v] = id; stack.push(v); } }
}
for (const e of edges.values()) compLen[comp[e[0]]] += meters(pts[e[0]], pts[e[1]]);
const keepComp = compLen.map((L) => L >= 300);

// 6. Renumber and write
const lat0 = 37.43, lng0 = 126.63;
const newId = new Array(pts.length).fill(-1), outPts = [];
pts.forEach((c, i) => {
  if (comp[i] < 0 || !keepComp[comp[i]]) return;
  newId[i] = outPts.length / 2;
  outPts.push(Math.round((c[1] - lat0) * 1e6), Math.round((c[0] - lng0) * 1e6));
});
const outEdges = [];
for (const e of edges.values()) if (newId[e[0]] >= 0 && newId[e[1]] >= 0) outEdges.push(newId[e[0]], newId[e[1]], e[2], e[3]);
const usedNames = new Set(); for (let i = 3; i < outEdges.length; i += 4) usedNames.add(outEdges[i]);
const nameMap = new Map([[0, 0]]), outNames = [""];
[...usedNames].sort((a, b) => a - b).forEach((n) => { if (n && !nameMap.has(n)) { nameMap.set(n, outNames.length); outNames.push(names[n]); } });
for (let i = 3; i < outEdges.length; i += 4) outEdges[i] = nameMap.get(outEdges[i]);

const [minLat, minLng, maxLat, maxLng] = BOX;
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const stats = {
  ways: ways.length, skipped, points: outPts.length / 2, edges: outEdges.length / 4, joinedGaps: joined,
  networksKept: keepComp.filter(Boolean).length, networksDropped: keepComp.filter((k) => !k).length
};
console.error(JSON.stringify(stats));

process.stdout.write(`/*
 * InhaAssist walkways around Inha University, used for in-app walking routes (src/route.js).
 *
 * Source: OpenStreetMap, exported ${gj.timestamp || ""} with overpass-turbo.eu.
 * © OpenStreetMap contributors, available under the Open Database License (ODbL):
 * https://www.openstreetmap.org/copyright
 *
 * Generated by tools/osm-to-paths.mjs — do not edit by hand; fix the map on openstreetmap.org
 * (or draw extra campus paths with tools/draw-paths.html) and generate again.
 *
 * Compact format:
 *   origin: [lat, lng]; pts: flat list of point offsets [dLat, dLng, ...] in 1e-6 degrees
 *   edges: flat list [a, b, class, name, ...]: a and b are point numbers,
 *          class is an index into classes, name an index into names ("" = no name)
 *   bounds: [[south, west], [north, east]]: the area that was exported (ways may reach a bit beyond)
 * ${stats.points} points, ${stats.edges} segments.
 */
(function (root) {
  var PATHS = {
    source: "© OpenStreetMap contributors (ODbL)",
    origin: [${lat0}, ${lng0}],
    bounds: [[${r6(minLat)}, ${r6(minLng)}], [${r6(maxLat)}, ${r6(maxLng)}]],
    classes: ${JSON.stringify(CLASSES)},
    names: ${JSON.stringify(outNames)},
    pts: [${outPts.join(",")}],
    edges: [${outEdges.join(",")}]
  };

  if (typeof module !== "undefined" && module.exports) module.exports = PATHS;
  else root.INHA_PATHS = PATHS;
})(this);
`);
