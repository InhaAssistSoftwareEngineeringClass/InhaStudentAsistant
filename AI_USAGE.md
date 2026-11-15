# AI usage record — Team 10 (InhaAssist)

| When | Tool | What it was used for | What we accepted / changed | How we verified |
|---|---|---|---|---|
| Sep 2026 (M1) | Google Gemini | Product-coach critique of the vision | Accepted: alternative workarounds, 5-building spike. Modified: no 3D indoor plans in V1 | Recorded in M1 Worksheet 3 |
| Sep 2026 (M2) | Google Gemini | Drafting acceptance-criteria format and markdown layout | Team wrote the stories and criteria content from M1 | Reviewed by Tuymurod (M2 review section) |
| Oct 2026 (Midterm) | Claude (Anthropic) | Drafted the prototype code (`src/`, `data/`, `test/`), the README and the first draft of the midterm report | Corrected building names against the official campus maps (Tuymurod); re-checked Building #2 and confirmed Plus Code FM24+47 (Tuymurod); reported map errors on Linux (OpenStreetMap 403, CARTO "API key required", Esri grey "no data") that led to the satellite map, automatic map switching and re-centred labels (Zikrilloh). Positions for all 24 places were collected from Google Maps and checked on campus by the team. | `npm test` (19/19 pass) run on 2026-10-16; Tuymurod repeated S1/S2 by hand on a MacBook (Safari) and an Ubuntu laptop, Zikrilloh on Ubuntu (Firefox and the VS Code preview) |
| Nov 2026 (Final demo) | Claude (Anthropic) | Transcribed the ISE and IBT course tables from the team's portal screenshots and built course/professor search; drafted search suggestions with typo-tolerant matching, the timetable-line search, in-app walking routes (Dijkstra over OpenStreetMap walkways exported by the team, converter tools/osm-to-paths.mjs) and the path-drawing tool, saved/recent places, My classes (with course suggestions that fill in times and rooms), the three-tab layout (Campus / Courses / Schedule), class reminders and calendar export, live walking navigation with voice guidance, offline/installable app and their tests | To be filled in by the team after review | `npm test` (70/70) and the browser test (34/34) run by Claude on 2026-11-15; course rows to be spot-checked by the team against the portal; team to repeat on their own devices |

Rules we follow:
- AI output is never reported as user evidence or test results. Only tests we ran and observations we made are reported.
- Building coordinates and room lists are marked as approximate/sample until checked on campus.
