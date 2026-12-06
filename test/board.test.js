// Unit tests for the student board: client logic (src/board.js) and the Google Apps Script
// back end (tools/board-apps-script.gs), run against a small fake Google Sheet. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const B = require("../src/board.js");

test("A good post passes; text is trimmed and the category checked", () => {
  const r = B.cleanPost({ category: "housing", title: "  Room near back gate ", body: "Two rooms, 5 min walk.\n\n\n\nFrom January.", contact: " https://open.kakao.com/o/abc ", name: " Aziz " });
  assert.deepEqual(r.errors, []);
  assert.equal(r.post.title, "Room near back gate");
  assert.equal(r.post.body, "Two rooms, 5 min walk.\n\nFrom January.");
  assert.equal(r.post.name, "Aziz");
  assert.equal(B.cleanPost({ category: "hack", title: "Hello there", body: "Some longer text" }).post.category, "other");
});

test("Too short, or with a phone number or student ID: refused with a reason", () => {
  assert.equal(B.cleanPost({ title: "Hi", body: "short" }).errors.length, 2);
  assert.match(B.cleanPost({ title: "Room for rent", body: "Call me 010-1234-5678 please" }).errors[0], /phone numbers/);
  assert.match(B.cleanPost({ title: "Lost card", body: "My ID is 12245034, found?" }).errors[0], /student IDs/);
  assert.equal(B.looksPrivate("Room 302, 5 min walk, 400,000 won"), false, "ordinary numbers are fine");
});

test("Filter by category and words, newest first", () => {
  const posts = [
    { id: 1, time: "2026-12-01T10:00:00Z", category: "housing", title: "Flat near gate", body: "two rooms", name: "" },
    { id: 2, time: "2026-12-03T10:00:00Z", category: "question", title: "ARC visa", body: "where to go", name: "" },
    { id: 3, time: "2026-12-02T10:00:00Z", category: "housing", title: "Roommate wanted", body: "near gate", name: "" }
  ];
  assert.deepEqual(B.filterPosts(posts, {}).map((p) => p.id), [2, 3, 1]);
  assert.deepEqual(B.filterPosts(posts, { category: "housing" }).map((p) => p.id), [3, 1]);
  assert.deepEqual(B.filterPosts(posts, { q: "GATE near" }).map((p) => p.id), [3, 1]);
  const mixed = [{ id: "kst", time: "2026-12-06T08:05:00+09:00" }, { id: "utc", time: "2026-12-06T00:10:00Z" }];
  assert.deepEqual(B.filterPosts(mixed, {}).map((p) => p.id), ["utc", "kst"], "time zones compared as times");
});

test("Time ago and safe contact links", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  assert.equal(B.timeAgo("2026-12-06T11:59:30Z", now), "just now");
  assert.equal(B.timeAgo("2026-12-06T11:15:00Z", now), "45 min ago");
  assert.equal(B.timeAgo("2026-12-05T12:00:00Z", now), "1 day ago");
  assert.equal(B.timeAgo("2026-11-20T12:00:00Z", now), "Nov 20");
  assert.equal(B.contactLink("https://open.kakao.com/o/abc"), "https://open.kakao.com/o/abc");
  assert.equal(B.contactLink("javascript:alert(1)"), null);
  assert.equal(B.contactLink("me@inha.edu"), null);
});

// ---------- Apps Script back end with a fake sheet ----------
function loadScript() {
  const rows = [];
  const sheet = {
    appendRow: (r) => rows.push(r.slice()),
    setFrozenRows: () => {},
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: (row, col) => ({ setValue: (v) => { rows[row - 1][col - 1] = v; } })
  };
  let created = false;
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => (created ? sheet : null), insertSheet: () => { created = true; return sheet; } }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
    Utilities: { getUuid: (() => { let n = 0; return () => "id" + (++n) + "-xxxx-xxxx"; })() },
    Date, JSON, String, Number, Math
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + "/../tools/board-apps-script.gs", "utf8"), ctx);
  const post = (data) => ctx.doPost({ postData: { contents: JSON.stringify(data) } });
  return { ctx, rows, post, list: () => ctx.doGet({ parameter: { action: "list" } }) };
}

test("Apps Script: create a post, list it; formulas are stored as text", () => {
  const s = loadScript();
  const r = s.post({ action: "create", category: "event", title: "=HYPERLINK(\"x\")", body: "Movie night on Friday at 7" });
  assert.equal(r.ok, true);
  assert.equal(s.rows[0][0], "id", "header row");
  assert.equal(s.rows[1][3], "'=HYPERLINK(\"x\")", "stored with a leading apostrophe");
  const l = s.list();
  assert.equal(l.posts.length, 1);
  assert.equal(l.posts[0].category, "event");
});

test("Apps Script: refuses private info, short posts and bots; 3 reports hide a post", () => {
  const s = loadScript();
  assert.equal(s.post({ action: "create", title: "Room", body: "call 010 1234 5678 now" }).ok, false);
  assert.equal(s.post({ action: "create", title: "Hi", body: "x" }).ok, false);
  s.post({ action: "create", title: "Bot post", body: "buy cheap things here", website: "spam.example" });
  assert.equal(s.list().posts.length, 0, "honeypot post not stored");
  const id = s.post({ action: "create", title: "Lost umbrella", body: "Black umbrella in 60th Hall" }).post.id;
  s.post({ action: "report", id }); s.post({ action: "report", id });
  assert.equal(s.list().posts.length, 1, "2 reports: still shown");
  assert.equal(s.post({ action: "report", id }).hidden, true);
  assert.equal(s.list().posts.length, 0, "3 reports: hidden");
});

test("Apps Script: the team can hide a post in the sheet, and old posts drop off", () => {
  const s = loadScript();
  s.post({ action: "create", title: "Event one", body: "Board game evening" });
  s.post({ action: "create", title: "Event two", body: "Football on Saturday" });
  s.rows[1][8] = "TRUE";                                  // hidden by the team
  s.rows[2][1] = new Date(Date.now() - 61 * 86400000);    // 61 days old
  assert.equal(s.list().posts.length, 0);
});
