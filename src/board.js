/*
 * InhaAssist student board (no DOM): announcements students post for each other,
 * such as sharing a flat, questions, lost & found and events.
 *
 * Posts are stored in a Google Sheet that the team owns, through a small Google Apps
 * Script web app (tools/board-apps-script.gs, setup in docs/BOARD_SETUP.md). Until the
 * team sets it up, the app runs in demo mode with sample posts.
 *
 *   CATEGORIES                     -> [{ id, label }]
 *   cleanPost(input)               -> { post, errors: [] }  trims and checks a new post
 *   filterPosts(posts, opts)       -> posts of one category and/or matching words, newest first
 *   timeAgo(iso, now)              -> "just now", "5 min ago", "3 h ago", "2 days ago", "Nov 30"
 *   contactLink(text)              -> safe https link for a contact, or null (plain text then)
 *   looksPrivate(text)             -> true if the text seems to contain a phone number or student ID
 */
(function (root) {
  var CATEGORIES = [
    { id: "housing", label: "Housing" },
    { id: "question", label: "Questions" },
    { id: "lost", label: "Lost & found" },
    { id: "event", label: "Events" },
    { id: "other", label: "Other" }
  ];
  var LIMITS = { title: 80, body: 1000, contact: 100, name: 30 };
  var CAT_IDS = CATEGORIES.map(function (c) { return c.id; });

  function clean(s, max) {
    return String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  }

  // Phone numbers (010-1234-5678, +82 10 1234 5678) and 8-digit Inha student IDs (12245034).
  function looksPrivate(text) {
    var t = String(text || "");
    return /(\+?82[\s-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/.test(t) || /\b1\d{7}\b/.test(t);
  }

  function cleanPost(input) {
    input = input || {};
    var post = {
      category: CAT_IDS.indexOf(input.category) >= 0 ? input.category : "other",
      title: clean(input.title, LIMITS.title),
      body: clean(input.body, LIMITS.body),
      contact: clean(input.contact, LIMITS.contact).replace(/\n/g, " "),
      name: clean(input.name, LIMITS.name).replace(/\n/g, " ")
    };
    var errors = [];
    if (post.title.length < 4) errors.push("Write a title of at least 4 characters.");
    if (post.body.length < 10) errors.push("Write at least a short sentence (10 characters) in the text.");
    if (looksPrivate(post.title + " " + post.body + " " + post.contact)) {
      errors.push("Remove phone numbers and student IDs: the board is public. Use a KakaoTalk open chat link or an email instead.");
    }
    return { post: post, errors: errors };
  }

  function norm(s) { return String(s || "").toLowerCase(); }

  function filterPosts(posts, opts) {
    opts = opts || {};
    var words = norm(opts.q).split(/\s+/).filter(Boolean);
    return (posts || []).filter(function (p) {
      if (opts.category && p.category !== opts.category) return false;
      if (!words.length) return true;
      var hay = norm(p.title + " " + p.body + " " + p.name);
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) { return (new Date(b.time) - new Date(a.time)) || 0; });
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function timeAgo(iso, now) {
    var t = new Date(iso), n = now || new Date();
    if (isNaN(t)) return "";
    var s = (n - t) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 7 * 86400) { var d = Math.floor(s / 86400); return d + (d === 1 ? " day ago" : " days ago"); }
    return MONTHS[t.getMonth()] + " " + t.getDate();
  }

  // Only plain https links become clickable (KakaoTalk open chat, forms, etc.); anything
  // else, such as an email address or a KakaoTalk ID, is shown as text.
  function contactLink(text) {
    var m = String(text || "").trim().match(/^https:\/\/[^\s<>"']+$/i);
    return m ? m[0] : null;
  }

  var api = { CATEGORIES: CATEGORIES, LIMITS: LIMITS, cleanPost: cleanPost, filterPosts: filterPosts,
              timeAgo: timeAgo, contactLink: contactLink, looksPrivate: looksPrivate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaBoard = api;
})(this);
