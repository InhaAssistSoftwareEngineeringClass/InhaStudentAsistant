// Voice search: what speech recognition hears -> a search the app understands.
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../src/voice.js");
const S = require("../src/search.js");
const B = require("../data/buildings.js");

const room = (q) => { const l = S.parseScheduleLine(q, B); return l && l.building.id + " " + l.room; };

test("Spoken room numbers become room codes, however they are said", () => {
  const cases = {
    "Where is 6-326?": "6-326",
    "where is six three two six": "6-326",
    "Where is 6326": "6-326",
    "six dash three twenty six": "6-326",
    "building six room three twenty six": "6-326",
    "room three hundred twenty six in building six": "6-326",
    "where is nine two oh three": "9-203",
    "em two two four": "M-224",
    "M 224": "M-224",
  };
  for (const [said, q] of Object.entries(cases)) assert.equal(V.voiceQuery(said), q, said);
  assert.equal(room(V.voiceQuery("where is six three two six")), "B6 326");
  assert.equal(room(V.voiceQuery("em two two four")), "CCE 224");
  assert.equal(room(V.voiceQuery("60th anniversary hall three oh two")), "B60 302");
  assert.equal(room(V.voiceQuery("where is 7호관 432a")), "B7 432A");
});

test("Question words and filler are dropped so building names are found", () => {
  assert.equal(V.voiceQuery("Take me to the library please"), "library");
  assert.equal(V.voiceQuery("where is the student center?"), "student center");
  assert.equal(V.voiceQuery("How do I get to dorm one"), "dorm 1");
  assert.equal(V.voiceQuery("Show me the gym"), "gym");
  assert.equal(S.searchBuildings(V.voiceQuery("Take me to the library please"), B).matches[0].id, "LIB");
  assert.equal(S.searchBuildings(V.voiceQuery("how do I get to dorm one"), B).matches[0].id, "DORM1");
});

test("'room 326' on its own is a room in the building that is open", () => {
  assert.equal(V.roomOnly(V.voiceQuery("where is room 326")), "326");
  assert.equal(V.roomOnly(V.voiceQuery("room four thirty two a")), "432A");
  assert.equal(V.roomOnly("library"), null);
  assert.equal(V.roomOnly("6-326"), null);
});
