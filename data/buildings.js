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
      ["Building 5", "Bldg 5", "5E", "5S", "5N", "5W", "5동", "5서", "5남", "5북", "5호관 동관", "5호관 서관", "5호관 남관", "5호관 북관"],
      "Colleges of Humanities, Natural Sciences, Arts & Sports, Nursing (wings 5동, 5서, 5남, 5북)",
      { lat: 37.450837, lng: 126.654203, coordStatus: "verified", coordSource: "Google Maps Plus Code FM23+8MP", verifiedOn: "2026-10-16" }),
    b(6, "B6", "Building #6", "6호관", ["Building 6", "Bldg 6", "6", "6.9호관"],
      "College of Business Administration offices; cafe, convenience store. Joined to Building 9 (6.9호관): rooms 6-xxx",
      { lat: 37.448312, lng: 126.655734, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+87H", verifiedOn: "2026-10-16",
        // Escape-plan signs ("6.9호관", floors 2–7, 2017 and 2021), photographed by the team on 2026-12-06.
        // Rooms on the 6 side are "6-xxx" on timetables; no names are printed on these signs.
        floorSource: "Escape-plan signs of 6.9호관, photographed by the team (2026-12-06)",
        dataStatus: "partial", floors: [
          { floor: 2, rooms: [
            { number: "201", nameEn: "Room", nameKo: "" },
            { number: "202", nameEn: "Room", nameKo: "" },
            { number: "203", nameEn: "Room", nameKo: "" },
            { number: "204", nameEn: "Room", nameKo: "" },
            { number: "205", nameEn: "Room", nameKo: "" },
            { number: "206", nameEn: "Room", nameKo: "" },
            { number: "207", nameEn: "Room", nameKo: "" },
            { number: "208", nameEn: "Room", nameKo: "" },
            { number: "209", nameEn: "Room", nameKo: "" },
            { number: "210", nameEn: "Room", nameKo: "" },
            { number: "211", nameEn: "Room", nameKo: "" },
            { number: "212", nameEn: "Room", nameKo: "" },
            { number: "220", nameEn: "Room", nameKo: "" },
            { number: "222", nameEn: "Room", nameKo: "" },
            { number: "223A", nameEn: "Room", nameKo: "" },
            { number: "223B", nameEn: "Room", nameKo: "" },
            { number: "224", nameEn: "Room", nameKo: "" },
            { number: "225B", nameEn: "Room", nameKo: "" },
            { number: "226", nameEn: "Room", nameKo: "" },
            { number: "227A", nameEn: "Room", nameKo: "" },
            { number: "227B", nameEn: "Room", nameKo: "" },
            { number: "228", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "229", nameEn: "Women's restroom", nameKo: "여자 화장실" }
          ] },
          { floor: 3, rooms: [
            { number: "301", nameEn: "Room", nameKo: "" },
            { number: "302", nameEn: "Room", nameKo: "" },
            { number: "303", nameEn: "Room", nameKo: "" },
            { number: "304", nameEn: "Room", nameKo: "" },
            { number: "305", nameEn: "Room", nameKo: "" },
            { number: "306", nameEn: "Room", nameKo: "" },
            { number: "307", nameEn: "Room", nameKo: "" },
            { number: "308", nameEn: "Room", nameKo: "" },
            { number: "309", nameEn: "Room", nameKo: "" },
            { number: "310", nameEn: "Room", nameKo: "" },
            { number: "311", nameEn: "Room", nameKo: "" },
            { number: "312", nameEn: "Room", nameKo: "" },
            { number: "320", nameEn: "Room", nameKo: "" },
            { number: "321A", nameEn: "Room", nameKo: "" },
            { number: "321B", nameEn: "Room", nameKo: "" },
            { number: "322A", nameEn: "Room", nameKo: "" },
            { number: "322B", nameEn: "Room", nameKo: "" },
            { number: "323A", nameEn: "Room", nameKo: "" },
            { number: "323B", nameEn: "Room", nameKo: "" },
            { number: "324", nameEn: "Room", nameKo: "" },
            { number: "325", nameEn: "Room", nameKo: "" },
            { number: "326", nameEn: "Room", nameKo: "" },
            { number: "327", nameEn: "Room", nameKo: "" },
            { number: "328", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "329", nameEn: "Women's restroom", nameKo: "여자 화장실" }
          ] },
          { floor: 4, rooms: [
            { number: "401", nameEn: "Room", nameKo: "" },
            { number: "402", nameEn: "Room", nameKo: "" },
            { number: "403", nameEn: "Room", nameKo: "" },
            { number: "404", nameEn: "Room", nameKo: "" },
            { number: "405", nameEn: "Room", nameKo: "" },
            { number: "406", nameEn: "Room", nameKo: "" },
            { number: "407", nameEn: "Room", nameKo: "" },
            { number: "408", nameEn: "Room", nameKo: "" },
            { number: "409", nameEn: "Room", nameKo: "" },
            { number: "410", nameEn: "Room", nameKo: "" },
            { number: "411", nameEn: "Room", nameKo: "" },
            { number: "412", nameEn: "Room", nameKo: "" },
            { number: "420", nameEn: "Room", nameKo: "" },
            { number: "421A", nameEn: "Room", nameKo: "" },
            { number: "421B", nameEn: "Room", nameKo: "" },
            { number: "421C", nameEn: "Room", nameKo: "" },
            { number: "422A", nameEn: "Room", nameKo: "" },
            { number: "422B", nameEn: "Room", nameKo: "" },
            { number: "422C", nameEn: "Room", nameKo: "" },
            { number: "423A", nameEn: "Room", nameKo: "" },
            { number: "423B", nameEn: "Room", nameKo: "" },
            { number: "424", nameEn: "Room", nameKo: "" },
            { number: "425", nameEn: "Room", nameKo: "" },
            { number: "426", nameEn: "Room", nameKo: "" },
            { number: "427", nameEn: "Room", nameKo: "" },
            { number: "428", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "429", nameEn: "Women's restroom", nameKo: "여자 화장실" }
          ] },
          { floor: 5, rooms: [
            { number: "501", nameEn: "Room", nameKo: "" },
            { number: "502", nameEn: "Room", nameKo: "" },
            { number: "503", nameEn: "Room", nameKo: "" },
            { number: "504", nameEn: "Room", nameKo: "" },
            { number: "505", nameEn: "Room", nameKo: "" },
            { number: "506", nameEn: "Room", nameKo: "" },
            { number: "507", nameEn: "Room", nameKo: "" },
            { number: "508", nameEn: "Room", nameKo: "" },
            { number: "509", nameEn: "Room", nameKo: "" },
            { number: "510", nameEn: "Room", nameKo: "" },
            { number: "511", nameEn: "Room", nameKo: "" },
            { number: "512", nameEn: "Room", nameKo: "" },
            { number: "520", nameEn: "Room", nameKo: "" },
            { number: "521", nameEn: "Room", nameKo: "" },
            { number: "522", nameEn: "Room", nameKo: "" },
            { number: "523A", nameEn: "Room", nameKo: "" },
            { number: "523B", nameEn: "Room", nameKo: "" },
            { number: "523C", nameEn: "Room", nameKo: "" },
            { number: "524", nameEn: "Room", nameKo: "" },
            { number: "525", nameEn: "Room", nameKo: "" },
            { number: "526", nameEn: "Room", nameKo: "" },
            { number: "527", nameEn: "Room", nameKo: "" },
            { number: "528", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "529", nameEn: "Women's restroom", nameKo: "여자 화장실" }
          ] },
          { floor: 6, rooms: [
            { number: "601", nameEn: "Room", nameKo: "" },
            { number: "602", nameEn: "Room", nameKo: "" },
            { number: "603", nameEn: "Room", nameKo: "" },
            { number: "604", nameEn: "Room", nameKo: "" },
            { number: "605", nameEn: "Room", nameKo: "" },
            { number: "606", nameEn: "Room", nameKo: "" },
            { number: "607", nameEn: "Room", nameKo: "" },
            { number: "608", nameEn: "Room", nameKo: "" },
            { number: "609", nameEn: "Room", nameKo: "" },
            { number: "610", nameEn: "Room", nameKo: "" },
            { number: "611", nameEn: "Room", nameKo: "" },
            { number: "612", nameEn: "Room", nameKo: "" },
            { number: "620A", nameEn: "Room", nameKo: "" },
            { number: "620B", nameEn: "Room", nameKo: "" },
            { number: "621A", nameEn: "Room", nameKo: "" },
            { number: "621B", nameEn: "Room", nameKo: "" },
            { number: "622", nameEn: "Room", nameKo: "" },
            { number: "624", nameEn: "Room", nameKo: "" },
            { number: "625", nameEn: "Room", nameKo: "" },
            { number: "626", nameEn: "Room", nameKo: "" },
            { number: "627", nameEn: "Room", nameKo: "" },
            { number: "628", nameEn: "Room", nameKo: "" },
            { number: "629", nameEn: "Room", nameKo: "" },
            { number: "630", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 7, rooms: [
            { number: "701", nameEn: "Room", nameKo: "" },
            { number: "702", nameEn: "Room", nameKo: "" },
            { number: "703", nameEn: "Room", nameKo: "" },
            { number: "704", nameEn: "Room", nameKo: "" },
            { number: "705", nameEn: "Room", nameKo: "" },
            { number: "706", nameEn: "Room", nameKo: "" },
            { number: "707", nameEn: "Room", nameKo: "" },
            { number: "708", nameEn: "Room", nameKo: "" },
            { number: "709", nameEn: "Room", nameKo: "" },
            { number: "710", nameEn: "Room", nameKo: "" }
          ] }
        ] }),
    b(7, "B7", "Student Center", "학생회관 (7호관)",
      ["Student Union", "Building 7", "Bldg 7", "7호관", "학생회관", "비룡플라자", "Biryong Plaza", "비플",
       "International Center", "International Student Services Office"],
      "International Center (3F) and International Student Services Office (5F); health center, cafeteria, shops",
      { lat: 37.449562, lng: 126.656328, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+RGG", verifiedOn: "2026-10-16",
        // Floors 2–4: every room number on the escape-plan signs ("피난 계획도", 7호관 2층/4층 2017,
        // 3층 2021); floor 5 only partly readable; floor 6: zone C of the fire-zone plan
        // (학생회관 6F – C 구역). Photographed by the team on 2026-12-06. Rooms with no name on
        // the sign are "Room". Room 505 is named from the campus map (the 2017 sign shows a
        // graduate studio there).
        // A–E are lettered rooms beside 215 (no numbers on the sign).
        floorSource: "Escape-plan signs on floors 2–6, photographed by the team (2026-12-06)",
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
          { floor: 4, rooms: [
            { number: "402", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "403", nameEn: "Room", nameKo: "" },
            { number: "404", nameEn: "Room", nameKo: "" },
            { number: "406", nameEn: "Room", nameKo: "" },
            { number: "407", nameEn: "Room", nameKo: "" },
            { number: "407A", nameEn: "Room", nameKo: "" },
            { number: "409A", nameEn: "DVD room 1", nameKo: "DVD룸1" },
            { number: "409B", nameEn: "DVD room 2", nameKo: "DVD룸2" },
            { number: "409C", nameEn: "DVD room 3", nameKo: "DVD룸3" },
            { number: "409D", nameEn: "DVD room 4", nameKo: "DVD룸4" },
            { number: "410", nameEn: "Room", nameKo: "" },
            { number: "419", nameEn: "Storage", nameKo: "창고" },
            { number: "420", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "424A", nameEn: "Graduation preparation committee", nameKo: "졸업준비위원회" },
            { number: "424B", nameEn: "Room", nameKo: "" },
            { number: "424C", nameEn: "Room", nameKo: "" },
            { number: "429", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "430", nameEn: "Women's restroom", nameKo: "여자 화장실" },
            { number: "431A", nameEn: "Room", nameKo: "" },
            { number: "431B", nameEn: "Room", nameKo: "" },
            { number: "431C", nameEn: "Room", nameKo: "" },
            { number: "431D", nameEn: "Room", nameKo: "" },
            { number: "431E", nameEn: "Room", nameKo: "" },
            { number: "431F", nameEn: "Room", nameKo: "" },
            { number: "431G", nameEn: "Counseling room", nameKo: "상담실" },
            { number: "431H", nameEn: "Counseling room", nameKo: "상담실" },
            { number: "432A", nameEn: "English newspaper office", nameKo: "영자 신문실" },
            { number: "432B", nameEn: "Meeting room", nameKo: "회의실" },
            { number: "432C", nameEn: "Archive", nameKo: "자료실" },
            { number: "432D", nameEn: "Storage", nameKo: "창고" },
            { number: "433A", nameEn: "Newspaper office", nameKo: "신문실" },
            { number: "433B", nameEn: "Archive stacks", nameKo: "서고" },
            { number: "433C", nameEn: "Meeting room", nameKo: "회의실" },
            { number: "433D", nameEn: "Archive", nameKo: "자료실" },
            { number: "433E", nameEn: "Archive", nameKo: "자료실" },
            { number: "434", nameEn: "Director's office (newspaper)", nameKo: "주간실" },
            { number: "435A", nameEn: "Room", nameKo: "" },
            { number: "435B", nameEn: "Room", nameKo: "" },
            { number: "441", nameEn: "Development promotion committee", nameKo: "발전 추진위원회" },
            { number: "442", nameEn: "College of Engineering student council", nameKo: "공대 학생회" },
            { number: "443", nameEn: "IVAC club", nameKo: "IVAC 동아리" },
            { number: "444", nameEn: "Boxing club", nameKo: "복싱 동아리" },
            { number: "445", nameEn: "Invention club", nameKo: "발명 동아리" },
            { number: "446", nameEn: "CMI club", nameKo: "CMI 동아리" },
            { number: "447", nameEn: "Student council office", nameKo: "학생회" },
            { number: "448", nameEn: "CFA club", nameKo: "CFA 동아리" },
            { number: "450", nameEn: "Student council room", nameKo: "학생회실" },
            { number: "451", nameEn: "IVF (club)", nameKo: "IVF" },
            { number: "452", nameEn: "TALARIA (club)", nameKo: "TALARIA" },
            { number: "453A", nameEn: "Inha University representatives committee", nameKo: "인하대학교 총대위원회" },
            { number: "453B", nameEn: "Room", nameKo: "" },
            { number: "453C", nameEn: "Room", nameKo: "" },
            { number: "454", nameEn: "Inha student faith movement (club)", nameKo: "인하학생 신앙운동" },
            { number: "455A", nameEn: "FLEX (club)", nameKo: "FLEX" },
            { number: "456", nameEn: "CFA (club)", nameKo: "CFA" },
            { number: "457", nameEn: "Balcony 3", nameKo: "BALCONY-3" }
          ] },
          { floor: 5, rooms: [
            { number: "502", nameEn: "Room", nameKo: "" },
            { number: "503", nameEn: "Room", nameKo: "" },
            { number: "504", nameEn: "Room", nameKo: "" },
            { number: "505", nameEn: "International Student Services Office", nameKo: "외국인 유학생 지원실" },
            { number: "513", nameEn: "Room", nameKo: "" },
            { number: "515", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 6, rooms: [
            { number: "601A", nameEn: "Room", nameKo: "" },
            { number: "601B", nameEn: "Room", nameKo: "" },
            { number: "601C", nameEn: "Room", nameKo: "" },
            { number: "601D", nameEn: "Room", nameKo: "" },
            { number: "601E", nameEn: "Room", nameKo: "" },
            { number: "601F", nameEn: "Room", nameKo: "" },
            { number: "601G", nameEn: "Room", nameKo: "" },
            { number: "601H", nameEn: "Room", nameKo: "" },
            { number: "601I", nameEn: "Room", nameKo: "" },
            { number: "610", nameEn: "Men's restroom", nameKo: "남자 화장실" },
            { number: "611", nameEn: "Women's restroom", nameKo: "여자 화장실" },
            { number: "617B", nameEn: "Room", nameKo: "" }
          ] }
        ] }),

    b(8, "LIB", "Jungseok Memorial Library", "정석학술정보관",
      ["Library", "Jungseok Library", "Central Library", "도서관", "정석", "중앙도서관"],
      "Central library, reading rooms, multimedia center",
      { lat: 37.449437, lng: 126.652563, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX3+Q2", verifiedOn: "2026-10-16", shortEn: "Library" }),
    b(9, "B9", "Building #9", "9호관", ["Building 9", "Bldg 9", "9"],
      "College of Social Sciences, Asia-Pacific School of Logistics, graduate school offices. Joined to Building 6 (6.9호관): rooms 9-xxx",
      { lat: 37.447562, lng: 126.655438, coordStatus: "verified", coordSource: "Google Maps Plus Code CMX4+25", verifiedOn: "2026-10-16",
        // 9 side of the 6.9호관 signs. The floor-4 sign was too blurry: the team says every floor
        // uses the same numbering, so floor 4 copies floor 3 (marked on each room). Some room
        // numbers on floors 5–6 were hard to read and were left out.
        floorSource: "Escape-plan signs of 6.9호관, photographed by the team (2026-12-06)",
        dataStatus: "partial", floors: [
          { floor: 2, rooms: [
            { number: "201A", nameEn: "Room", nameKo: "" },
            { number: "201B", nameEn: "Room", nameKo: "" },
            { number: "203", nameEn: "Room", nameKo: "" },
            { number: "206A", nameEn: "Room", nameKo: "" },
            { number: "206B", nameEn: "Room", nameKo: "" },
            { number: "208A", nameEn: "Room", nameKo: "" },
            { number: "208B", nameEn: "Room", nameKo: "" },
            { number: "209", nameEn: "Room", nameKo: "" },
            { number: "210", nameEn: "Room", nameKo: "" },
            { number: "212", nameEn: "Room", nameKo: "" },
            { number: "213", nameEn: "Room", nameKo: "" },
            { number: "214", nameEn: "Room", nameKo: "" },
            { number: "216", nameEn: "Room", nameKo: "" },
            { number: "217", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 3, rooms: [
            { number: "301", nameEn: "Room", nameKo: "" },
            { number: "303", nameEn: "Room", nameKo: "" },
            { number: "306", nameEn: "Room", nameKo: "" },
            { number: "308", nameEn: "Room", nameKo: "" },
            { number: "309", nameEn: "Room", nameKo: "" },
            { number: "310", nameEn: "Room", nameKo: "" },
            { number: "311", nameEn: "Room", nameKo: "" },
            { number: "312", nameEn: "Room", nameKo: "" },
            { number: "313", nameEn: "Room", nameKo: "" },
            { number: "314", nameEn: "Room", nameKo: "" },
            { number: "315", nameEn: "Room", nameKo: "" },
            { number: "316", nameEn: "Room", nameKo: "" },
            { number: "317", nameEn: "Room", nameKo: "" },
            { number: "319", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 4, rooms: [
            { number: "401", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "403", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "406", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "408", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "409", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "410", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "411", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "412", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "413", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "414", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "415", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "416", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "417", nameEn: "Room (numbering copied from floor 3)", nameKo: "" },
            { number: "419", nameEn: "Room (numbering copied from floor 3)", nameKo: "" }
          ] },
          { floor: 5, rooms: [
            { number: "501", nameEn: "Room", nameKo: "" },
            { number: "502", nameEn: "Room", nameKo: "" },
            { number: "503", nameEn: "Room", nameKo: "" },
            { number: "504", nameEn: "Room", nameKo: "" },
            { number: "505", nameEn: "Room", nameKo: "" },
            { number: "506", nameEn: "Room", nameKo: "" },
            { number: "507", nameEn: "Room", nameKo: "" },
            { number: "508", nameEn: "Room", nameKo: "" },
            { number: "510", nameEn: "Room", nameKo: "" },
            { number: "511", nameEn: "Room", nameKo: "" },
            { number: "512", nameEn: "Room", nameKo: "" },
            { number: "514", nameEn: "Room", nameKo: "" },
            { number: "516", nameEn: "Room", nameKo: "" },
            { number: "519", nameEn: "Room", nameKo: "" },
            { number: "520", nameEn: "Room", nameKo: "" },
            { number: "521", nameEn: "Room", nameKo: "" }
          ] },
          { floor: 6, rooms: [
            { number: "606", nameEn: "Room", nameKo: "" },
            { number: "607", nameEn: "Room", nameKo: "" },
            { number: "608", nameEn: "Room", nameKo: "" },
            { number: "609", nameEn: "Room", nameKo: "" },
            { number: "610", nameEn: "Room", nameKo: "" },
            { number: "611", nameEn: "Room", nameKo: "" },
            { number: "612", nameEn: "Room", nameKo: "" },
            { number: "613", nameEn: "Room", nameKo: "" },
            { number: "614", nameEn: "Room", nameKo: "" },
            { number: "615", nameEn: "Room", nameKo: "" },
            { number: "616", nameEn: "Room", nameKo: "" },
            { number: "617", nameEn: "Room", nameKo: "" },
            { number: "618", nameEn: "Room", nameKo: "" },
            { number: "619", nameEn: "Room", nameKo: "" },
            { number: "620", nameEn: "Room", nameKo: "" },
            { number: "621", nameEn: "Room", nameKo: "" },
            { number: "623", nameEn: "Room", nameKo: "" }
          ] }
        ] }),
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
        // Floors 2 and 3 from the escape-plan signs ("평생교육관/미래융합대학", 2021), photographed by
        // the team on 2026-12-06. Course rooms M-224 and M-322 are on these floors.
        floorSource: "Escape-plan signs on floors 2 and 3, photographed by the team (2026-12-06)",
        dataStatus: "partial", floors: [
          { floor: 2, rooms: [
            { number: "201", nameEn: "Room", nameKo: "" },
            { number: "202", nameEn: "Room", nameKo: "" },
            { number: "203", nameEn: "Room", nameKo: "" },
            { number: "204", nameEn: "Room", nameKo: "" },
            { number: "204A", nameEn: "Room", nameKo: "" },
            { number: "205", nameEn: "Room", nameKo: "" },
            { number: "206", nameEn: "Room", nameKo: "" },
            { number: "211", nameEn: "Restroom", nameKo: "화장실" },
            { number: "212", nameEn: "Restroom", nameKo: "화장실" },
            { number: "221", nameEn: "SGCS Office", nameKo: "SGCS 사무실" },
            { number: "222", nameEn: "Room", nameKo: "" },
            { number: "223", nameEn: "Room", nameKo: "" },
            { number: "224", nameEn: "Room", nameKo: "" },
            { number: "225", nameEn: "Room", nameKo: "" },
            { number: "226", nameEn: "Restroom", nameKo: "화장실" },
            { number: "227", nameEn: "Restroom", nameKo: "화장실" }
          ] },
          { floor: 3, rooms: [
            { number: "301", nameEn: "Room", nameKo: "" },
            { number: "302", nameEn: "Room", nameKo: "" },
            { number: "303", nameEn: "Room", nameKo: "" },
            { number: "304", nameEn: "Room", nameKo: "" },
            { number: "305", nameEn: "Room", nameKo: "" },
            { number: "306", nameEn: "Room", nameKo: "" },
            { number: "307", nameEn: "Room", nameKo: "" },
            { number: "308", nameEn: "Room", nameKo: "" },
            { number: "309", nameEn: "Room", nameKo: "" },
            { number: "310", nameEn: "Room", nameKo: "" },
            { number: "311", nameEn: "Restroom", nameKo: "화장실" },
            { number: "312", nameEn: "Restroom", nameKo: "화장실" },
            { number: "321", nameEn: "Room", nameKo: "" },
            { number: "322", nameEn: "Hall with stage", nameKo: "" },
            { number: "323", nameEn: "Room", nameKo: "" },
            { number: "324", nameEn: "Restroom", nameKo: "화장실" },
            { number: "325", nameEn: "Restroom", nameKo: "화장실" }
          ] }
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

  // The short code on each building's sign badge in the app, the way students say it:
  // "N호관" buildings use their number (본관 is 1호관, 학생회관 is 7호관), 60주년기념관 is "60",
  // M Building (평생교육관) is "M" as in course rooms like M-224, and other places get a
  // letter (P for parking, as on road signs).
  var SIGNS = { MAIN: "1", B2: "2", B60: "60", B4: "4", B5: "5", B6: "6", B7: "7", LIB: "L", B9: "9",
    WEST: "W", CLUB: "C", HT: "HT", LAW: "LS", ROTC: "R", CCE: "M", DREAM: "DC", GYM: "G", FIELD: "F",
    BBALL: "B", TENNIS: "T", BANK: "₩", PARK: "P", DORM1: "D1", DORM23: "D2" };
  BUILDINGS.forEach(function (x) { x.sign = SIGNS[x.id] || String(x.mapNo || ""); });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = BUILDINGS;
  } else {
    root.INHA_BUILDINGS = BUILDINGS;
  }
})(this);
