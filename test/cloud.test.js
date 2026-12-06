const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../src/cloud.js");

test("only Inha Google accounts can post", () => {
  assert.equal(C.isInhaEmail("tuymurod@inha.edu"), true);
  assert.equal(C.isInhaEmail("  Prof.Kim@INHA.AC.KR "), true);
  assert.equal(C.isInhaEmail("someone@gmail.com"), false);
  assert.equal(C.isInhaEmail("x@inha.edu.fake.com"), false);
  assert.equal(C.isInhaEmail("x@sub.inha.edu"), false);
  assert.equal(C.isInhaEmail(""), false);
});

test("profile: name needed, no phone numbers, author line", () => {
  let r = C.cleanProfile({ name: "  Tuymurod  ", major: "ISE", country: "Uzbekistan", languages: "Uzbek, Russian, English" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.profile.name, "Tuymurod");
  assert.equal(C.authorLine(r.profile), "Tuymurod · ISE · Uzbekistan");
  assert.equal(C.authorLine({ name: "Mina" }), "Mina");
  r = C.cleanProfile({ name: "A" });
  assert.match(r.errors[0], /name/);
  r = C.cleanProfile({ name: "Call 010-1234-5678" });
  assert.match(r.errors.join(" "), /phone/);
  assert.equal(C.cleanProfile({ name: "x".repeat(50) }).profile.name.length, 30);
});

test("replies: trimmed, not empty, no private numbers", () => {
  assert.deepEqual(C.cleanReply("  It's in 5-203.  ").errors, []);
  assert.equal(C.cleanReply("  It's in 5-203.  ").body, "It's in 5-203.");
  assert.match(C.cleanReply(" ").errors[0], /Write a reply/);
  assert.match(C.cleanReply("my id is 12245034").errors[0], /student IDs/);
  assert.equal(C.cleanReply("a".repeat(900)).body.length, 500);
});

test("photos: shrunk to 1280 px on the long side, at most 3, images only", () => {
  assert.deepEqual(C.photoSize(4032, 3024), { w: 1280, h: 960 });
  assert.deepEqual(C.photoSize(3024, 4032), { w: 960, h: 1280 });
  assert.deepEqual(C.photoSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(C.photoSize(0, 0), { w: 0, h: 0 });
  const img = { type: "image/jpeg", size: 3e6 };
  assert.deepEqual(C.checkPhotos([img, img]), []);
  assert.match(C.checkPhotos([img, img, img, img])[0], /Up to 3/);
  assert.match(C.checkPhotos([img], 3)[0], /Up to 3/);
  assert.match(C.checkPhotos([{ type: "application/pdf", size: 10 }])[0], /Only photos/);
  assert.match(C.checkPhotos([{ type: "image/png", size: 25e6 }])[0], /20 MB/);
});

test("only the author can edit or delete a post", () => {
  assert.equal(C.canEdit({ userId: "u1" }, { id: "u1" }), true);
  assert.equal(C.canEdit({ userId: "u1" }, { id: "u2" }), false);
  assert.equal(C.canEdit({ userId: "u1" }, null), false);
  assert.equal(C.canEdit({}, { id: "u1" }), false);
});

test("sync: newest change wins; a new phone gets everything", () => {
  const cls = [{ id: 1, name: "Software Engineering" }];
  // New phone, nothing saved yet
  let m = C.mergeSync({ data: {}, at: {} }, { data: { classes: cls, saved: ["B6"] }, at: { classes: 100, saved: 90 } });
  assert.deepEqual(m.data.classes, cls);
  assert.deepEqual(m.changed.sort(), ["classes", "saved"]);
  assert.equal(m.push, false);
  // Edited on this phone after the last sync: local wins and is sent up
  m = C.mergeSync({ data: { classes: [] }, at: { classes: 200 } }, { data: { classes: cls }, at: { classes: 100 } });
  assert.deepEqual(m.data.classes, []);
  assert.equal(m.push, true);
  assert.deepEqual(m.changed, []);
  // Edited on the laptop later: remote wins (a deletion syncs too)
  m = C.mergeSync({ data: { deadlines: [{ id: 7 }] }, at: { deadlines: 100 } }, { data: { deadlines: [] }, at: { deadlines: 300 } });
  assert.deepEqual(m.data.deadlines, []);
  assert.deepEqual(m.changed, ["deadlines"]);
  // Only this phone has saved places: they are sent up
  m = C.mergeSync({ data: { saved: ["B6"] }, at: {} }, { data: {}, at: {} }, 500);
  assert.deepEqual(m.data.saved, ["B6"]);
  assert.equal(m.at.saved, 500);
  assert.equal(m.push, true);
  // Nothing changed anywhere
  m = C.mergeSync({ data: { semWeeks: 16 }, at: { semWeeks: 100 } }, { data: { semWeeks: 16 }, at: { semWeeks: 100 } });
  assert.equal(m.push, false);
  assert.deepEqual(m.changed, []);
});

test("sync: first sign-in on a phone that already has data keeps both sides", () => {
  const mine = [{ id: 1, name: "A" }, { id: 2, name: "B" }], theirs = [{ id: 2, name: "B" }, { id: 3, name: "C" }];
  const m = C.mergeSync({ data: { classes: mine, absences: { a: 2, b: 1 } }, at: {} },
    { data: { classes: theirs, absences: { a: 1, c: 4 } }, at: { classes: 100, absences: 100 } }, 999);
  assert.deepEqual(m.data.classes.map((c) => c.id), [2, 3, 1]);
  assert.deepEqual(m.data.absences, { a: 2, b: 1, c: 4 });
  assert.equal(m.push, true);
  assert.equal(m.at.classes, 999);
  assert.deepEqual(m.changed.sort(), ["absences", "classes"]);
});

test("sync: grades are never synced, and old copies are removed from the account", () => {
  assert.equal(C.SYNC_KEYS.indexOf("gpa"), -1);
  const gpa = { rows: [{ name: "Software Engineering", credits: 3, grade: "A+" }] };
  // On this phone: kept on the phone, not sent up
  let m = C.mergeSync({ data: { gpa: gpa, semWeeks: 16 }, at: { semWeeks: 5 } }, { data: { semWeeks: 16 }, at: { semWeeks: 5 } });
  assert.equal("gpa" in m.data, false);
  assert.equal(m.push, false);
  // A copy saved in the account by an older version: the next sync sends data without it
  m = C.mergeSync({ data: { semWeeks: 16 }, at: { semWeeks: 5 } }, { data: { semWeeks: 16, gpa: gpa }, at: { semWeeks: 5, gpa: 4 } });
  assert.equal(m.push, true);
  assert.equal("gpa" in m.data, false);
  assert.equal(m.changed.length, 0);
});

test("daily limits against spam: 10 posts, 50 replies, 30 photos in 24 hours", () => {
  const now = Date.parse("2026-12-07T12:00:00Z"), h = 3600e3;
  const recent = Array.from({ length: 9 }, (_, i) => now - i * h);
  assert.equal(C.dailyLimit("posts", recent, now), "");
  assert.match(C.dailyLimit("posts", recent.concat([now - 10 * h]), now), /up to 10 posts a day/);
  // older than a day: not counted
  assert.equal(C.dailyLimit("posts", recent.concat([now - 25 * h]), now), "");
  assert.equal(C.dailyLimit("replies", Array(49).fill(new Date(now).toISOString()), now), "");
  assert.match(C.dailyLimit("replies", Array(50).fill(now), now), /50 replies/);
  assert.match(C.dailyLimit("photos", Array(30).fill(now), now), /30 photos/);
});
