/*
 * Directions inside a building, drawn on the team's photos of the escape-plan signs.
 * Pure logic (no DOM), so it runs in Node tests too.
 *
 *   floorsOf(indoor, buildingId)                 -> [2, 3, 4, ...] floors that have a map
 *   cleanRoom("6-326호")                          -> "326"
 *   locate(indoor, buildingId, room, floor?)     -> { floor, mapKey, map, point, approx } | null
 *   startChoices(map)                            -> exits a person can start from (stairs, lift, doors, the sign)
 *   bestStart(map, point, { avoidSteps })        -> { exit, route, liftMissing } (shortest walk to the room)
 *   route(map, exitId, point)                    -> { exit, points, door, target, length } | null
 *   steps(map, r, ctx)                           -> ["Go up to floor 3 by ...", "Turn right and walk about 25 m", ...]
 *   metres(map, px)                              -> rough walking distance in metres
 *   ordinal(3)                                   -> "3rd"
 *
 * Map coordinates are image pixels (x right, y down), so a positive cross product is a right turn.
 */
(function (root) {
  "use strict";

  function floorsOf(indoor, buildingId) {
    var b = indoor && indoor.buildings && indoor.buildings[buildingId];
    if (!b) return [];
    return Object.keys(b).map(Number).sort(function (x, y) { return x - y; });
  }

  // "6-326", "326호", " 326 ", "m-224", "7호관 432a" -> the room's own number ("326", "224", "432A")
  function cleanRoom(raw) {
    var s = String(raw || "").trim().toUpperCase().replace(/호$/, "").replace(/\s+/g, " ");
    var parts = s.split(/[\s]+/);
    s = parts[parts.length - 1];
    var dash = s.lastIndexOf("-");
    if (dash >= 0) s = s.slice(dash + 1);
    return s.replace(/호$/, "");
  }

  function floorGuess(room) {
    var m = /^(\d)\d{2}/.exec(room);
    return m ? Number(m[1]) : null;
  }

  function locate(indoor, buildingId, room, floor) {
    var b = indoor && indoor.buildings && indoor.buildings[buildingId];
    if (!b) return null;
    var num = cleanRoom(room);
    if (!num) return null;
    var order = floorsOf(indoor, buildingId);
    var first = floor != null ? Number(floor) : floorGuess(num);
    if (first != null) order = [first].concat(order.filter(function (f) { return f !== first; }));
    for (var i = 0; i < order.length; i++) {
      var e = b[order[i]];
      if (e && e.rooms[num]) {
        return { floor: order[i], room: num, mapKey: e.map, map: indoor.maps[e.map], point: e.rooms[num], approx: e.approx || "" };
      }
    }
    return null;
  }

  function dist(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy); }

  // Closest point to p on any corridor (edge) of the map.
  function door(map, p) {
    var best = null;
    map.edges.forEach(function (e) {
      var a = map.nodes[e[0]], b = map.nodes[e[1]];
      var dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
      var t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      var q = [a[0] + dx * t, a[1] + dy * t];
      var d = dist(p, q);
      if (!best || d < best.dist) best = { a: e[0], b: e[1], t: t, point: [Math.round(q[0]), Math.round(q[1])], dist: d };
    });
    return best;
  }

  function exitById(map, id) {
    for (var i = 0; i < map.exits.length; i++) if (map.exits[i].id === id) return map.exits[i];
    return null;
  }

  // Shortest corridor path from an exit to the point on the corridor nearest the room.
  function route(map, exitId, point) {
    var ex = exitById(map, exitId);
    if (!ex || !map.nodes[ex.node]) return null;
    var d = door(map, point);
    if (!d) return null;
    var adj = {};
    function link(u, v) {
      var w = dist(pos(u), pos(v));
      (adj[u] = adj[u] || []).push([v, w]);
      (adj[v] = adj[v] || []).push([u, w]);
    }
    function pos(id) { return id === "@door" ? d.point : map.nodes[id]; }
    map.edges.forEach(function (e) {
      var same = (e[0] === d.a && e[1] === d.b);
      if (same) { link(e[0], "@door"); link("@door", e[1]); } else link(e[0], e[1]);
    });
    // Dijkstra (graphs here have under 20 nodes, so a simple scan is enough).
    var distTo = {}, prev = {}, done = {};
    distTo[ex.node] = 0;
    for (;;) {
      var u = null;
      Object.keys(distTo).forEach(function (k) { if (!done[k] && (u === null || distTo[k] < distTo[u])) u = k; });
      if (u === null) break;
      if (u === "@door") break;
      done[u] = true;
      (adj[u] || []).forEach(function (vw) {
        var nd = distTo[u] + vw[1];
        if (distTo[vw[0]] === undefined || nd < distTo[vw[0]]) { distTo[vw[0]] = nd; prev[vw[0]] = u; }
      });
    }
    if (distTo["@door"] === undefined) return null;
    var chain = ["@door"];
    while (chain[0] !== ex.node) chain.unshift(prev[chain[0]]);
    var pts = [ex.at.slice()];
    chain.forEach(function (id) {
      var q = pos(id), last = pts[pts.length - 1];
      if (dist(q, last) > 0.5) pts.push(q.slice());
    });
    var length = 0;
    for (var i = 1; i < pts.length; i++) length += dist(pts[i - 1], pts[i]);
    return { exit: ex, points: pts, door: d.point, target: point.slice(), length: length + dist(d.point, point) };
  }

  var STARTABLE = { stairs: 1, lift: 1, entrance: 1 };

  function startChoices(map) {
    var order = { lift: 0, stairs: 1, entrance: 2, door: 3, sign: 4 };
    return map.exits.slice().sort(function (a, b) { return (order[a.kind] - order[b.kind]) || 0; });
  }

  function bestStart(map, point, opts) {
    var avoid = !!(opts && opts.avoidSteps);
    var hasLift = map.exits.some(function (e) { return e.kind === "lift"; });
    var pool = map.exits.filter(function (e) {
      if (avoid && hasLift) return e.kind === "lift";
      return STARTABLE[e.kind];
    });
    var best = null;
    pool.forEach(function (e) {
      var r = route(map, e.id, point);
      if (r && (!best || r.length < best.route.length)) best = { exit: e, route: r };
    });
    if (best) best.liftMissing = avoid && !hasLift;
    return best;
  }

  function metres(map, px) { return px * (map.mpp || 0.1); }

  function roundM(m) {
    if (m < 3) return "a few steps";
    return "about " + Math.max(5, Math.round(m / 5) * 5) + " m";
  }

  function cross(d1, d2) { return d1[0] * d2[1] - d1[1] * d2[0]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function angle(d1, d2) {
    var dot = d1[0] * d2[0] + d1[1] * d2[1];
    var l = Math.sqrt((d1[0] * d1[0] + d1[1] * d1[1]) * (d2[0] * d2[0] + d2[1] * d2[1])) || 1;
    var a = Math.acos(Math.max(-1, Math.min(1, dot / l))) * 180 / Math.PI;
    return cross(d1, d2) >= 0 ? a : -a;  // + = right, - = left
  }

  function turnWord(a) {
    var s = a > 0 ? "right" : "left", m = Math.abs(a);
    if (m < 30) return null;
    if (m < 60) return "Bear " + s;
    if (m < 150) return "Turn " + s;
    return "Turn around";
  }

  function ordinal(n) {
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // Merge tiny jogs and nearly straight bends so the spoken steps stay short.
  function legs(map, pts) {
    var minPx = 2.5 / (map.mpp || 0.1);
    var p = [pts[0]];
    for (var i = 1; i < pts.length; i++) {
      var last = p[p.length - 1];
      if (dist(last, pts[i]) < minPx && i < pts.length - 1) continue;
      p.push(pts[i]);
    }
    for (var j = p.length - 2; j >= 1; j--) {
      if (Math.abs(angle(sub(p[j], p[j - 1]), sub(p[j + 1], p[j]))) < 30) p.splice(j, 1);
    }
    return p;
  }

  function startText(ex, floor) {
    var f = floor ? "the " + ordinal(floor) + " floor" : "this floor";
    if (floor === 1 && (ex.kind === "lift" || ex.kind === "stairs")) return "Start at the " + lower(ex.label) + " on the 1st floor.";
    if (ex.kind === "lift") return "Take the lift to " + f + ".";
    if (ex.kind === "stairs") return "Go up to " + f + " by the " + lower(ex.label) + ".";
    if (ex.kind === "sign") return "Start at the escape-plan sign on " + f + " (the one marked 현위치).";
    return "Come in through the " + lower(ex.label) + ".";
  }
  function lower(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  // ctx: { floor, room ("326"), label ("Room 326") }
  function steps(map, r, ctx) {
    ctx = ctx || {};
    var out = [startText(r.exit, ctx.floor)];
    var p = legs(map, r.points);
    var what = ctx.label || ("Room " + (ctx.room || ""));
    var leaving = r.exit.kind === "stairs" ? "Leave the stairs" : r.exit.kind === "lift" ? "Leave the lift" : "Go in";
    for (var i = 1; i < p.length; i++) {
      var m = roundM(metres(map, dist(p[i - 1], p[i])));
      if (i === 1) {
        out.push(leaving + " and walk " + m + (p.length > 2 ? " to the corridor." : "."));
      } else {
        var t = turnWord(angle(sub(p[i - 1], p[i - 2]), sub(p[i], p[i - 1])));
        out.push((t || "Keep going") + " and walk " + m + ".");
      }
    }
    var side = "";
    var toRoom = sub(r.target, r.door);
    if (p.length >= 2 && Math.sqrt(toRoom[0] * toRoom[0] + toRoom[1] * toRoom[1]) > 1) {
      var a = angle(sub(p[p.length - 1], p[p.length - 2]), toRoom);
      side = Math.abs(a) < 35 ? "straight ahead" : Math.abs(a) > 145 ? "behind you" : (a > 0 ? "on your right" : "on your left");
    }
    if (p.length < 2) out.push(what + " is right next to where you start.");
    else out.push(what + (side ? " is " + side + "." : " is here."));
    return out;
  }

  var api = {
    floorsOf: floorsOf, cleanRoom: cleanRoom, locate: locate, door: door, route: route,
    startChoices: startChoices, bestStart: bestStart, steps: steps, metres: metres, angle: angle, legs: legs, ordinal: ordinal
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.INDOOR_NAV = api;
})(this);
