# Peer test checklist (Week 14)

Each member checks the **other** member's features on their own phone or laptop, writes what
happened, and the owner fixes problems and asks for a recheck. These results go into
Section 3 of the team report.

- Owner and tester follow the division of work: **Zikrilloh** owns the Campus tab, walking
  routes, live navigation and the student board; **Tuymurod** owns the floor directory,
  courses, free classrooms and the Schedule tab.
- Run the app with `python3 -m http.server 8000` and open http://localhost:8000 (or the GitHub
  Pages link once it is online). Use phone width, or a real phone.
- Write the date, device and browser at the top of your column. "Result" = what you saw.
  Mark **OK**, or **Problem** + what went wrong. One problem case (marked ⚠) is included per area.

Tester for Zikrilloh's features: **Tuymurod** · Date: ______ · Device/browser: ______________

| # | Feature (owner: Zikrilloh) | Steps | Expected | Result |
|---|---|---|---|---|
| Z1 | Search with suggestions | Campus tab, type `anniv` | "60th Anniversary Hall" is suggested; tap it → pin + card | |
| Z2 | ⚠ Unknown building | Search `XYZ99` | "Unrecognized building code", no pin | |
| Z3 | Typo | Search `libary` | "Did you mean Library?" | |
| Z4 | Timetable line | Search `60주년기념관 302` | Building opens, room 302 / floor 3 shown | |
| Z5 | Route between buildings | Open Hi-Tech Center → From: Main Building → Show route | Blue line along walkways, distance and minutes, steps | |
| Z6 | Avoid stairs | Tick "Avoid stairs" | Route redrawn, "No stairs on this route." | |
| Z7 | Preview the walk + voice | Show route → Preview the walk (sound on) | Dot moves, panel shows next turn, voice speaks, ends with "You have arrived" | |
| Z8 | ⚠ Start walking outdoors | On a phone outdoors, Start walking, walk ~100 m, then go off the route | Dot follows you; after going off the route: "Rerouting" | |
| Z9 | Board is shared | Phone A: Board → ＋ New post → Post. Phone B: Board → ↻ | The post shows on phone B and as a row in the "InhaAssist board" sheet; delete the row afterwards | |
| Z10 | ⚠ Board privacy check | New post with `010-1234-5678` in the text | Refused: "Remove phone numbers…" | |
| Z11 | Board post + filter | Post a housing post, then tap "Housing" | Your post is listed under Housing | |

Tester for Tuymurod's features: **Zikrilloh** · Date: ______ · Device/browser: ______________

