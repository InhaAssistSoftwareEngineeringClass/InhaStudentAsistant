// Unit tests for class reminders (src/reminders.js). Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../src/reminders.js");

// Monday 16 Nov 2026
const mon = (h, m) => new Date(2026, 10, 16, h, m, 0);
const classes = [
  { id: 1, name: "ISE3137 Operating System", day: 3, start: "13:30", end: "15:00", place: "6-326" }, // Wed
  { id: 2, name: "ISE4133 Software Engineering", day: 1, start: "09:00", end: "12:00", place: "M-224" }, // Mon
  { id: 3, name: "Data Structure", day: 1, start: "15:00", end: "18:00", place: "60주년-808" } // Mon
];

test("Reminder is due 20 minutes before the class, not earlier", () => {
  assert.deepEqual(M.dueReminders(classes, mon(8, 39), 20, {}), [], "21 min before: not yet");
  const due = M.dueReminders(classes, mon(8, 40), 20, {});
  assert.equal(due.length, 1);
  assert.equal(due[0].cls.id, 2);
  assert.equal(due[0].minutesLeft, 20);
  assert.equal(due[0].key, "2@2026-11-16");
});

test("Opening the app 5 minutes before class still reminds; after the start it does not", () => {
  assert.equal(M.dueReminders(classes, mon(8, 55), 20, {})[0].minutesLeft, 5);
  assert.deepEqual(M.dueReminders(classes, mon(9, 0), 20, {}), []);
});

test("Each meeting is reminded once", () => {
  const sent = { "2@2026-11-16": true };
  assert.deepEqual(M.dueReminders(classes, mon(8, 50), 20, sent), []);
});

test("Lead time can be changed (10 min)", () => {
  assert.deepEqual(M.dueReminders(classes, mon(14, 45), 10, {}), []);
  assert.equal(M.dueReminders(classes, mon(14, 50), 10, {})[0].cls.id, 3);
});

test("Next start rolls over to next week after the class has begun", () => {
  const n = M.nextStart(classes[1], mon(9, 30));
  assert.equal(M.dateKey(n), "2026-11-23");
  assert.equal(M.dateKey(M.nextStart(classes[0], mon(9, 30))), "2026-11-18", "Wednesday this week");
});

test("Old 'already reminded' keys are cleaned up", () => {
  const kept = M.pruneSent({ "2@2026-11-09": true, "1@2026-11-15": true, "2@2026-11-16": true }, mon(10, 0));
  assert.deepEqual(Object.keys(kept).sort(), ["1@2026-11-15", "2@2026-11-16"]);
});

test("Calendar file: weekly events in Korea time with an alarm before each class", () => {
  const ics = M.toICS(classes, { leadMin: 20, now: mon(10, 0), until: new Date(2026, 11, 31, 23, 59), where: (c) => "Room " + c.place });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.match(ics, /DTSTART;TZID=Asia\/Seoul:20261118T133000/, "Operating System on Wed 18 Nov");
  assert.match(ics, /DTSTART;TZID=Asia\/Seoul:20261116T090000/, "today's class counts from today");
  assert.match(ics, /DTEND;TZID=Asia\/Seoul:20261116T120000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;UNTIL=20261231T/);
  assert.equal((ics.match(/TRIGGER:-PT20M/g) || []).length, 3);
  assert.match(ics, /LOCATION:Room 6-326/);
  assert.ok(ics.split("\r\n").every((l) => l.length <= 75), "lines folded");
});
