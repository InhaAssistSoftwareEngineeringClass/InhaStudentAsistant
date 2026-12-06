/**
 * InhaAssist student board: Google Apps Script web app.
 *
 * Paste this whole file into Extensions → Apps Script of a Google Sheet the team owns,
 * then deploy it as a web app (steps: docs/BOARD_SETUP.md). The app reads and writes
 * posts through it. Nothing else is needed: no server, no API key.
 * It can also run as a separate Apps Script project: then put the sheet's ID (the long
 * part of its address, docs.google.com/spreadsheets/d/<ID>/edit) in SHEET_ID.
 *
 * Sheet "Posts" (created automatically), one row per post:
 *   id | time | category | title | body | contact | name | reports | hidden
 *
 * Moderation by the team, directly in the sheet:
 *   - delete a row, or type TRUE in "hidden", to take a post down;
 *   - a post reported by 3 people is hidden automatically until the team looks at it
 *     (set "reports" back to 0 to show it again).
 * Posts older than 60 days are no longer shown (they stay in the sheet).
 */

var SHEET_ID = "";        // empty = the sheet this script is attached to
var SHEET_NAME = "Posts";
var HEADER = ["id", "time", "category", "title", "body", "contact", "name", "reports", "hidden"];
var CATEGORIES = ["housing", "question", "lost", "event", "other"];
var LIMITS = { title: 80, body: 1000, contact: 100, name: 30 };
var MAX_AGE_DAYS = 60;
var HIDE_AT_REPORTS = 3;
var MAX_POSTS_PER_HOUR = 30; // for the whole board: slows down spam

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "list";
  if (action === "list") return json_({ ok: true, posts: listPosts_() });
  return json_({ ok: false, error: "Unknown action." });
}

function doPost(e) {
  var data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "Bad request." }); }
  if (data.website) return json_({ ok: true }); // hidden field that only bots fill in
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (data.action === "create") return json_(createPost_(data));
    if (data.action === "report") return json_(reportPost_(String(data.id || "")));
    return json_({ ok: false, error: "Unknown action." });
  } finally {
    lock.releaseLock();
  }
}

function sheet_() {
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADER);
    sh.setFrozenRows(1);
  }
  return sh;
}

function rows_() {
  var values = sheet_().getDataRange().getValues();
  return values.slice(1).map(function (r, i) {
    var o = { row: i + 2 };
    HEADER.forEach(function (h, k) { o[h] = r[k]; });
    return o;
  });
}

function listPosts_() {
  var cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
  return rows_().filter(function (p) {
    var t = new Date(p.time).getTime();
    return p.id && !(p.hidden === true || String(p.hidden).toUpperCase() === "TRUE") &&
      Number(p.reports || 0) < HIDE_AT_REPORTS && t >= cutoff;
  }).map(function (p) {
    return { id: String(p.id), time: new Date(p.time).toISOString(), category: String(p.category),
             title: String(p.title), body: String(p.body), contact: String(p.contact), name: String(p.name) };
  }).reverse();
}

// Text a sheet could read as a formula (=, +, -, @) gets a leading apostrophe.
function safeCell_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

function clean_(s, max) {
  return String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

function looksPrivate_(t) {
  return /(\+?82[\s-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/.test(t) || /\b1\d{7}\b/.test(t);
}

function createPost_(d) {
  var post = {
    category: CATEGORIES.indexOf(d.category) >= 0 ? d.category : "other",
    title: clean_(d.title, LIMITS.title),
    body: clean_(d.body, LIMITS.body),
    contact: clean_(d.contact, LIMITS.contact).replace(/\n/g, " "),
    name: clean_(d.name, LIMITS.name).replace(/\n/g, " ")
  };
  if (post.title.length < 4 || post.body.length < 10) return { ok: false, error: "Title or text is too short." };
  if (looksPrivate_(post.title + " " + post.body + " " + post.contact)) {
    return { ok: false, error: "Remove phone numbers and student IDs: the board is public." };
  }
  var hourAgo = Date.now() - 3600000;
  var recent = rows_().filter(function (p) { return new Date(p.time).getTime() >= hourAgo; }).length;
  if (recent >= MAX_POSTS_PER_HOUR) return { ok: false, error: "The board is busy. Try again in a few minutes." };

  var id = Utilities.getUuid().slice(0, 8);
  var time = new Date();
  sheet_().appendRow([id, time, post.category, safeCell_(post.title), safeCell_(post.body),
                      safeCell_(post.contact), safeCell_(post.name), 0, false]);
  return { ok: true, post: { id: id, time: time.toISOString(), category: post.category, title: post.title,
                             body: post.body, contact: post.contact, name: post.name } };
}

function reportPost_(id) {
  var p = rows_().filter(function (r) { return String(r.id) === id; })[0];
  if (!p) return { ok: false, error: "Post not found." };
  var col = HEADER.indexOf("reports") + 1;
  var n = Number(p.reports || 0) + 1;
  sheet_().getRange(p.row, col).setValue(n);
  return { ok: true, reports: n, hidden: n >= HIDE_AT_REPORTS };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
