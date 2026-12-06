# InhaAssist

Mobile-first English campus directory for international students at Inha University.
ISE4133 Software Engineering, Team 10 (Zikrilloh, Tuymurod).

Search a building in English or Korean, see it pinned on the campus map (S1), then open its
floor-by-floor English room directory and filter by room number (S2).

> **Temporary data.** Building pin positions are *approximate* and room lists are *sample data*
> (see `data/buildings.js`). Checking pins on the real campus is planned for Week 10.

## Run

No build step and no API key.

- **Quickest:** open `index.html` in a browser (double-click). Use your phone's width
  in DevTools (e.g. 390 px) to see the mobile layout.
- **On a phone over Wi-Fi:** `npm start` (or `python3 -m http.server 8080`), then open
  `http://<your-computer-IP>:8080` on the phone.

The map uses Leaflet with Esri satellite imagery (no API key, no Korean text) and its own English labels, plus an
OpenStreetMap street layer (Korean labels). If one map service blocks the page, the app switches to the next one.
Some services (OpenStreetMap) refuse pages opened directly from a file (`file://`), so the
most reliable way to run it is a local server: `python3 -m http.server 8080`, then open
http://localhost:8080. Without internet, the app draws a simple offline sketch so search
and pins still work.

## Features

The app has three tabs at the bottom (each has its own address: `#campus`, `#courses`, `#schedule`):

| Tab | What is on it |
|---|---|
| **Campus** | Search buildings and rooms, map, building card, floor directory, walking routes, saved places |
| **Courses** | ISE and IBT courses and professors: search, course card, full list by major and year |
| **Schedule** | Next class, class reminders, your week (grouped by day), add a class |

- **Search** a building in English or Korean, by official name, map number, alias or wing code (2남, 5서).
  **Suggestions appear while you type** (`lib` → Library, `dorm` → both dormitories). Words can be
  shortened and in any order (`anniv hall`, `build 5`), and small spelling mistakes are forgiven
  (`libary`, `anniversery` → "Did you mean…"). Numbers must match exactly.
- **Paste a timetable line** such as `60주년기념관 302`, `2남301` or `Hi-Tech 232`: the app opens the
  building and jumps to the room. If the room is not in our list yet, it tells you the likely floor
  (Korean room numbers start with the floor: 302 → Floor 3).
- **Courses and professors** for the two English-taught majors (Integrated System Engineering and
  International Business & Trade, 2026 Fall, 66 courses, 21 professors). Search by course number
  (`ISE4133`), title (`software eng`) or professor (`kabir`, `정민오`): the course card shows days,
  times and rooms, pins the classroom on the map, opens the room, and adds the course to *My classes*
  in one tap. Portal room codes work everywhere: `M-224` (M Building = Center for Continuing
  Education), `6-326`, `9-203`, `5E116A`, `60주년-808`. A **Courses** panel lists every course by
  major and year. Times follow Inha's periods: period 1 starts at 9:00, each period is 30 minutes.
- **Campus map** with English labels for all 24 places (satellite view, no API key).
- **Floor directory** with a room filter (S2).
- **Walk there**: the route is drawn **inside InhaAssist** from your location or from any other
  building, with distance, walking time and simple steps ("head west on Inha-ro for about 120 m").
  It uses about 7,500 walkway and street points from OpenStreetMap around campus (Inha Univ.
  Station, Yonghyeon, Juan; `data/paths.js`) and Dijkstra's shortest-path algorithm
  (`src/route.js`). Footpaths are preferred over busy roads. Works offline, needs no API key, and
  your position stays on your phone. From farther away, the Kakao Map / Google Maps links give
  bus and subway directions.
