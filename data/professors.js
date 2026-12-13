/*
 * InhaAssist professor offices for the two English-taught majors (ISE and IBT).
 * Copied from the SGCS "Faculty Information > Professors" pages (sgcs.inha.ac.kr),
 * screenshots from the team, 2026-12-13. "office" is the page's "Laboratory" field,
 * written like a timetable room code: "6-708" = Building #6 room 708, "9-613" = Building #9,
 * "5S307" = Building #5 South wing (5남관) room 307, "60주년-1222" = 60th Anniversary Hall 1222.
 * An empty office means the page lists none. Phone numbers are the office lines on the page.
 * Names are written exactly as in data/courses.js, so each professor joins their courses.
 */
(function (root) {
  var PROFESSORS = {
    source: "SGCS Faculty Information pages (sgcs.inha.ac.kr), checked 2026-12-13",
    people: [
      // Integrated System Engineering
      { name: "MEHDI PIRAHANDEH", title: "Assistant Teaching Professor", major: "ISE", office: "6-708", tel: "032-860-9045", email: "mehdi@inha.ac.kr", lab: "Cloud of Things and AI (CoTAI)" },
      { name: "SERRAO PRUTHVI LOY ROZARIO", title: "Assistant Teaching Professor", major: "ISE", office: "6-708", tel: "032-860-9046", email: "serrao@inha.ac.kr", lab: "Automotive Structure & Sensor Lab" },
      { name: "KABIR HUMAYUN", title: "Assistant Teaching Professor", major: "ISE", office: "6-321B", tel: "032-860-9431", email: "humayun@inha.ac.kr", lab: "NextGen Robotics & Vision Lab" },
      { name: "Gyutae Kim", title: "Assistant Teaching Professor", major: "ISE", office: "", tel: "", email: "NeuroVolt@inha.ac.kr" },
      // International Business & Trade
      { name: "So Won Jeong", title: "Associate Professor", major: "IBT", office: "9-613", tel: "032-860-9180", email: "swjeong@inha.ac.kr" },
      { name: "Bona Kim", title: "Associate Professor", major: "IBT", office: "5S307", tel: "032-860-9144", email: "bona.kim@inha.ac.kr", lab: "HIVE Research Lab" },
      { name: "Hong Ji Mi", title: "Assistant Professor", major: "IBT", office: "9-618", tel: "032-860-9145", email: "jimihong84@inha.ac.kr" },
      { name: "KYUNG MI BAE", title: "Assistant Teaching Professor", major: "IBT", office: "60주년-1222", tel: "032-860-7727", email: "gracebae@inha.ac.kr" },
      { name: "Victoria Kim", title: "Professor", major: "IBT", office: "5S135C", tel: "032-860-9139", email: "victoria@inha.ac.kr" },
      // The faculty page says 6-321B; the team confirmed his office is 5S116 (2026-12-13).
      { name: "MEHDI SHAMOHAMMADI", title: "Assistant Teaching Professor", major: "IBT", office: "5S116", tel: "032-860-9140", email: "mehdi.sh@inha.ac.kr", lab: "Business Data Analytics" }
    ]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = PROFESSORS;
  else root.INHA_PROFESSORS = PROFESSORS;
})(this);
