/*
 * InhaAssist building data — Yonghyeon (main) campus, 인천 미추홀구 인하로 100.
 *
 * Names and numbers follow the official Inha campus maps (English and Korean
 * versions; "mapNo" = the number printed on the building). English names are the
 * ones printed on the English campus map (nameEnSource: "campus-map").
 * Building 2 and Building 5 are one record each; the wing codes used on schedules
 * (2동/2남/2북, 5동/5서/5남/5북) are aliases.
 *
 * coordStatus — how much to trust lat/lng:
 *   "missing"     no position yet (no pin is shown)
 *   "approximate" placed by hand for the first spike, NOT accurate
 *   "map"         from Google Maps Plus Codes collected by the team (2026-10-16),
 *                 accurate to ~3 m (11-character codes) or ~14 m (10-character codes)
 *   "verified"    checked on campus by the team (all 24 places walked on 2026-10-16)
 *
 * dataStatus — room lists:
 *   "sample"        made-up rooms for testing S2
 *   "partial"       real rooms copied from the official campus map, list incomplete
 *   "no-floor-data" no rooms yet ("Data unavailable for this building")
 *
 * Loaded as a classic script so index.html works from file://. In Node (tests)
 * it is exported with module.exports.
 */
(function (root) {
  function b(mapNo, id, nameEn, nameKo, aliases, houses, extra) {
    var rec = {
      mapNo: mapNo, id: id, nameEn: nameEn, nameKo: nameKo, aliases: aliases, houses: houses,
      nameEnSource: "campus-map",
      lat: null, lng: null, coordStatus: "missing",
      dataStatus: "no-floor-data", floors: []
    };
    for (var k in extra) rec[k] = extra[k];
    return rec;
  }

  var BUILDINGS = [
    b(1, "MAIN", "University Main Building", "본관 (1호관)",
      ["Main Building", "Building 1", "Building #1", "Bldg 1", "본관", "1호관"],
      "University headquarters, Fashion Design & Textiles; Hana Hall, auditoriums; museum (B1)",
      { lat: 37.449287, lng: 126.654234, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX3+PM9", verifiedOn: "2026-10-16", shortEn: "Main Building",
        dataStatus: "sample",
        floors: [
          { floor: 2, rooms: [{ number: "204", nameEn: "Lecture Room", nameKo: "강의실" }] }
        ] }),

    b(2, "B2", "Building #2", "2호관",
      ["Building 2", "Bldg 2", "2동", "2남", "2북", "2호관 동관", "2호관 남관", "2호관 북관"],
      "College of Engineering (wings 2동, 2남, 2북)",
      { lat: 37.450313, lng: 126.655687, coordStatus: "verified", coordSource: "Google Maps Plus Code FM24+47", verifiedOn: "2026-10-16",
        dataStatus: "sample", floors: [
          { floor: 1, rooms: [{ number: "112", nameEn: "Lecture Room", nameKo: "강의실" }] },
          { floor: 5, rooms: [{ number: "502", nameEn: "Professor Office", nameKo: "교수 연구실" }] }
        ] }),

    b(3, "B60", "60th Anniversary Hall", "60주년기념관",
      ["60th Anniversary Building", "60th Anniversary", "60주년", "60th", "60주년 기념관"],
      "College of Medicine, College of Software Convergence, Frontier College; PC labs",
      { lat: 37.450662, lng: 126.653953, coordStatus: "verified", coordSource: "Google Maps Plus Code FM23+7H8", verifiedOn: "2026-10-16", shortEn: "60th Anniversary Hall",
        dataStatus: "sample",
        floors: [
          { floor: 1, rooms: [
            { number: "101", nameEn: "Lecture Room", nameKo: "강의실" },
            { number: "105", nameEn: "Student Lounge", nameKo: "학생 라운지" } ] },
          { floor: 2, rooms: [
            { number: "201", nameEn: "Lecture Room", nameKo: "강의실" },
            { number: "210", nameEn: "Computer Lab", nameKo: "컴퓨터실" } ] },
          { floor: 3, rooms: [
            { number: "302", nameEn: "Lecture Room", nameKo: "강의실" },
            { number: "311", nameEn: "Seminar Room", nameKo: "세미나실" } ] },
          { floor: 4, rooms: [
            { number: "402", nameEn: "Professor Office", nameKo: "교수 연구실" },
            { number: "405", nameEn: "Department Office", nameKo: "학과 사무실" } ] }
        ] }),

    b(4, "B4", "Building #4", "4호관",
      ["Building 4", "Bldg 4", "4호관", "보미관", "Bomi Hall"],
      "AI Convergence Research Center, Geoinformatic Engineering, Biological Engineering labs",
      { lat: 37.450387, lng: 126.654922, coordStatus: "verified", coordSource: "Google Maps Plus Code FM23+5X3", verifiedOn: "2026-10-16" }),
    b(5, "B5", "Building #5", "5호관",
      ["Building 5", "Bldg 5", "5E", "5동", "5서", "5남", "5북", "5호관 동관", "5호관 서관", "5호관 남관", "5호관 북관"],
      "Colleges of Humanities, Natural Sciences, Arts & Sports, Nursing (wings 5동, 5서, 5남, 5북)",
      { lat: 37.450837, lng: 126.654203, coordStatus: "verified", coordSource: "Google Maps Plus Code FM23+8MP", verifiedOn: "2026-10-16" }),
    b(6, "B6", "Building #6", "6호관", ["Building 6", "Bldg 6", "6"],
      "College of Business Administration offices; cafe, convenience store",
      { lat: 37.448312, lng: 126.655734, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+87H", verifiedOn: "2026-10-16" }),
    b(7, "B7", "Student Center", "학생회관 (7호관)",
      ["Student Union", "Building 7", "Bldg 7", "7호관", "학생회관", "비룡플라자", "Biryong Plaza", "비플",
       "International Center", "International Student Services Office"],
      "International Center (3F) and International Student Services Office (5F); health center, cafeteria, shops",
      { lat: 37.449562, lng: 126.656328, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+RGG", verifiedOn: "2026-10-16",
        // Floors 2 and 3: every room number on the escape-plan signs ("피난 계획도", 7호관 2층 2017,
        // 3층 2021), photographed by the team on 2026-12-06. Rooms with no name on the sign are "Room";
        // A–E are lettered rooms beside 215 (no numbers on the sign).
        floorSource: "Escape-plan signs on floors 2 and 3, photographed by the team (2026-12-06)",
        dataStatus: "partial", floors: [
          { floor: 2, rooms: [
            { number: "201", nameEn: "Restroom", nameKo: "화장실" },
            { number: "202", nameEn: "Restroom", nameKo: "화장실" },
            { number: "203", nameEn: "Room", nameKo: "" },
            { number: "204", nameEn: "Room", nameKo: "" },
            { number: "205", nameEn: "Room", nameKo: "" },
            { number: "206", nameEn: "Room", nameKo: "" },
            { number: "207", nameEn: "Room", nameKo: "" },
            { number: "208A", nameEn: "Room", nameKo: "" },
            { number: "208B", nameEn: "Room", nameKo: "" },
            { number: "209", nameEn: "Room", nameKo: "" },
            { number: "210", nameEn: "Room", nameKo: "" },
            { number: "211", nameEn: "Room", nameKo: "" },
            { number: "212", nameEn: "Room", nameKo: "" },
            { number: "214", nameEn: "IBS archive (campus broadcasting)", nameKo: "IBS 자료실" },
            { number: "215", nameEn: "Room", nameKo: "" },
            { number: "A", nameEn: "Examination room A (next to 215)", nameKo: "진료실 A" },
            { number: "B", nameEn: "Disinfection room B (next to 215)", nameKo: "소독실 B" },
            { number: "C", nameEn: "Recovery room C (next to 215)", nameKo: "안정실 C" },
            { number: "D", nameEn: "Counseling room D (next to 215)", nameKo: "상담실 D" },
            { number: "E", nameEn: "Director's office E (next to 215)", nameKo: "소장실 E" },
            { number: "216", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 3, rooms: [
            { number: "302", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "303", nameEn: "Room", nameKo: "" },
            { number: "304", nameEn: "Professor's office", nameKo: "교수 연구실" },
            { number: "305", nameEn: "Room", nameKo: "" },
            { number: "306", nameEn: "Room", nameKo: "" },
            { number: "307", nameEn: "Professor's office", nameKo: "교수 연구실" },
            { number: "308A", nameEn: "Room", nameKo: "" },
            { number: "308B", nameEn: "Room", nameKo: "" },
            { number: "309", nameEn: "Room", nameKo: "" },
            { number: "310", nameEn: "Room", nameKo: "" },
            { number: "311A", nameEn: "Room", nameKo: "" },
            { number: "311B", nameEn: "Storage", nameKo: "창고" },
            { number: "312", nameEn: "Theater & Film department office", nameKo: "연극영화과 사무실" },
            { number: "313", nameEn: "International Center", nameKo: "국제센터" },
            { number: "314", nameEn: "Room", nameKo: "" },
            { number: "315", nameEn: "Major lecture room", nameKo: "전공 강의실" },
            { number: "316A", nameEn: "Room", nameKo: "" },
            { number: "316B", nameEn: "Room", nameKo: "" },
            { number: "317", nameEn: "Room", nameKo: "" },
            { number: "318", nameEn: "Room", nameKo: "" },
            { number: "320", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "322", nameEn: "Room", nameKo: "" },
            { number: "323", nameEn: "University newspaper office", nameKo: "학보사" },
            { number: "324", nameEn: "Student council", nameKo: "총학생회" },
            { number: "330", nameEn: "Room", nameKo: "" },
            { number: "331A", nameEn: "Room", nameKo: "" },
            { number: "331B", nameEn: "Storage", nameKo: "창고" },
            { number: "332", nameEn: "Room", nameKo: "" },
            { number: "333A", nameEn: "Room", nameKo: "" },
            { number: "333B", nameEn: "Room", nameKo: "" },
            { number: "334", nameEn: "Room", nameKo: "" },
            { number: "335A", nameEn: "Room", nameKo: "" },
            { number: "335B", nameEn: "Team leader's office", nameKo: "팀장실" },
            { number: "335C", nameEn: "Storage", nameKo: "창고" },
            { number: "336A", nameEn: "Room", nameKo: "" },
            { number: "336B", nameEn: "Storage", nameKo: "창고" },
            { number: "337", nameEn: "Room", nameKo: "" },
            { number: "340", nameEn: "Women's restroom", nameKo: "여자 화장실" },
            { number: "341", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "342A", nameEn: "IBS (Inha Broadcasting System)", nameKo: "I.B.S" },
            { number: "342B", nameEn: "Seminar room", nameKo: "세미나실" },
            { number: "342C", nameEn: "Control room", nameKo: "조정실" },
            { number: "342D", nameEn: "Studio A", nameKo: "스튜디오(A)" },
            { number: "342E", nameEn: "Studio B", nameKo: "스튜디오(B)" },
            { number: "342F", nameEn: "Control room", nameKo: "조정실" },
            { number: "345A", nameEn: "Room", nameKo: "" },
            { number: "345C", nameEn: "Storage no. 7", nameKo: "창고7번" },
            { number: "346", nameEn: "Hall with tiered seating", nameKo: "" },
            { number: "347A", nameEn: "Room", nameKo: "" },
            { number: "347B", nameEn: "Room", nameKo: "" },
            { number: "348", nameEn: "Office of the Dean of Student Affairs", nameKo: "학생지원처장실" }
          ] },
          { floor: 5, rooms: [{ number: "505", nameEn: "International Student Services Office", nameKo: "외국인 유학생 지원실" }] }
        ] }),

    b(8, "LIB", "Jungseok Memorial Library", "정석학술정보관",
      ["Library", "Jungseok Library", "Central Library", "도서관", "정석", "중앙도서관"],
      "Central library, reading rooms, multimedia center",
      { lat: 37.449437, lng: 126.652563, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX3+Q2", verifiedOn: "2026-10-16", shortEn: "Library" }),
    b(9, "B9", "Building #9", "9호관", ["Building 9", "Bldg 9", "9"],
      "College of Social Sciences, Asia-Pacific School of Logistics, graduate school offices",
      { lat: 37.447562, lng: 126.655438, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+25", verifiedOn: "2026-10-16" }),
    b(10, "WEST", "West Building", "서호관", ["Seoho Hall", "Seoho", "서호"],
      "College of Education offices, Design Convergence",
      { lat: 37.451238, lng: 126.651453, coordStatus: "verified", coordSource: "Google Maps Plus Code FM22+FHW", verifiedOn: "2026-10-16" }),
    b(11, "CLUB", "Student Club Hall", "나빌레관", ["Club Hall", "Nabile Hall", "Navile Hall", "나빌레"],
      "Student club rooms",
      { lat: 37.451363, lng: 126.650578, coordStatus: "verified", coordSource: "Google Maps Plus Code FM22+G6W", verifiedOn: "2026-10-16" }),
    b(12, "HT", "Inha Hi-Tech Center", "하이테크센터",
      ["Hi-Tech Center", "Hitech Center", "Hi Tech", "Hitech", "하이테크"],
      "College of IT Engineering (Electronic, Electrical, Computer, Information & Communication Eng.)",
      { lat: 37.450637, lng: 126.657672, coordStatus: "verified", coordSource: "Google Maps Plus Code FM25+733", verifiedOn: "2026-10-16", shortEn: "Hi-Tech Center",
        dataStatus: "sample",
        floors: [
          { floor: 1, rooms: [{ number: "101", nameEn: "Auditorium", nameKo: "강당" }] },
          { floor: 2, rooms: [
            { number: "232", nameEn: "Lecture Room", nameKo: "강의실" },
            { number: "236", nameEn: "Computer Lab", nameKo: "컴퓨터실" } ] },
          { floor: 3, rooms: [{ number: "302", nameEn: "Seminar Room", nameKo: "세미나실" }] }
        ] }),

    b(13, "LAW", "Law School", "로스쿨관", ["Law School Building", "로스쿨", "법학전문대학원"],
      "Law School offices and law library",
      { lat: 37.448312, lng: 126.651938, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX2+8Q", verifiedOn: "2026-10-16" }),
    b(14, "ROTC", "R.O.T.C. Building", "학군단", ["ROTC", "ROTC Building"],
      "ROTC unit; stairs beside it lead to the Inha Univ. Station side gate",
      { lat: 37.449187, lng: 126.650828, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX2+M8G", verifiedOn: "2026-10-16" }),
    b(15, "CCE", "Center for Continuing Education", "평생교육관",
      ["Continuing Education", "Lifelong Education Center", "평생교육관", "미래융합대학", "SGCS", "SGCS Office", "M", "M Building", "M Bldg", "M-Building", "M동", "M관"],
      "Also called the M Building (course rooms M-121, M-125, M-224, M-322). SGCS office (2F, room 221); College of Future Convergence",
      { lat: 37.447412, lng: 126.654109, coordStatus: "verified", coordSource: "Google Maps Plus Code CMW3+XJ9", verifiedOn: "2026-10-16", shortEn: "Continuing Education",
        dataStatus: "partial", floors: [
          { floor: 2, rooms: [{ number: "221", nameEn: "SGCS Office", nameKo: "SGCS 사무실" }] }
        ] }),

    b(16, "DREAM", "Kim Hyun Tae Inha Dream Center", "김현태 인하드림센터",
      ["Inha Dream Center", "Dream Center", "인하드림센터", "드림센터", "Global Education Center"],
      "Global Education Center (5F, room 502B)",
      { lat: 37.448812, lng: 126.656188, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+GF", verifiedOn: "2026-10-16", shortEn: "Dream Center",
        dataStatus: "partial", floors: [
          { floor: 5, rooms: [{ number: "502B", nameEn: "Global Education Center", nameKo: "글로벌교육센터" }] }
        ] }),

    b(17, "GYM", "Gymnasium", "체육관 (하와이교포기념관)",
      ["Gym", "Hawaii Memorial Hall", "체육관", "하와이교포기념관"],
      "Indoor sports hall",
      { lat: 37.448537, lng: 126.655828, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+C88", verifiedOn: "2026-10-16" }),
    b(19, "FIELD", "Sports Field", "대운동장", ["Main Sports Field", "Playground", "Stadium", "운동장"],
      "Outdoor field and running track",
      { lat: 37.449937, lng: 126.651188, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX2+XF", verifiedOn: "2026-10-16" }),
    b(20, "BBALL", "Basketball Field", "농구장", ["Basketball Court", "Basketball"], "Outdoor courts",
      { lat: 37.449937, lng: 126.653437, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX3+X9", verifiedOn: "2026-10-16" }),
    b(21, "TENNIS", "Tennis Courts", "테니스장", ["Tennis Court", "Tennis"], "Outdoor courts",
      { lat: 37.448687, lng: 126.651188, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX2+FF", verifiedOn: "2026-10-16" }),
    b(22, "BANK", "Hana Bank & GS25", "하나은행 · GS25",
      ["Hana Bank", "GS25", "Bank", "ATM", "Convenience Store", "하나은행", "편의점"],
      "Bank branch and convenience store next to the Student Center",
      { lat: 37.449262, lng: 126.656359, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+PG5", verifiedOn: "2026-10-16", shortEn: "Hana Bank · GS25" }),
    b(23, "PARK", "Parking Lot", "비룡주차장", ["Biryong Parking Lot", "Parking", "주차장"], "Car park",
      { lat: 37.450187, lng: 126.650516, coordStatus: "verified", coordSource: "Google Maps Plus Code FM22+36C", verifiedOn: "2026-10-16" }),
    b(24, "DORM1", "1st Dormitory", "웅비재 (제1생활관)",
      ["Dormitory 1", "Dorm 1", "First Dormitory", "First Dorm", "Woongbi-jae", "Woongbijae", "웅비재", "제1생활관", "제1기숙사"],
      "Student dormitory",
      { lat: 37.446887, lng: 126.654141, coordStatus: "verified", coordSource: "Google Maps Plus Code CMW3+QM2", verifiedOn: "2026-10-16" }),
    b(25, "DORM23", "2nd / 3rd Dormitory", "비룡재 (제2·3생활관)",
      ["Dormitory 2", "Dormitory 3", "Dorm 2", "Dorm 3", "2nd Dormitory", "3rd Dormitory", "Second Dormitory", "Third Dormitory", "Biryong-jae",
       "Biryongjae", "비룡재", "제2생활관", "제3생활관"],
      "Student dormitories",
      { lat: 37.447687, lng: 126.659437, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX5+3Q", verifiedOn: "2026-10-16", shortEn: "2nd/3rd Dormitory" })
  ];

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BUILDINGS;
  } else {
    root.INHA_BUILDINGS = BUILDINGS;
  }
})(this);