| # | Feature (owner: Tuymurod) | Steps | Expected | Result |
|---|---|---|---|---|
| T1 | Floor directory | Search `60th Anniversary Hall` → View Directory → filter `302` | Only room 302 and its floor | |
| T2 | ⚠ Building without data | Open Library | Button disabled: "Data unavailable for this building" | |
| T3 | Course search | Courses tab, search `ISE4133` | Software Engineering card: times, room M-224 | |
| T4 | Professor search | Courses tab, search `kabir` | Professor card with their courses | |
| T5 | Free classrooms | Courses → Free classrooms → Wed 14:00 | List of free rooms; 6-326 is not in it | |
| T6 | Add a class by suggestion | Schedule → Add a class → type `operat`, pick it | Day, times, room filled in; "Add all 2 class times" adds both | |
| T7 | ⚠ Time clash | Add a class on Wed 14:00–15:30 | Warning "Time clash with … Operating System"; "Add anyway" adds it; both marked | |
| T8 | Grid view | My week → Grid | Classes in a Mon–Fri grid; tap one → its room on the map | |
| T9 | Reminders | Turn reminders on, choose "Other time…" = 25 | Status says On; after reload it is still 25 | |
| T10 | Share + free time | Share my timetable → open the link on the other member's phone → Compare free time | Common free times listed for each day | |
| T11 | ⚠ Bad share link | Paste `hello` in "Or paste a friend's link" | "That doesn't look like an InhaAssist timetable link." | |
| T12 | Find a room inside | Search `6호관` → Find a room inside → 3F → 326 | Photo of the 3rd-floor sign, line from the stairs beside 6-327, steps end "Room 326 is on your right" | |
| T13 | Inside from a course | Courses → `ISE4133` → Show room (M-224) | M Building floor 2 map with the route to 224 | |
| T14 | ⚠ Room not on the sign | 7호관 → type `302` → Show inside | "…not readable on our photo of the floor's sign." | |
| T15 | Check on site | Stand at the stairs in 6.9호관 3F, follow the steps to a room | You reach the right door; note any wrong turn or wrong room position | |
| T16 | Arrive → rooms | Search `6-326` → From: Main Building → Show route → Preview the walk | On arrival: "Room 326 is on the 3rd floor…", **Way to 326** opens the floor map | |
| T17 | Next class in the header | Add a class (Schedule), then open Campus | Header: "Next class …" with the building sign; tap → building / room opens | |
| T18 | Voice search | Chrome on the https version: tap 🎤, say “Where is six three two six?” | Room 326 opens with the route inside; the phone says “Room 326 is in Building #6, on the 3rd floor…” | |
| T19 | Weather tip | Open the app on a day with rain in the forecast | Header shows the temperature and “Rain at … : take an umbrella”; compare with a weather app | |
| T20 | Meet me here | 6호관 → Find a room inside → 326 → **Send to a friend**; open the link on the other phone | Message "Meet me at room 326, Building #6 (6호관)."; the friend sees room 326 with the route inside | |
| T21 | Door sign (QR) | Online version: building card → **Door sign (QR)** → Print, then scan the QR code with a phone camera | A4 sign with badge, names, floors; the scan opens that building in the app | |
| T22 | ⚠ Door sign from a local copy | Run on localhost → Door sign (QR) | Warning that the QR code points to this computer; use the online version to print | |
| T23 | Assignments and exams | Schedule → add "Report 2", Assignment, your course, due in 3 days | Row says "in 3 days"; tick it → moves to the end as done; with reminders on, an alert one day before | |
| T24 | Attendance | Schedule → Attendance → add absences to a course with 2 meetings a week (16 weeks) | 7 absences: "1 more absence allowed"; 9: "Over the limit" | |
| T25 | GPA (4.5) | Schedule → GPA calculator → Fill from My classes → grades A+ (3 cr), B+ (2 cr) | "This semester: 4.10 (5 credits)."; add 30 earlier credits at 3.5 → Overall 3.59 (35 credits) | |
| T26 | Now in class | During one of your classes, look at the header | "Now in class, until HH:MM (N min left)" with the room | |
| T27 | First-time tour | Open the app in a new private window | Three tour screens; Skip or Done; not shown again after reload; ⚙ → Show the tour again | |
| T28 | Dark mode / larger text | ⚙ → Dark, Large → reload | Dark colours and bigger text stay after reload; every tab readable | |
| T29 | Sign in (Inha only) | ⚙ → Sign in with Inha Google → choose a personal Gmail account | "… is not an Inha account"; still signed out | |
| T30 | Sign in + profile | ⚙ → Sign in with Inha Google → your …@inha.edu account → add name, major, country | Back in the app signed in; your initial on the ⚙ button | |
| T31 | Post with photos | Board → New post → 2 photos from the phone's camera roll → Post | Post shows both photos and your profile line; tap a photo → full size | |
| T32 | Edit / delete | On your post: Edit → change the title, remove a photo → Save; then Delete → Tap again | "edited" shown; then the post is gone. Other members see no Edit/Delete on your post | |
| T33 | Replies | Other member: Replies → write a reply; try one with a phone number | Reply shows with their name; the phone number is refused | |
| T34 | Sync | Add a class and a deadline on the phone, then sign in on the laptop | The class and the deadline appear on the laptop within a few seconds | |
| T35 | Consent before sign-in | ⚙ → look at the Account section signed out | "Sign in with Inha Google" stays grey until the box "I agree that InhaAssist keeps…" is ticked | |
| T36 | Delete my account | Signed in with a test post: ⚙ → Delete my account → tap again | "Your account and everything in it were deleted"; the post is gone from the board; My classes still on the phone | |
| T37 | Grades stay on the phone | Fill the GPA calculator on the phone, sign in on the laptop | Classes and deadlines appear on the laptop; the GPA rows do not | |
| T38 | Daily post limit | (Optional, with a test account) post 11 times in one day | The 11th post shows "Daily limit: up to 10 posts a day. Try again tomorrow." | |

## Problems found and fixes

| Found by | Problem | Fixed by / how | Rechecked by (date) |
|---|---|---|---|
| | | | |
| | | | |
