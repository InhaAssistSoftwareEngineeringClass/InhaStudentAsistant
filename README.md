# InhaAssist

Mobile-first English campus directory for international students at Inha University.
ISE4133 Software Engineering, Team 10 (Zikrilloh, Tuymurod).

Find buildings and rooms in English, walk there with turn-by-turn and voice guidance, look up
ISE and IBT courses and professors, keep your timetable with reminders, and read or post
announcements on the student board.

> **Data status.** All 24 building positions were checked on campus by the team (Oct 2026).
> Real room lists, read from the escape-plan signs the team photographed (Dec 2026), cover
> the Student Center (floors 2–6), the M Building (floors 2–3), 6.9호관 (Buildings 6 and 9,
> floors 2–7), the 60th Anniversary Hall (all 14 floors), the South wing of Building 5 (floors 1
> and 3) and Jungseok Library (floors 1–5, as reading areas): the buildings where ISE and IBT
> classes take place, their professors' offices and the library; see
> [docs/floorplans](docs/floorplans/README.md). Other buildings still use
> *sample data* (marked in the app). The student board is connected to the team's Google Sheet
> (see [docs/BOARD_SETUP.md](docs/BOARD_SETUP.md)): posts are shared between everyone using the app.

## Run

No build step and no API key.

- **Recommended (Mac/Linux):** in the project folder run `python3 -m http.server 8000`, then
  open http://localhost:8000 in Safari or Chrome. Everything works this way, including location.
- **Quickest:** open `index.html` in a browser (double-click). Use your phone's width
  in DevTools (e.g. 390 px) to see the mobile layout. Offline mode and location may not work.
- **On a phone over Wi-Fi:** `npm start` (or `python3 -m http.server 8080`), then open
  `http://<your-computer-IP>:8080` on the phone.

The map uses Leaflet with Esri satellite imagery (no API key, no Korean text) and its own English labels, plus an
OpenStreetMap street layer (Korean labels). If one map service blocks the page, the app switches to the next one.
Some services (OpenStreetMap) refuse pages opened directly from a file (`file://`), so the
most reliable way to run it is a local server: `python3 -m http.server 8080`, then open
http://localhost:8080. Without internet, the app draws a simple offline sketch so search
and pins still work.

## Features

The app has four tabs at the bottom (each has its own address: `#campus`, `#courses`, `#schedule`, `#board`).
On a laptop (1024 px and wider) the campus map stays on the left on every tab, the tab's page is on the right
and the tabs move into the header.

| Tab | What is on it |
|---|---|
| **Campus** | Search buildings and rooms, map, building card, floor directory, walking routes and live navigation, saved places, "Meet me here" links, door signs with a QR code |
| **Courses** | ISE and IBT courses and professors: search, course card, build my timetable, free classrooms, full list by major and year |
| **Schedule** | Next class, class reminders, assignments and exams, attendance, your week (list or grid), GPA calculator, share your timetable, free time with friends, add a class |
| **Board** | Announcements from students: housing, questions, lost & found, events; with an Inha account: photos, replies, edit and delete |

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
- **Find a room inside** (6호관, 9호관, 7호관 Student Center, M Building, 60th Anniversary Hall,
  Building 5 South wing, Jungseok Library): pick a floor and a room
  (or type `326`, `6-326`, `432a`), and the app shows **the team's photo of that floor's
  escape-plan sign** with the way drawn on it: from the nearest stairs (or the lift, with *Avoid
  stairs*) along the corridors to the room, which is highlighted. Steps say what to do: "Go up to
  the 3rd floor by the stairs beside 6-327 (west exit)", "Turn right and walk about 10 m",
  "Room 326 is on your right". Choose other stairs in the list or tap them on the map; zoom with
  + / − or see the whole floor. A course room (`6-326`, `M-224`) and the directory's **Map**
  button open it directly. 34 floor photos, 753 rooms and reading areas placed by hand on the photos
  (`data/indoor.js`, made by `tools/indoor/`); rooms the signs do not show say so, and the 9-4xx
  rooms (blurry photo) are marked as placed from the floor below. Works offline once opened.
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
  "You have arrived at …". **On arrival the building's rooms open**: if you were going to a room
  (`6-326`, a course room, or one picked under *Find a room inside*), the panel says "Room 326 is
  on the 3rd floor" (also spoken) and **Way to 326** shows the route inside on the floor map;
  otherwise **Show rooms** opens the room list. The screen stays on while walking. **Preview the walk** plays the
  route at about 8× speed, for demos indoors.
