# Floor plans (sources of the room lists)

Photos of the escape-plan signs ("피난 계획도") taken by the team on 2026-12-06. The room
numbers and names in `data/buildings.js` were read from these photos.

| File | Building, floor | Sign date |
|---|---|---|
| B7-student-center-2F.jpg, -3F, -4F, -5F | Student Center (7호관) | 2017 / 2021 |
| B7-student-center-6F-zoneC.jpg | Student Center 6F, fire zone C (학생회관 6F – C 구역) | — |
| CCE-M-building-2F.jpg, -3F | Center for Continuing Education = M Building (평생교육관/미래융합대학) | 2021 |
| B6-B9-2F.jpg … -6F, B6-7F.jpg | 6.9호관 (rooms 6-xxx = Building 6, 9-xxx = Building 9) | 2017 / 2021 |
| B60-60th-anniversary-1F.jpg … -14F.jpg | 60th Anniversary Hall (60주년기념관), all 14 floors, photographed 2026-12-12 | 2017 |
| LIB-jungseok-library-1F.jpg … -5F.jpg | Jungseok Memorial Library (정석학술정보관), floors 1–5, photographed 2026-12-12 | 2017 |
| B5-1F-south-wing-board.jpg | Building 5, South wing 1st floor: the College of Humanities' room board (5호관 1층 구조도), photographed 2026-12-12 | 2024 |
| B5-south-wing-3F.jpg | Building 5, South wing 3rd floor (5남관 3층), photographed 2026-12-12 | — |

The same photos are the maps for **Find a room inside**: `tools/indoor/ann_*.py` marks the
corridors, stairs and each room's position on every photo, and `python3 tools/indoor/build.py`
crops them into `assets/floors/` and writes `data/indoor.js`. To add a floor: put the photo here,
add its file name to `tools/indoor/common.py`, place the points with `tools/indoor/grid.py`, check
with `tools/indoor/check.py`, then run `build.py` and `npm test`.

The new photos (2026-12-12) are full photos reduced to 1200 × 1600; the floor maps were cut from
the full-size originals (`INDOOR_ORIGINALS`, see `tools/indoor/common.py`).

Building 5 rooms keep their wing letter (`S135C` = 5남 135C, as on the faculty pages: "5S135C"),
because every wing numbers its rooms from 101. In Building 5 only the floors with ISE/IBT
professors' offices were added (the South wing's 2nd, 4th and 5th floors were photographed too).

The library signs show open reading areas without room numbers, so each library floor lists its
areas: `2W` = 2nd floor, west reading area; `N` = by the atrium; `E` = east; `1L` = main lobby.
The library's B1 sign was photographed but basement floors are not supported yet.

Not used yet: 창업보육센터 B1 (Startup Incubation Center), which is not one of the app's places.

Known gaps: the 9-4xx sign was too blurry (floor 4 copies the floor-3 numbering, as the team
says every floor is numbered the same way); 7호관 5F is only partly readable; some 9-6xx
numbers were covered by glare. Room 505 (7호관) keeps its campus-map name (International
Student Services Office) although the 2017 sign shows a graduate studio there.