- **Start walking** (after "Show route"): live navigation like a maps app. Your position moves on
  the map (with the direction you are heading), the panel shows the next turn ("50 m · then turn
  left onto Inha-ro"), distance and time left and the arrival time; the map follows you
  (drag it to look around, **Re-center** to follow again). Off the route for two GPS fixes, it
  finds a new route from where you are. **Voice guidance** (🔊, on by default) speaks the
  directions: "Head east on Inha-ro for 200 meters, then turn left", "In 30 meters, turn left",
  "You have arrived at …". The screen stays on while walking. **Preview the walk** plays the
  route at about 8× speed, for demos indoors.
- **Saved and recent places** for one-tap access.
- **My classes**: type a few letters of a course name or number and pick it from the suggestions;
  the day, times and room are filled in for you, and every weekly meeting is added in one tap.
  Any other class can still be added by hand. Your week is shown day by day with today marked,
  and your next class at the top. Stored only on your phone; no portal login.
- **Class reminders** (off until you turn them on): a notification before each class, 20 minutes
  by default; choose 5–60 minutes or type any time from 1 to 180 minutes. They work while
  InhaAssist is open or in the background (on iPhone: after "Add to Home Screen"); a reminder
  also shows inside the app. **Add classes to my phone calendar** saves every class as a weekly
  event with the same alarm, so the phone reminds you even when the app is closed.
- **Install as an app / works offline** when opened from the online (https) version.

## Walkway data (OpenStreetMap)

Routes follow the walkways and streets in `data/paths.js`, exported from OpenStreetMap
(© OpenStreetMap contributors, ODbL; the app shows this credit under every route).

To update them (for example after fixing a missing campus path on openstreetmap.org):

1. Open **overpass-turbo.eu**, replace the query with the one at the top of
   `tools/osm-to-paths.mjs`, click **Run**, then **Export → GeoJSON → download**.
2. `node tools/osm-to-paths.mjs export.geojson > data/paths.js`
3. `npm test`

`tools/draw-paths.html` can still be used to draw a small set of paths by hand (its file uses
the simple `{ nodes, edges }` format, which `src/route.js` also reads).

## Put it online (GitHub Pages)

Repository owner: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: `main`, folder `/ (root)` → Save**. After about a minute the app is at
`https://jiki007.github.io/InhaStudentAsistant/`. Open that link on a phone and use
**Share → Add to Home Screen** (iPhone) or **Install app** (Android Chrome).

## Test

Requires Node.js 18+.

```bash
npm test                     # 70 unit tests: search, suggestions, courses, timetable lines, routes, walking guidance, reminders, data
npm install                  # once, installs Playwright for the browser test
npx playwright install chromium
npm run e2e                  # acceptance criteria in a phone-sized browser, saves screenshots
npm run e2e:offline          # same, with internet blocked (tests the fallback map)
```

Latest results and screenshots: `docs/evidence/`.

## Adding exact building positions

`data/buildings.js` lists the 23 named buildings of the official campus map (numbers = `mapNo`). Buildings
without a position yet show "Map position not added yet" and no pin.

1. Open `tools/pick-coordinates.html` in a browser (internet needed for the map).
2. Click a building in the list, switch the map to **Satellite**, click the middle of its roof.
   Drag a pin to adjust. Progress is saved in the browser.
3. Press **Download buildings.js** and replace `data/buildings.js` with the downloaded file.
4. Run `npm test`. Positions are marked `coordStatus: "map"`; change to `"verified"` after
   checking a building on campus.

## Structure

| File | Role |
|---|---|
| `index.html`, `styles.css` | Mobile page layout |
| `src/app.js` | UI: tabs, search, map, directory, routes, courses, schedule, reminders (browser only) |
| `src/search.js` | Core logic with no DOM: `searchBuildings`, `filterDirectory`, `hasDirectory`, classes |
| `src/route.js` | Walking routes: Dijkstra over the walkway graph |
| `src/courses.js` | Course times and rooms, course/professor search |
| `src/reminders.js` | Which class is due for a reminder; calendar (.ics) file |
| `src/nav.js` | Live walking guidance: position on the route, next turn, voice sentences |
| `data/buildings.js` | Building records: names (EN/KO), aliases, coordinates, floors and rooms |
| `data/courses.js`, `data/paths.js` | Courses (2026 Fall) and OpenStreetMap walkways |
| `test/*.test.js` | Unit tests (Node built-in test runner) |
| `test/e2e.mjs` | Browser acceptance checks (Playwright) |

## Requirements covered

| ID | Criterion | Status |
|---|---|---|
| S1-AC1 | "60th Anniversary" → pin on correct building (also Korean "60주년기념관") | Done, tested |
| S1-AC2 | "XYZ99" → "Unrecognized building code" | Done, tested |
| S2-AC1 | View Directory → floor-by-floor English list | Done, tested (sample rooms) |
| S2-AC2 | Filter "302" → only room 302 and its floor | Done, tested |
| M2 open rule | No floor data → disabled button "Data unavailable for this building" | Decided and done |

See `AI_USAGE.md` for how AI assistance was used and checked.
