/*
 * InhaAssist live walking guidance (no DOM). Used while "Start walking" is on.
 *
 *   locate(route, pos, hint)  -> where the walker is on the route:
 *       { seg, point: [lat, lng], off (metres from the route), along (metres walked), total }
 *   guidance(route, pos, hint) -> what to show:
 *       { arrived, off, offRoute, along, remaining, seg, point,
 *         toTurn (metres to the next turn), turn ("left", "slight right", ...), onto (street name),
 *         dir (compass direction of the current leg), name (current street), last (true on the final leg) }
 *   turnName(fromDeg, toDeg) -> "straight" | "slight left" | "left" | "sharp left" | ... | "u-turn"
 *   speechFor(g, state, destName) -> the sentence to speak now, or null (voice guidance).
 *       state is kept by the caller between GPS fixes ({} at the start).
 *
 * route = { points: [[lat, lng], ...], names: [street name per segment] } from route.js.
 */
(function (root) {
  var R_EARTH = 6371000, RAD = Math.PI / 180;
  var OFF_ROUTE = 35;  // metres away from the line before we call it "off route"
  var ARRIVE = 20;     // metres from the destination that count as arrived

  function xy(p, o) { // local flat projection in metres around o
    return [(p[1] - o[1]) * RAD * R_EARTH * Math.cos(o[0] * RAD), (p[0] - o[0]) * RAD * R_EARTH];
  }
  function dist(a, b) { var v = xy(b, a); return Math.sqrt(v[0] * v[0] + v[1] * v[1]); }
  function bearing(a, b) { // degrees clockwise from north
    var v = xy(b, a);
    return (Math.atan2(v[0], v[1]) / RAD + 360) % 360;
  }

  // Closest point to p on segment a-b: { t (0..1), point, d (metres) }
  function project(p, a, b) {
    var B = xy(b, a), P = xy(p, a), L = B[0] * B[0] + B[1] * B[1];
    var t = L ? Math.max(0, Math.min(1, (P[0] * B[0] + P[1] * B[1]) / L)) : 0;
    var pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return { t: t, point: pt, d: dist(p, pt) };
  }

  function cumulative(points) {
    var c = [0];
    for (var i = 1; i < points.length; i++) c.push(c[i - 1] + dist(points[i - 1], points[i]));
    return c;
  }

  // hint: the segment the walker was on last time. Segments behind it count as a little
  // farther away, so a route that doubles back does not make the walker jump backwards.
  function locate(route, pos, hint) {
    var pts = route.points, cum = route.__cum || cumulative(pts);
    try { Object.defineProperty(route, "__cum", { value: cum, enumerable: false, configurable: true }); } catch (e) {}
    var best = null, h = hint || 0;
    for (var i = 0; i < pts.length - 1; i++) {
      var pr = project(pos, pts[i], pts[i + 1]);
      var score = pr.d + (i < h - 1 ? 15 : 0);
      if (!best || score < best.score) best = { seg: i, pr: pr, score: score };
    }
    if (!best) return { seg: 0, point: pts[0], off: dist(pos, pts[0]), along: 0, total: 0 };
    var along = cum[best.seg] + best.pr.t * (cum[best.seg + 1] - cum[best.seg]);
    return { seg: best.seg, point: best.pr.point, off: best.pr.d, along: along, total: cum[cum.length - 1] };
  }

  function turnName(from, to) {
    var d = ((to - from + 540) % 360) - 180; // -180..180, + = right
    var a = Math.abs(d);
    if (a < 25) return "straight";
    if (a > 160) return "u-turn";
    var side = d > 0 ? "right" : "left";
    if (a < 55) return "slight " + side;
    if (a < 120) return side;
    return "sharp " + side;
  }

  function compass(deg) {
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
  }

  function guidance(route, pos, hint) {
    var loc = locate(route, pos, hint), pts = route.points, names = route.names || [];
    var dest = pts[pts.length - 1];
    var remaining = Math.max(0, loc.total - loc.along);
    var toDest = dist(pos, dest);
    var g = {
      seg: loc.seg, point: loc.point, off: loc.off, along: loc.along, remaining: remaining,
      arrived: toDest <= ARRIVE || (remaining <= ARRIVE && loc.off <= OFF_ROUTE),
      offRoute: loc.off > OFF_ROUTE && toDest > ARRIVE
    };
    // Current leg: from the walker's point along segment seg; it continues while the
    // direction stays within 25° (and the street name stays the same).
    var i = loc.seg, legStart = loc.point;
    var dir = bearing(pts[i], pts[i + 1] || pts[i]), name = names[i] || "";
    var toTurn = dist(legStart, pts[i + 1] || legStart);
    var j = i + 1;
    while (j < pts.length - 1) {
      var nb = bearing(pts[j], pts[j + 1]), nn = names[j] || "";
      var t = turnName(bearing(pts[j - 1], pts[j]), nb);
      var sameStreet = name && nn === name;
      if (t !== "straight" && !(sameStreet && t.indexOf("slight") === 0)) break;
      if (!sameStreet && nn && name && nn !== name) break;
      toTurn += dist(pts[j], pts[j + 1]);
      j++;
    }
    g.dir = compass(dir);
    g.name = name;
    g.toTurn = toTurn;
    g.last = j >= pts.length - 1;
    g.turnAt = j; // index of the point where the next turn (or the destination) is
    if (!g.last) {
      g.turn = turnName(bearing(pts[j - 1], pts[j]), bearing(pts[j], pts[j + 1]));
      g.onto = names[j] || "";
    }
    return g;
  }

  // Simple sentence for the guidance panel.
  function sentence(g, destName) {
    if (g.arrived) return "You have arrived at " + destName;
    if (g.last) return "Continue to " + destName;
    var t = g.turn === "straight" ? "continue straight" : g.turn === "u-turn" ? "turn around" : "turn " + g.turn;
    return "Then " + t + (g.onto ? " onto " + g.onto : "");
  }

  // Spoken distances: "30 meters", "150 meters", "1.2 kilometers"
  function spokenDistance(m) {
    if (m >= 1000) return (Math.round(m / 100) / 10) + " kilometers";
    var r = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50;
    return r + " meters";
  }
  function turnPhrase(g) {
    if (g.turn === "straight") return "continue straight" + (g.onto ? " onto " + g.onto : "");
    if (g.turn === "u-turn") return "turn around";
    return "turn " + g.turn + (g.onto ? " onto " + g.onto : "");
  }
  var NEAR = 35; // metres before a turn for the "In 30 meters, turn left" call

  // Voice guidance, like a maps app:
  //  - at the start of each leg: "Head east on Inha-ro for 200 meters, then turn left."
  //  - about 30 m before a turn: "In 30 meters, turn left onto Campus Walk."
  //  - near the end: "Your destination is ahead." and on arrival "You have arrived at …"
  function speechFor(g, state, destName) {
    if (g.arrived) {
      if (state.arrived) return null;
      state.arrived = true;
      return "You have arrived at " + destName + ".";
    }
    if (g.offRoute) return null; // the app says "Rerouting" itself
    var text = null;
    if (state.leg !== g.turnAt) {
      state.leg = g.turnAt; state.near = false;
      var head = (state.started ? "Continue " : "Head ") + g.dir + (g.name ? " on " + g.name : "");
      state.started = true;
      if (g.last) {
        text = g.toTurn <= NAV_NEAR_END ? "Your destination is ahead." : head + ". Your destination is in " + spokenDistance(g.toTurn) + ".";
        state.near = g.toTurn <= NAV_NEAR_END;
      } else if (g.toTurn <= NEAR) {
        text = "In " + spokenDistance(g.toTurn) + ", " + turnPhrase(g) + ".";
        state.near = true;
      } else {
        text = head + " for " + spokenDistance(g.toTurn) + ", then " + turnPhrase(g) + ".";
      }
      return text;
    }
    if (!state.near) {
      if (g.last && g.toTurn <= NAV_NEAR_END) { state.near = true; return "Your destination is ahead."; }
      if (!g.last && g.toTurn <= NEAR) { state.near = true; return "In " + spokenDistance(g.toTurn) + ", " + turnPhrase(g) + "."; }
    }
    return null;
  }
  var NAV_NEAR_END = 40;

  var api = { locate: locate, guidance: guidance, turnName: turnName, bearing: bearing, sentence: sentence, dist: dist,
              speechFor: speechFor, spokenDistance: spokenDistance,
              OFF_ROUTE: OFF_ROUTE, ARRIVE: ARRIVE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaNav = api;
})(this);