- **Avoid stairs**: a step-free route option (wheelchair, luggage, bike). The route info says
  "No stairs on this route", or that no step-free way exists.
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
- **Time clash warning**: adding a class that overlaps another asks first ("Add anyway"); both
  classes are marked "Time clash" in the week.
- **Week as a grid** (List | Grid): a Mon–Fri timetable with a red line at the current time;
  tap a class to see its room.
- **Share my timetable** as a link or QR code. The timetable is encoded inside the link (nothing
  is uploaded). A friend who opens it can **compare free time** ("12:00–13:30 · both free for
  1 h 30 min") or copy the classes into their own *My classes*.
- **Professor offices** (Courses tab): each professor's card shows the office room with its building
  and floor, a *Show the way to the office* button (opens the room, with the way inside where we
  have the floor photo), and *Call* / *Email* buttons. From the SGCS faculty pages, Dec 2026
  (`data/professors.js`); offices of lecturers are not in the app yet.
- **Build my timetable** (Courses tab): choose your major, year, credits (for example 15 to 18),
  the days you can come and your hours, and tick the courses you already passed. The app suggests
  up to three timetables with no clashes: required courses of your year first, then required
  courses of earlier years you have not taken, foundation courses, then electives; among equal
  choices, fewer days on campus and shorter gaps win. Courses more than one year ahead are left out.
  Classes already in *My classes* can stay in every plan. One tap adds a plan to *My classes*. If
  the credits do not fit your times, it shows the closest plan and says how many credits fit.
  It does not know prerequisites or graduation rules (`src/planner.js`).
- **Free classrooms** (Courses tab): pick a day and time (or *Now*) to see rooms with no ISE/IBT
  class then, and until when they stay free. Based on our two majors' timetable only.
- **Student board** (Board tab): students post housing (flat or roommate), questions, lost &
  found and events; filter by category, search, and report bad posts. Posts are stored in a
  Google Sheet the team owns, through a small Google Apps Script (`tools/board-apps-script.gs`,
  setup in [docs/BOARD_SETUP.md](docs/BOARD_SETUP.md)); the team moderates in the sheet. Posts
  with phone numbers or student IDs are refused. Connected since 2026-12-06 (sheet
  "InhaAssist board"); with the URL removed from `data/board-config.js` it falls back to demo mode.
- **Install as an app / works offline** when opened from the online (https) version.
- **Voice search** (microphone in the search box, Chrome and Edge; Safari support varies):
  say "Where is 6-326?", "six three two six", "building six room three twenty six", "M 224"
  or "take me to the library". The app runs the search, opens the place (and the route inside
  for a room) and answers out loud, e.g. "Room 326 is in Building #6, on the 3rd floor."
  "Room 101" alone means a room in the building on screen. Needs the https version or localhost.
- **Weather on campus in the header** (Open-Meteo, free, no key): temperature and sky now,
  plus one tip for the next 12 hours when it matters: "Rain at 3 pm: take an umbrella",
  "Snow tomorrow at 8 am: dress warm", "Below freezing later: wear a warm coat". The last
  forecast is kept for offline use (marked with its time when older than an hour).
- **Look: campus wayfinding signs.** Every place carries a sign badge with the code students
  use for it (6 for 6호관, 60 for 60주년기념관, M for the M Building, P for parking), on the
  map labels, search results, saved places and the building card. Navy and signal yellow,
  set in Barlow / Barlow Condensed (stored in `assets/fonts`, SIL Open Font License). The
  logo is our own mark (a pin with an "i"), not the university's. The header shows **your
  next class**; one tap opens its room and the route inside.
- **"Now in class" in the header**: during a class the header says "Now in class, until 13:15
  (40 min left)" with the room, instead of the next class.
- **Meet me here**: on a building card or a room's route inside, **Send to a friend** shares a
  link such as `…/#meet=B6/326` with "Meet me at room 326, Building #6 (6호관)." The friend's
  phone opens the building with the room and the route inside already drawn. A building link
  (`#b=B6`) opens the building and its floors.
- **Door signs with a QR code**: a printable A4 sign for each building (sign badge, English and
  Korean name, the floors with rooms, a QR code). Scanning it opens that building in the app,
  so the team can stick one at each entrance. Printing from a local copy warns that the QR
  code would point to this computer and asks for the online version.
- **Assignments and exams** (Schedule tab): add a title, assignment or exam, course and due
  time; the list counts down ("in 3 days", "in 5 h", "Was due 2 h ago") and sends a reminder
  one day and one hour before (with class reminders on). Tick one off when it is done.
- **Attendance**: for each course in *My classes*, add or remove absences. With the usual
  rule that missing more than a quarter of the meetings fails the course, the app shows how
  many are left: "Missed 7 of 32 · 1 more absence allowed", then "Last one allowed" and
  "Over the limit". Choose 14, 15 or 16 weeks for the semester.
- **GPA calculator** (Inha's 4.5 scale: A+ 4.5, A0 4.0 … F 0; P counts for credits only):
  fill in from *My classes* or add rows, then add your earlier credits and GPA to see the
  overall GPA. Stored only on your phone.
- **First-time tour**: three short screens on the first visit (find a room, walk inside,
  your week); skipped when the app is opened from a friend's link. *Settings → Show the tour
  again*.
- **Dark mode and larger text** (gear button in the header): Auto (follows the phone), Light
  or Dark, and Normal or Large text. Saved on the phone and applied before the page draws.
- **Popular places** on the Campus page (Library, Student Center, 60th Anniversary Hall,
  Building 6, M Building) open with one tap; the map is taller until a place is chosen.
- **Accounts (optional): sign in with your Inha Google account** (…@inha.edu), under ⚙. Then
  board posts carry your profile (name, major, country, languages) and up to 3 photos (shrunk
  on the phone to 1280 px before upload); you can edit or delete your own posts, reply to
  others, and report posts (3 reports hide one). **My classes, assignments and exams,
  attendance, saved places and friends' timetables sync** to every phone and laptop you
  sign in on (the newest change wins); grades from the GPA calculator are never synced.
  Before signing in, a notice says what is kept and needs a tick (`privacy.html` has the
  details); **Delete my account** removes the profile, posts, replies, photos and synced data.
  Against spam, each account can add at most 10 posts, 50 replies and 30 photos a day.
  Other Google accounts are refused. Runs on the team's
  free Supabase project: tables and rules in `tools/supabase-schema.sql`, tested with
  `test/db/run.sh`; setup in [docs/ACCOUNTS_SETUP.md](docs/ACCOUNTS_SETUP.md). Without it the
  board keeps using the Google Sheet and nothing else changes.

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

**Live:** https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/ (the repository
is in the organization *InhaAssistSoftwareEngineeringClass*; Pages publishes `main`, so merge
`final-features` into `main` to update it).

Set up once (repository admin): **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: `main`, folder `/ (root)` → Save**. After about a minute the app is at
`https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/`. Open that link on a phone and use
**Share → Add to Home Screen** (iPhone) or **Install app** (Android Chrome).

## Test

Requires Node.js 18+.

```bash
npm test                     # 118 unit tests: search, courses, routes, inside directions, voice, weather, campus life (attendance, deadlines, GPA), accounts and sync, walking guidance, reminders, timetable, board, data
test/db/run.sh -U postgres   # database rules for accounts, on a local PostgreSQL (optional)
npm install                  # once, installs Playwright for the browser test
npx playwright install chromium
npm run e2e                  # acceptance criteria in a phone-sized browser (served from a local server), saves screenshots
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
| `src/timetable.js` | Clashes, grid lanes, free time together, free classrooms, share links |
| `data/professors.js` | Professor offices, phones and emails (SGCS faculty pages, Dec 2026) |
| `src/planner.js` | Build my timetable: course priorities, search for timetables with no clashes inside the chosen days, hours and credits |
| `src/voice.js`, `src/weather.js` | Voice search (spoken words to a search) and the weather tip from the forecast |
| `src/campuslife.js` | Meet-me and building links, attendance limit, deadline countdowns and reminders, GPA (4.5 scale), class in progress |
| `src/cloud.js`, `src/cloud-client.js`, `data/cloud-config.js` | Accounts: Inha-email rule, profiles, replies, photo sizes, sync merge (no DOM); the Supabase connection and an in-browser demo; the project address |
| `tools/supabase-schema.sql`, `test/db/` | Accounts database: tables, row-level security rules, photo bucket; tests of every rule on a local PostgreSQL |
| `assets/logo.svg`, `icons/`, `assets/fonts/` | Our logo and app icons; Barlow fonts (OFL) |
| `src/indoor.js`, `data/indoor.js`, `assets/floors/` | Directions inside: corridor routes on the floor photos, turn-by-turn steps; floor maps and room positions; the cropped sign photos |
| `tools/indoor/` | How the floor maps are made: hand annotations per photo (`ann_*.py`), `build.py`, `grid.py` and `check.py` helpers |
| `src/board.js`, `data/board-config.js` | Student board: post checks, filters; connection URL |
| `tools/board-apps-script.gs` | Board back end (Google Apps Script on the team's Google Sheet) |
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
