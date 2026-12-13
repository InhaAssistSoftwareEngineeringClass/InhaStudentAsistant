/*
 * InhaAssist course data — 2026 Fall semester, the two English-taught majors:
 *   ISE = Integrated System Engineering, IBT = International Business & Trade.
 * Copied from the Inha "Course Schedule & Syllabus" pages (screenshots from the team,
 * 2026-11-15). Courses listed for both majors appear once with both majors.
 *
 * time: exactly as written on the portal, e.g. "MON1,MON2,MON3,WED1,WED2,WED3(60주년-511)".
 *   Days + period numbers + (room). Some rows have two rooms separated by " /".
 *
 * Periods (confirmed by the team, Dec 2026): period 1 starts at 09:00 and each period
 * is 30 minutes (so period 22 ends at 20:00).
 *
 * Room codes (assumed, see LOCATIONS): "60주년-511" 60th Anniversary Hall 511,
 * "M-224" M Building = Center for Continuing Education (#15) room 224 (confirmed by the team), "6-326" Building #6 326, "9-203" Building #9 203,
 * "5E116A" Building #5 East wing room E116A (Building #5 rooms keep their wing letter), "CEL0(WEB)" online class.
 */
(function (root) {
  var PERIODS = { firstStart: "09:00", minutes: 30 };

  // Portal room-code prefixes -> building id in data/buildings.js
  var LOCATIONS = [
    { prefix: "60주년-", building: "B60" },
    { prefix: "M-", building: "CCE", label: "M Building (Continuing Education)" },   // M Building = Center for Continuing Education (#15)
    { prefix: "6-", building: "B6" },
    { prefix: "9-", building: "B9" },
    { prefix: "5E", building: "B5", wing: "East wing (5동)", wingLetter: "E" }
  ];

  var MAJORS = {
    ISE: "Integrated System Engineering",
    IBT: "International Business & Trade"
  };

  // [code-section, title, year, credits, type, time, professor(s) joined by "&", majors]
  var GE_R = "General Education-Required", MF = "Major-Foundation", MR = "Major-Required", ME = "Major-Elective";
  var BOTH = ["ISE", "IBT"], ISE = ["ISE"], IBT = ["IBT"];
  var ROWS = [
    // ----- General education and shared foundation courses (both majors) -----
    ["GEB1109-001", "English Communication: Advanced", "1", 3, GE_R, "MON1,MON2,MON3,WED1,WED2,WED3(60주년-511)", "Steve Kontic", BOTH],
    ["GEB1109-009", "English Communication: Advanced", "1", 3, GE_R, "TUE1,TUE2,TUE3,THU1,THU2,THU3(60주년-511)", "Steve Kontic", BOTH],
    ["GEB1109-014", "English Communication: Advanced", "1", 3, GE_R, "WED1,WED2,WED3,FRI1,FRI2,FRI3(60주년-701)", "Jessica R. Hembree", BOTH],
    ["GEB1109-015", "English Communication: Advanced", "ALL", 3, GE_R, "FRI4,FRI5,FRI6,FRI7,FRI8,FRI9(60주년-705)", "Steve Kontic", BOTH],
    ["GEB1117-005", "Career Design 1", "ALL", 2, GE_R, "TUE16,TUE17,TUE18,TUE19(60주년-107)", "Bona Kim", BOTH],
    ["IGS1904-001", "Business Contextual & Cultural Communication", "ALL", 3, MF, "CEL0(WEB)", "KYUNG MI BAE", BOTH],
    ["IGS1931-003", "Software Programming", "ALL", 3, MF, "TUE7,TUE8,TUE9,THU7,THU8,THU9(M-224)", "KABIR HUMAYUN", BOTH],
    ["IGS1930-001", "Introductory Engineering Mathematics", "1", 3, MF, "MON10,MON11,MON12,WED10,WED11,WED12(M-322)", "SERRAO PRUTHVI LOY ROZARIO", BOTH],
    ["IGS1930-002", "Introductory Engineering Mathematics", "1", 3, MF, "MON19,MON20,MON21,WED19,WED20,WED21(M-322)", "MA MINGJIE", BOTH],
    ["IGS1931-001", "Software Programming", "1", 3, MF, "TUE10,TUE11,TUE12,THU10,THU11,THU12(M-224)", "KABIR HUMAYUN", BOTH],
    ["IGS1931-002", "Software Programming", "1", 3, MF, "MON4,MON5,MON6,WED4,WED5,WED6(M-224)", "MEHDI PIRAHANDEH", BOTH],
    ["IBT4107-001", "IT and Patent", "2", 3, ME, "FRI1,FRI2,FRI3,FRI4,FRI5,FRI6(M-125)", "LEE SOOMEE", BOTH],
    ["IBT4108-001", "Technology Innovation & Entrepreneurship", "4", 3, ME, "TUE7,TUE8,TUE9,THU7,THU8,THU9(M-322)", "Victoria Kim", BOTH],
    ["IBT4206-001", "Convergence of Business Administration & Engineering Capstone Design (Theory)", "4", 3, ME, "FRI1,FRI2,FRI3,FRI4,FRI5,FRI6(M-224)", "MEHDI PIRAHANDEH&Victoria Kim", BOTH],
    ["IBT4206-002", "Convergence of Business Administration & Engineering Capstone Design (Theory)", "4", 3, ME, "THU1,THU2,THU3,THU4,THU5,THU6(M-224)", "Victoria Kim&SEUNGHYUN KO", BOTH],
    ["IBT4207-001", "Convergence of Business Administration & Engineering Capstone Design (Practice)", "4", 1, ME, "MON10,MON11,MON12,MON13(M-224)", "MEHDI PIRAHANDEH&Victoria Kim", BOTH],
    ["IBT4207-002", "Convergence of Business Administration & Engineering Capstone Design (Practice)", "4", 1, ME, "MON16,MON17,MON18,MON19(6-326)", "Victoria Kim&SEUNGHYUN KO", BOTH],

    // ----- Integrated System Engineering -----
    ["IGS1933-001", "Computer Programming", "ALL", 3, MF, "MON4,MON5,MON6,WED4,WED5,WED6(5E116A)", "KABIR HUMAYUN", ISE],
    ["IGS2930-001", "Object Oriented Programming", "ALL", 3, MF, "MON16,MON17,MON18,WED16,WED17,WED18(60주년-808)", "KABIR HUMAYUN", ISE],
    ["IGS2937-001", "Signal and System Design", "ALL", 3, MF, "MON1,MON2,MON3,WED1,WED2,WED3(M-224)", "MEHDI PIRAHANDEH", ISE],
    ["IGS3930-001", "Probability and Statistics", "ALL", 3, MF, "TUE10,TUE11,TUE12,THU10,THU11,THU12(M-125)", "SERRAO PRUTHVI LOY ROZARIO", ISE],
    ["ISE3138-001", "IoT Application System", "ALL", 3, ME, "TUE16,TUE17,TUE18,THU16,THU17,THU18(M-224)", "Gyutae Kim", ISE],
    ["IGS1932-001", "General Physics", "1", 3, MF, "TUE13,TUE14,TUE15,THU13,THU14,THU15(M-121)", "ULUGBEK YAKHSHIEV", ISE],
    ["IGS1934-001", "Discrete Mathematics", "1", 3, MF, "TUE19,TUE20,TUE21,THU19,THU20,THU21(M-121)", "MA MINGJIE", ISE],
    ["ISE1233-001", "Introduction to ISE", "2", 3, MR, "MON4,MON5,MON6,WED4,WED5,WED6(M-125)", "SERRAO PRUTHVI LOY ROZARIO", ISE],
    ["ISE2132-001", "Creative ISE Design", "2", 3, MR, "TUE1,TUE2,TUE3,TUE4,TUE5,TUE6(M-322)", "Gyutae Kim", ISE],
    ["ISE2134-001", "Structural Analysis of Mobility", "2", 3, MR, "MON16,MON17,MON18,WED16,WED17,WED18(5E116A)", "SERRAO PRUTHVI LOY ROZARIO", ISE],
    ["ISE2135-001", "Basic Circuits and Electronics", "2", 3, MR, "TUE13,TUE14,TUE15,TUE16,THU13,THU14,THU15,THU16(M-125)", "KABIR HUMAYUN", ISE],
    ["ISE2232-001", "Computer Networks", "2", 3, ME, "FRI1,FRI2,FRI3,FRI4,FRI5,FRI6(6-326)", "KABIR HUMAYUN", ISE],
    ["ISE2233-001", "Dynamic Mechanics 1", "2", 3, ME, "TUE16,TUE17,TUE18,THU16,THU17,THU18(M-121)", "SERRAO PRUTHVI LOY ROZARIO", ISE],
    ["ISE2234-001", "Intelligent V2X Design", "2", 3, ME, "MON7,MON8,MON9,WED7,WED8,WED9(6-326)", "MEHDI PIRAHANDEH", ISE],
    ["ISE2235-001", "Data Structure", "2", 3, MR, "FRI13,FRI14,FRI15,FRI16,FRI17,FRI18(60주년-808)", "KABIR HUMAYUN", ISE],
    ["ISE2236-001", "Digital Logic and Design", "2", 3, ME, "TUE13,TUE14,TUE15,THU13,THU14,THU15(M-224)", "Gyutae Kim", ISE],
    ["IGS3931-001", "Smart Mobility Engineering Lab.", "3", 3, MF, "TUE10,TUE11,TUE12,TUE13,THU10,THU11,THU12,THU13(5E116A)", "MEHDI PIRAHANDEH", ISE],
    ["ISE3135-001", "Motor Control", "3", 3, ME, "TUE4,TUE5,TUE6,TUE7,THU4,THU5,THU6,THU7(60주년-808)", "SERRAO PRUTHVI LOY ROZARIO", ISE],
    ["ISE3137-001", "Operating System", "3", 3, ME, "WED10,WED11,WED12,FRI10,FRI11,FRI12(6-326)", "MEHDI PIRAHANDEH", ISE],
    ["ISE3140-001", "Vertically Integrated Projects (Theory)", "3", 3, MR, "FRI13,FRI14,FRI15,FRI16,FRI17,FRI18(6-326)", "MEHDI PIRAHANDEH", ISE],
    ["ISE3141-001", "Vertically Integrated Projects (Practice)", "3", 1, MR, "TUE19,TUE20,TUE21,TUE22(6-326)", "MEHDI PIRAHANDEH", ISE],
    ["ISE3231-001", "Sensor Engineering", "3", 3, ME, "THU1,THU2,THU3,THU4,THU5,THU6(M-125)", "Gyutae Kim", ISE],
    ["ISE3235-001", "Database Design", "3", 3, ME, "MON13,MON14,MON15,WED13,WED14,WED15(60주년-808)", "KABIR HUMAYUN", ISE],
    ["ISE4133-001", "Software Engineering", "3", 3, MR, "TUE1,TUE2,TUE3,TUE4,TUE5,TUE6(M-224)", "정민오", ISE],

    // ----- International Business & Trade -----
    ["IGS1902-001", "Business Software Applications", "1", 3, MF, "MON7,MON8,MON9,WED7,WED8,WED9(5E116A)", "Bomi Lee", IBT],
    ["IGS1902-002", "Business Software Applications", "1", 3, MF, "MON10,MON11,MON12,WED10,WED11,WED12(60주년-808)", "Bomi Lee", IBT],
    ["IGS1905-001", "Principles of Business Administration", "1", 3, MF, "MON13,MON14,MON15(6-326) /WEDWED13,WED14,WED15(9-203)", "KYUNG MI BAE", IBT],
    ["IBT2101-001", "Business English", "2", 3, ME, "TUE4,TUE5,TUE6,THU4,THU5,THU6(9-203)", "MICHELLE KWON", IBT],
    ["IBT2102-001", "International Business Strategy", "2", 3, MR, "MON1,MON2,MON3(6-326) /WEDWED1,WED2,WED3(9-203)", "KYUNG MI BAE", IBT],
    ["IBT2109-001", "Introduction to Accounting", "2", 3, MR, "WED1,WED2,WED3,WED4,WED5,WED6(9-217)", "KIM MYUNGIN", IBT],
    ["IBT2110-001", "Organizational Behavior", "2", 3, MR, "MON10,MON11,MON12(6-326) /WEDWED10,WED11,WED12(9-203)", "KYUNG MI BAE", IBT],
    ["IBT2201-001", "International Finance and Banking", "2", 3, ME, "FRI13,FRI14,FRI15,FRI16,FRI17,FRI18(M-121)", "KANG JAE TAECK", IBT],
    ["IBT2203-001", "Advertising", "2", 3, ME, "TUE13,TUE14,TUE15,THU13,THU14,THU15(9-217)", "Hong Ji Mi", IBT],
    ["IGS2907-001", "Business Statistics", "2", 3, MF, "MON7,MON8,MON9,WED7,WED8,WED9(M-125)", "MEHDI SHAMOHAMMADI", IBT],
    ["IBT3102-001", "E-Business Management", "3", 3, ME, "MON1,MON2,MON3,WED1,WED2,WED3(M-322)", "Victoria Kim", IBT],
    ["IBT3105-001", "Case Studies in International Business", "3", 3, ME, "TUE7,TUE8,TUE9,THU7,THU8,THU9(9-203)", "MICHELLE KWON", IBT],
    ["IBT3106-001", "Global Supply Management", "3", 3, ME, "MON13,MON14,MON15,WED13,WED14,WED15(M-125)", "MEHDI SHAMOHAMMADI", IBT],
    ["IBT3113-001", "International Service Management", "3", 3, MR, "THU1,THU2,THU3,THU4,THU5,THU6(M-322)", "Bona Kim", IBT],
    ["IBT3114-001", "Basic Programing & Practice", "3", 3, ME, "MON16,MON17,MON18,MON19,WED16,WED17,WED18,WED19(M-224)", "MEHDI SHAMOHAMMADI", IBT],
    ["IBT3201-001", "International Marketing", "3", 3, MR, "FRI10,FRI11,FRI12,FRI13,FRI14,FRI15(9-203)", "Bomi Lee", IBT],
    ["IBT3202-001", "Logistics Management", "3", 3, MR, "TUE13,TUE14,TUE15,THU13,THU14,THU15(M-322)", "MEHDI SHAMOHAMMADI", IBT],
    ["IBT3204-001", "CSR Strategy & Cases", "3", 3, ME, "MON4,MON5,MON6(6-326) /WEDWED4,WED5,WED6(9-203)", "KYUNG MI BAE", IBT],
    ["IBT3205-001", "Database Management and Practice", "3", 3, ME, "WED19,WED20,WED21,THU19,THU20,THU21(6-326)", "MEHDI PIRAHANDEH", IBT],
    ["IBT3206-001", "Digital Marketing", "3", 3, ME, "TUE16,TUE17,TUE18,THU16,THU17,THU18(9-217)", "Hong Ji Mi", IBT],
    ["IBT4101-001", "International Business & Trade Issues", "4", 3, ME, "FRI10,FRI11,FRI12,FRI13,FRI14,FRI15(9-217)", "BRADLEY BRENNAN", IBT],
    ["IBT4203-001", "Artificial Intelligence", "4", 3, ME, "MON7,MON8,MON9,WED7,WED8,WED9(M-224)", "KABIR HUMAYUN", IBT],
    ["IBT4208-001", "Technology Management", "4", 3, ME, "TUE16,TUE17,TUE18,THU16,THU17,THU18(M-322)", "MEHDI SHAMOHAMMADI", IBT],
    ["IBT4209-001", "Crisis Communication and Management", "4", 3, ME, "MON4,MON5,MON6,WED4,WED5,WED6(M-322)", "Victoria Kim", IBT],
    ["IBT4210-001", "Business Research Project", "4", 3, ME, "TUE1,TUE2,TUE3,TUE4,TUE5,TUE6(6-326)", "Bona Kim", IBT]
  ];

  var COURSES = ROWS.map(function (r) {
    return {
      id: r[0], code: r[0].split("-")[0], section: r[0].split("-")[1],
      title: r[1], year: r[2], credits: r[3], type: r[4], time: r[5],
      professors: r[6].split("&").map(function (p) { return p.trim(); }),
      majors: r[7]
    };
  });

  var DATA = {
    semester: "2026 Fall", source: "Inha Course Schedule & Syllabus (team screenshots, 2026-11-15)",
    periods: PERIODS, locations: LOCATIONS, majors: MAJORS, courses: COURSES
  };
  if (typeof module !== "undefined" && module.exports) module.exports = DATA;
  else root.INHA_COURSES = DATA;
})(this);
