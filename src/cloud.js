/*
 * InhaAssist accounts (no DOM): the rules behind signing in with an Inha Google account,
 * profiles, replies, photos on posts and keeping your data the same on every device.
 *
 *   isInhaEmail(email, domains)     -> true for name@inha.edu / name@inha.ac.kr
 *   cleanProfile(input)             -> { profile, errors }  name, major, country, languages
 *   authorLine(profile)             -> "Tuymurod · ISE · Uzbekistan"
 *   cleanReply(text)                -> { body, errors }
 *   photoSize(w, h, max)            -> { w, h } shrunk to fit max px on the long side
 *   checkPhotos(files)              -> errors for too many, not images or too big
 *   canEdit(post, user)             -> true when the post is the user's own
 *   dailyLimit(kind, times, now)    -> "" or "Daily limit: up to 10 posts a day…" (posts, replies, photos)
 *   mergeSync(local, remote, now)   -> { data, at, push, changed }  one record per device
 *
 * The same rules are enforced again in the database (tools/supabase-schema.sql).
 */
(function (root) {
  var B = typeof module !== "undefined" && module.exports ? require("./board.js") : root.InhaBoard;

  var DOMAINS = ["inha.edu", "inha.ac.kr"];
  var MAX_PHOTOS = 3, MAX_PHOTO_BYTES = 20 * 1024 * 1024, PHOTO_PX = 1280;
  var LIMITS = { name: 30, major: 40, country: 40, languages: 60, reply: 500 };
  // Per account in 24 hours, against spam (the database enforces the same numbers).
  var DAILY = { posts: 10, replies: 50, photos: 30 };
  // What follows you from phone to laptop when you sign in (localStorage keys without the prefix).
  // Grades (the GPA calculator) are left out on purpose: they stay only on the phone.
  var SYNC_KEYS = ["classes", "deadlines", "absences", "semWeeks", "saved", "friends"];

  function isInhaEmail(email, domains) {
    var m = String(email || "").trim().toLowerCase().match(/^[^@\s]+@([^@\s]+)$/);
    return !!m && (domains || DOMAINS).indexOf(m[1]) >= 0;
  }

  function one(s, max) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max); }

  function cleanProfile(input) {
    input = input || {};
    var p = { name: one(input.name, LIMITS.name), major: one(input.major, LIMITS.major),
              country: one(input.country, LIMITS.country), languages: one(input.languages, LIMITS.languages) };
    var errors = [];
    if (p.name.length < 2) errors.push("Write your name (at least 2 letters).");
    if (B.looksPrivate(p.name + " " + p.major + " " + p.country + " " + p.languages)) errors.push("Leave out phone numbers and student IDs.");
    return { profile: p, errors: errors };
  }

  function authorLine(profile) {
    if (!profile) return "";
    return [profile.name, profile.major, profile.country].filter(function (x) { return x; }).join(" · ");
  }

  function cleanReply(text) {
    var body = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n").trim().slice(0, LIMITS.reply);
    var errors = [];
    if (body.length < 2) errors.push("Write a reply first.");
    if (B.looksPrivate(body)) errors.push("Remove phone numbers and student IDs: replies are public.");
    return { body: body, errors: errors };
  }

  function photoSize(w, h, max) {
    max = max || PHOTO_PX;
    if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
    var s = Math.min(1, max / Math.max(w, h));
    return { w: Math.round(w * s), h: Math.round(h * s) };
  }

  function checkPhotos(files, already) {
    var list = Array.prototype.slice.call(files || []), errors = [];
    if (list.length + (already || 0) > MAX_PHOTOS) errors.push("Up to " + MAX_PHOTOS + " photos per post.");
    if (list.some(function (f) { return !/^image\//.test(f.type || ""); })) errors.push("Only photos (JPEG, PNG, HEIC) can be added.");
    if (list.some(function (f) { return f.size > MAX_PHOTO_BYTES; })) errors.push("A photo is larger than 20 MB.");
    return errors;
  }

  // times: ISO strings or ms of the account's earlier posts/replies/photos. Returns an error
  // message when one more would go over the daily limit, otherwise "".
  function dailyLimit(kind, times, now) {
    now = now || Date.now();
    var n = (times || []).filter(function (t) { return now - new Date(t).getTime() < 86400e3; }).length;
    if (n < DAILY[kind]) return "";
    return "Daily limit: up to " + DAILY[kind] + " " + kind + " a day. Try again tomorrow.";
  }

  function canEdit(post, user) { return !!(post && user && post.userId && post.userId === user.id); }

  // ---------- Sync: newest change wins per kind of data ----------
  function isObj(v) { return v && typeof v === "object" && !Array.isArray(v); }
  function keyOf(x) { return isObj(x) && x.id != null ? "id:" + x.id : "json:" + JSON.stringify(x); }
  function union(a, b) {
    var seen = {}, out = [];
    a.concat(b).forEach(function (x) { var k = keyOf(x); if (!seen[k]) { seen[k] = 1; out.push(x); } });
    return out;
  }
  // First sign-in on a device that already has data: keep both sides instead of dropping one.
  function combine(lv, rv) {
    if (Array.isArray(lv) && Array.isArray(rv)) return union(rv, lv);
    if (isObj(lv) && isObj(rv)) {
      if (Array.isArray(lv.rows) || Array.isArray(rv.rows)) return (rv.rows || []).length ? rv : lv; // GPA table
      var out = {};
      Object.keys(lv).concat(Object.keys(rv)).forEach(function (k) {
        var a = lv[k], b = rv[k];
        out[k] = typeof a === "number" && typeof b === "number" ? Math.max(a, b) : (b !== undefined ? b : a);
      });
      return out;
    }
    return rv;
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // local/remote: { data: { key: value }, at: { key: ms } }. A local `at` of 0 means
  // "never synced on this device".
  function mergeSync(local, remote, now) {
    local = local || {}; remote = remote || {};
    var ld = local.data || {}, la = local.at || {}, rd = remote.data || {}, ra = remote.at || {};
    var data = {}, at = {}, push = false, changed = [];
    now = now || Date.now();
    // Kinds of data that are no longer synced (such as grades) are removed from the account.
    if (Object.keys(rd).some(function (k) { return SYNC_KEYS.indexOf(k) < 0; })) push = true;
    SYNC_KEYS.forEach(function (k) {
      var lv = ld[k], rv = rd[k], lt = la[k] || 0, rt = ra[k] || 0;
      if (lv === undefined && rv === undefined) return;
      if (rv === undefined) { data[k] = lv; at[k] = lt || now; push = true; return; }
      if (lv === undefined) { data[k] = rv; at[k] = rt; changed.push(k); return; }
      if (!lt) {
        var v = combine(lv, rv);
        data[k] = v; at[k] = same(v, rv) ? rt : now;
        if (!same(v, lv)) changed.push(k);
        if (!same(v, rv)) push = true;
        return;
      }
      if (rt > lt) { data[k] = rv; at[k] = rt; if (!same(rv, lv)) changed.push(k); return; }
      data[k] = lv; at[k] = lt;
      if (lt > rt) push = true;
    });
    return { data: data, at: at, push: push, changed: changed };
  }

  var api = { DOMAINS: DOMAINS, MAX_PHOTOS: MAX_PHOTOS, PHOTO_PX: PHOTO_PX, LIMITS: LIMITS, SYNC_KEYS: SYNC_KEYS,
              isInhaEmail: isInhaEmail, cleanProfile: cleanProfile, authorLine: authorLine, cleanReply: cleanReply,
              photoSize: photoSize, checkPhotos: checkPhotos, canEdit: canEdit, mergeSync: mergeSync,
              DAILY: DAILY, dailyLimit: dailyLimit };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaCloud = api;
})(this);
