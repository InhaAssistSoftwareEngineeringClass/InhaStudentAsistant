/*
 * InhaAssist student board connection.
 *
 * Paste the web app URL from the Apps Script deployment here (docs/BOARD_SETUP.md), e.g.
 *   url: "https://script.google.com/macros/s/AKfy.../exec"
 * Leave it empty to run the board in demo mode (sample posts; new posts stay on this phone).
 */
(function (root) {
  var BOARD = {
    url: "https://script.google.com/macros/s/AKfycbzJK5bguUJ_gOgNHXfo4USD_jwkrJ6-3LfamD7Bd6pwTv1D6-i91oh2ngxIkGrwoSXgdA/exec",

    // Shown only in demo mode, clearly marked as samples.
    samples: [
      { id: "demo1", time: "2026-12-05T09:12:00+09:00", category: "housing", name: "Aziz (demo)",
        title: "Looking for a roommate near the back gate (후문)",
        body: "Two-room flat, 5 min walk to campus. Rent split in two, available from January. Message me if you are interested.",
        contact: "https://open.kakao.com/o/example" },
      { id: "demo2", time: "2026-12-05T18:40:00+09:00", category: "question", name: "Lin (demo)",
        title: "Where do I extend my ARC (residence card)?",
        body: "My visa ends in February. Does the International Center help with the documents, or do I go to the immigration office myself?",
        contact: "" },
      { id: "demo3", time: "2026-12-06T08:05:00+09:00", category: "lost", name: "Sardor (demo)",
        title: "Found: black umbrella in the 60th Anniversary Hall, room 302",
        body: "Left after the Tuesday morning class. I gave it to the office on the 1st floor.",
        contact: "" }
    ]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BOARD;
  else root.INHA_BOARD = BOARD;
})(this);
