# Floor plans (sources of the room lists)

Photos of the escape-plan signs ("피난 계획도") taken by the team on 2026-12-06. The room
numbers and names in `data/buildings.js` were read from these photos.

| File | Building, floor | Sign date |
|---|---|---|
| B7-student-center-2F.jpg, -3F, -4F, -5F | Student Center (7호관) | 2017 / 2021 |
| B7-student-center-6F-zoneC.jpg | Student Center 6F, fire zone C (학생회관 6F – C 구역) | — |
| CCE-M-building-2F.jpg, -3F | Center for Continuing Education = M Building (평생교육관/미래융합대학) | 2021 |
| B6-B9-2F.jpg … -6F, B6-7F.jpg | 6.9호관 (rooms 6-xxx = Building 6, 9-xxx = Building 9) | 2017 / 2021 |

The same photos are the maps for **Find a room inside**: `tools/indoor/ann_*.py` marks the
corridors, stairs and each room's position on every photo, and `python3 tools/indoor/build.py`
crops them into `assets/floors/` and writes `data/indoor.js`. To add a floor: put the photo here,
add its file name to `tools/indoor/common.py`, place the points with `tools/indoor/grid.py`, check
with `tools/indoor/check.py`, then run `build.py` and `npm test`.

Not used yet: 창업보육센터 B1 (Startup Incubation Center), which is not one of the app's places.

Known gaps: the 9-4xx sign was too blurry (floor 4 copies the floor-3 numbering, as the team
says every floor is numbered the same way); 7호관 5F is only partly readable; some 9-6xx
numbers were covered by glare. Room 505 (7호관) keeps its campus-map name (International
Student Services Office) although the 2017 sign shows a graduate studio there.
