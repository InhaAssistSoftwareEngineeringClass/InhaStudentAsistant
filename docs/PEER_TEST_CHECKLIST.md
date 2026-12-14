# Peer test checklist (Weeks 14–15)

Each member checks the **other** member's features on their own phone or laptop, writes what
happened, and the owner fixes problems and asks for a recheck. These results go into
Section 3 of the team report. Rows marked ★ are the minimum set for the report.

- Owners follow the division of work in the report: **Zikrilloh** owns search, the map, walking
  routes and live navigation, the student board, timetable sharing, free time and free
  classrooms, and the campus-life extras; **Tuymurod** owns the floor directory and the way
  inside, courses and My classes, reminders, accounts and privacy, Build my timetable,
  professor offices, and the laptop layout and phone home (Popular places).
- Use the live site (https://inhaassistsoftwareengineeringclass.github.io/InhaStudentAsistant/)
  or run `python3 -m http.server 8000` and open http://localhost:8000. Use phone width, or a real phone.
- Write the date, device and browser at the top of your table. "Result" = what you saw.
  Mark **OK**, or **Problem** + what went wrong. Problem cases are marked ⚠.

Tester for Zikrilloh's features: **Tuymurod** · Date: ______ · Device/browser: ______________

| # | Feature (owner: Zikrilloh) | Steps | Expected | Result |
|---|---|---|---|---|
| Z1 ★ | Search with suggestions | Campus tab, type `anniv` | "60th Anniversary Hall" is suggested; tap it → pin + card | |
| Z2 ★ | ⚠ Unknown building | Search `XYZ99` | "Unrecognized building code", no pin | |
| Z3 | Typo | Search `libary` | "Did you mean Library?" | |
| Z4 | Timetable line | Search `60주년기념관 302` | Building opens, room 302 / floor 3 shown | |
| Z5 ★ | Route between buildings | Open Hi-Tech Center → From: Main Building → Show route | Blue line along walkways, distance and minutes, steps | |
| Z6 | Avoid stairs | Tick "Avoid stairs" | Route redrawn, "No stairs on this route." | |
| Z7 | Preview the walk + voice | Show route → Preview the walk (sound on) | Dot moves, panel shows next turn, voice speaks, ends with "You have arrived" | |
| Z8 | ⚠ Start walking outdoors | On a phone outdoors, Start walking, walk ~100 m, then go off the route | Dot follows you; after going off the route: "Rerouting" | |
| Z9 ★ | Board is shared | Phone A: Board → ＋ New post → Post. Phone B: Board → ↻ | The post shows on phone B and as a row in the "InhaAssist board" sheet; delete the row afterwards | |
| Z10 ★ | ⚠ Board privacy check | New post with `010-1234-5678` in the text | Refused: "Remove phone numbers…" | |
| Z11 | Board post + filter | Post a housing post, then tap "Housing" | Your post is listed under Housing | |
| Z12 ★ | ⚠ Board post with no category | Board → ＋ New post, leave the category as it is, write a title and text → Post | The post is listed under **Other**, not Housing | |
| Z13 ★ | ⚠ Time clash | Add a class on Wed 14:00–15:30 | Warning "Time clash with … Operating System"; "Add anyway" adds it; both marked | |
| Z14 | Grid view | My week → Grid | Classes in a Mon–Fri grid; tap one → its room on the map | |
| Z15 ★ | Share + free time | Share my timetable → open the link on the other member's phone → Compare free time | Common free times listed for each day | |
| Z16 | ⚠ Bad share link | Paste `hello` in "Or paste a friend's link" | "That doesn't look like an InhaAssist timetable link." | |
| Z17 | Free classrooms | Courses → Free classrooms → Wed 14:00 | List of free rooms; 6-326 is not in it | |
| Z18 | Next class in the header | Add a class (Schedule), then open Campus | Header: "Next class …" with the building sign; tap → building / room opens | |
| Z19 | Voice search | Chrome on the https version: tap 🎤, say “Where is six three two six?” | Room 326 opens with the route inside; the phone says “Room 326 is in Building #6, on the 3rd floor…” | |
| Z20 | Weather tip | Open the app on a day with rain in the forecast | Header shows the temperature and “Rain at … : take an umbrella”; compare with a weather app | |
| Z21 | Meet me here | 6호관 → Find a room inside → 326 → **Send to a friend**; open the link on the other phone | Message "Meet me at room 326, Building #6 (6호관)."; the friend sees room 326 with the route inside | |
| Z22 | Door sign (QR) | Online version: building card → **Door sign (QR)** → Print, then scan the QR code with a phone camera | A4 sign with badge, names, floors; the scan opens that building in the app | |
| Z23 | ⚠ Door sign from a local copy | Run on localhost → Door sign (QR) | Warning that the QR code points to this computer; use the online version to print | |
| Z24 | Assignments and exams | Schedule → add "Report 2", Assignment, your course, due in 3 days | Row says "in 3 days"; tick it → moves to the end as done; with reminders on, an alert one day before | |
| Z25 | Attendance | Schedule → Attendance → add absences to a course with 2 meetings a week (16 weeks) | 7 absences: "1 more absence allowed"; 9: "Over the limit" | |
| Z26 | GPA (4.5) | Schedule → GPA calculator → Fill from My classes → grades A+ (3 cr), B+ (2 cr) | "This semester: 4.10 (5 credits)."; add 30 earlier credits at 3.5 → Overall 3.59 (35 credits) | |
| Z27 | Now in class | During one of your classes, look at the header | "Now in class, until HH:MM (N min left)" with the room | |
| Z28 | First-time tour | Open the app in a new private window | Three tour screens; Skip or Done; not shown again after reload; ⚙ → Show the tour again | |
| Z29 | Dark mode / larger text | ⚙ → Dark, Large → reload | Dark colours and bigger text stay after reload; every tab readable | |

Tester for Tuymurod's features: **Zikrilloh** · Date: ______ · Device/browser: ______________

| # | Feature (owner: Tuymurod) | Steps | Expected | Result |
|---|---|---|---|---|
| T1 ★ | Floor directory | Search `60th Anniversary Hall` → View Directory → filter `302` | Only room 302 and its floor | |
| T2 ★ | ⚠ Building without data | Search `Bomi Hall` | Button disabled: "Data unavailable for this building" (the Library now has its reading areas) | |
| T3 ★ | Course search | Courses tab, search `ISE4133` | Software Engineering card: times, room M-224 | |
| T4 | Professor search | Courses tab, search `kabir` | Professor card with their courses | |
| T5 | Add a class by suggestion | Schedule → Add a class → type `operat`, pick it | Day, times, room filled in; "Add all 2 class times" adds both | |
| T6 | Reminders | Turn reminders on, choose "Other time…" = 25 | Status says On; after reload it is still 25 | |
| T7 ★ | Find a room inside | Search `6호관` → Find a room inside → 3F → 326 | Photo of the 3rd-floor sign, line from the stairs beside 6-327, steps end "Room 326 is on your right" | |
| T8 | Inside from a course | Courses → `ISE4133` → Show room (M-224) | M Building floor 2 map with the route to 224 | |
| T9 | ⚠ Room not on the sign | 7호관 → type `302` → Show inside | "…not readable on our photo of the floor's sign." | |
| T10 ★ | Check on site | Stand at the stairs in 6.9호관 3F, follow the steps to a room | You reach the right door; note any wrong turn or wrong room position | |
| T11 | Arrive → rooms | Search `6-326` → From: Main Building → Show route → Preview the walk | On arrival: "Room 326 is on the 3rd floor…", **Way to 326** opens the floor map | |
| T12 ★ | Sign in (Inha only) | ⚙ → Sign in with Inha Google → choose a personal Gmail account | "… is not an Inha account"; still signed out | |
| T13 ★ | Sign in + profile | ⚙ → Sign in with Inha Google → your …@inha.edu account → add name, major, country | Back in the app signed in; your initial on the ⚙ button | |
| T14 | Post with photos | Board → New post → 2 photos from the phone's camera roll → Post | Post shows both photos and your profile line; tap a photo → full size | |
| T15 | Edit / delete | On your post: Edit → change the title, remove a photo → Save; then Delete → Tap again | "edited" shown; then the post is gone. Other members see no Edit/Delete on your post | |
| T16 | Replies | Other member: Replies → write a reply; try one with a phone number | Reply shows with their name; the phone number is refused | |
| T17 ★ | Sync | Add a class and a deadline on the phone, then sign in on the laptop | The class and the deadline appear on the laptop within a few seconds | |
| T18 | Consent before sign-in | ⚙ → look at the Account section signed out | "Sign in with Inha Google" stays grey until the box "I agree that InhaAssist keeps…" is ticked | |
| T19 | Delete my account | Signed in with a test post: ⚙ → Delete my account → tap again | "Your account and everything in it were deleted"; the post is gone from the board; My classes still on the phone | |
| T20 | Grades stay on the phone | Fill the GPA calculator on the phone, sign in on the laptop | Classes and deadlines appear on the laptop; the GPA rows do not | |
| T21 | Daily post limit | (Optional, with a test account) post 11 times in one day | The 11th post shows "Daily limit: up to 10 posts a day. Try again tomorrow." | |
| T22 ★ | Build my timetable | Courses → Build my timetable → ISE, Year 2, credits 15 to 18, untick Fri, tick GEB1109 as passed → Suggest timetables | Up to 3 plans, 15–18 credits each, no class on Friday, no GEB1109, no two classes at the same time | |
| T23 | Add a plan | On Plan 1 → Add plan 1 to My classes → Open my week | All courses of the plan are in My week; no clash marks | |
| T24 ★ | ⚠ Too little time | Only Tue, 10:00 to 16:00, credits 15 to 18 → Suggest timetables | "Only N credits fit Tue, 10:00–16:00, not 15" and the closest plan | |
| T25 ★ | Professor office | Courses → search `pirahandeh` | Card shows office 6-708, Building #6 · Floor 7, Call and Email buttons | |
| T26 | The way to the office | On that card → Show the way to the office | Campus tab: Building #6, "Room 708 is on Floor 7", floor map with the way from the stairs | |
| T27 | ⚠ No office listed | Courses → search `Gyutae Kim` | Office "Not listed", no Show the way button, Email still works | |
| T28 ★ | Laptop layout | Open the live site on a laptop (window 1024 px or wider) → switch Campus, Courses, Schedule, Board → search `6-326` | The map stays on the left on every tab, tabs and the next class are in the header; the floor map of 326 opens on the right; no sideways scrolling. Make the window narrow: the phone layout returns | |
| T29 | Popular places | Phone, Campus tab before searching → tap Library under Popular | The map is tall until a place is chosen; Library opens and moves to Recent | |

## Problems found and fixes

| Found by | Problem | Fixed by / how | Rechecked by (date) |
|---|---|---|---|
| Tuymurod (13 Dec, live site) | A board post with no category went to Housing | Zikrilloh: Other is now the default; browser check added | |
| | | | |
| | | | |
