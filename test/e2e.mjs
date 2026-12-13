// End-to-end check in a real (headless) Chromium at phone size.
// Run: npm run e2e   (needs `npm i -D playwright` and `npx playwright install chromium`)
// Writes screenshots to docs/evidence/ and prints PASS/FAIL per acceptance criterion.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import http from "node:http";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Served from a small local server, the way the README runs it. (Opened from a file,
// headless Chromium sometimes loses saved data on reload, which made the checks flaky.)
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".woff2": "font/woff2", ".ics": "text/calendar" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.join(root, rel === "/" ? "index.html" : rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const host = "http://127.0.0.1:" + server.address().port;
const url = host + "/index.html";
// Offline: block everything except the local server (CDN, map tiles, weather, board).
const external = (u) => /^https?:\/\//.test(u) && !u.startsWith(host);
const out = path.join(root, "docs", "evidence");
fs.mkdirSync(out, { recursive: true });

const offline = process.argv.includes("--offline"); // block CDN + tiles to test the fallback map
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
// Phone near the Inha main gate, so "Show my location" has a position to use.
const page = await browser.newPage({
  serviceWorkers: "block", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  geolocation: { latitude: 37.4479, longitude: 126.6536 }, permissions: ["geolocation"]
});
if (offline) await page.route((u) => external(u.href), (r) => r.abort());
const pageErrors = [];
const watchErrors = (p) => p.on("pageerror", (e) => { pageErrors.push(e.message); console.log("PAGE ERROR:", e.message); });
watchErrors(page);
// Tests never write to the team's real board: the main page runs the board in demo mode
// (the "Board (connected)" check uses a fake board on its own page).
await page.addInitScript(() => {
  let b; Object.defineProperty(window, "INHA_BOARD", { configurable: true, get: () => b, set: (v) => { v.url = ""; b = v; } });
});
// Tests never touch the team's real accounts project either: accounts are off unless a check
// turns on the in-browser demo (freshPage({ cloud: true })).
const accountsOff = () => { let c; Object.defineProperty(window, "INHA_CLOUD", { configurable: true, get: () => c, set: (v) => { v.url = ""; c = v; } }); };
await page.addInitScript(accountsOff);
// The welcome tour shows on a first visit; test pages skip it (one check below tests the tour itself).
const skipTour = () => { try { localStorage.setItem("inhaassist.toured", "true"); } catch (e) {} };
await page.addInitScript(skipTour);
// A fresh phone for checks that need their own saved data.
async function freshPage(opts) {
  const p = await browser.newPage({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  watchErrors(p);
  if (!(opts && opts.tour)) await p.addInitScript(skipTour);
  await p.addInitScript(() => { let b; Object.defineProperty(window, "INHA_BOARD", { configurable: true, get: () => b, set: (v) => { v.url = ""; b = v; } }); });
  if (offline) await p.route((u) => external(u.href), (r) => r.abort());
  if (opts && opts.cloud) {
    // Accounts in demo mode: the same rules as the team's Supabase project, inside this browser.
    await p.addInitScript(() => { let c; Object.defineProperty(window, "INHA_CLOUD", { configurable: true, get: () => c, set: (v) => { v.demo = true; c = v; } }); });
  } else await p.addInitScript(accountsOff);
  if (opts && opts.leaflet) {
    // The real map library: exact copies of the CDN files (they must match the integrity
    // hashes in index.html); map tiles stay blocked offline. leaflet: "tampered" serves other bytes.
    const fx = path.join(root, "test", "fixtures", "cdn"), cors = { "Access-Control-Allow-Origin": "*" };
    const js = opts.leaflet === "tampered" ? path.join(root, "node_modules", "leaflet", "dist", "leaflet.js") : path.join(fx, "leaflet-1.9.4.min.js");
    await p.route(/leaflet\.min\.js$/, (r) => r.fulfill({ path: js, contentType: "text/javascript", headers: cors }));
    await p.route(/leaflet\.min\.css$/, (r) => r.fulfill({ path: path.join(fx, "leaflet-1.9.4.min.css"), contentType: "text/css", headers: cors }));
  }
  return p;
}

let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log("PASS", name); }
  catch (e) { failures++; console.log("FAIL", name, "-", e.message); }
}
const expectEq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
async function tab(name) { await page.click(`[data-testid=tabbtn-${name}]`); }
async function search(q) {
  if (!(await page.isVisible("[data-testid=tab-campus]"))) await tab("campus");
  await page.fill("[data-testid=search-input]", q);
  await page.click("[data-testid=search-submit]");
}

await page.goto(url);
const mapKind = await page.evaluate(() => window.__inhaMapKind);
console.log("map:", mapKind);

await check("S1-AC1 '60th Anniversary' pins 60th Anniversary Hall", async () => {
  await search("60th Anniversary");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B60", "pinned building");
  expectEq(await page.textContent("[data-testid=building-name]"), "60th Anniversary Hall", "card title");
  await page.screenshot({ path: path.join(out, "s1-ac1-search-60th.png") });
});

await check("S1-AC1 Korean '60주년기념관' pins the same building", async () => {
  await search("60주년기념관");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B60", "pinned building");
});

await check("S1-AC2 'XYZ99' shows 'Unrecognized building code'", async () => {
  await search("XYZ99");
  const msg = await page.textContent("[data-testid=message]");
  if (!msg.includes("Unrecognized building code")) throw new Error("message was: " + msg);
  expectEq(await page.isHidden("[data-testid=building-card]"), true, "card hidden");
  await page.screenshot({ path: path.join(out, "s1-ac2-unrecognized.png") });
});

await check("S2-AC1 View Directory shows floor-by-floor English list", async () => {
  await search("60th Anniversary");
  await page.click("[data-testid=view-directory]");
  const floors = await page.$$eval("[data-testid=floor-list] > li", (els) => els.map((e) => e.dataset.floor));
  expectEq(floors.join(","), "1,2,3,4,5,6,7,8,9,10,11,12,13,14", "floors");
  await page.screenshot({ path: path.join(out, "s2-ac1-directory.png"), fullPage: true });
});

await check("S2-AC2 filter '302' shows only room 302 on floor 3", async () => {
  await page.fill("[data-testid=room-filter]", "302");
  const rooms = await page.$$eval("[data-testid=floor-list] [data-room]", (els) => els.map((e) => e.dataset.room));
  const floors = await page.$$eval("[data-testid=floor-list] > li", (els) => els.map((e) => e.dataset.floor));
  expectEq(rooms.join(","), "302", "rooms");
  expectEq(floors.join(","), "3", "floors");
  await page.locator("[data-testid=directory]").screenshot({ path: path.join(out, "s2-ac2-filter-302.png") });
});

await check("S2 rule: building without floor data shows disabled button", async () => {
  await search("Bomi Hall");
  expectEq(await page.isDisabled("[data-testid=view-directory]"), true, "disabled");
  expectEq((await page.textContent("[data-testid=view-directory]")).trim(), "Data unavailable for this building", "label");
  await page.screenshot({ path: path.join(out, "s2-rule-no-data.png") });
});

await check("Security: HTML in the search box is shown as text, not executed", async () => {
  await page.evaluate(() => { window.__xss = false; });
  await search('<img src=x onerror="window.__xss=true">');
  await page.waitForTimeout(300);
  expectEq(await page.evaluate(() => window.__xss), false, "script executed");
  expectEq(await page.locator("[data-testid=message] img").count(), 0, "img element injected");
});

// ---------- Suggestions while typing ----------
await check("Suggestions: typing 'lib' lists the Library, tapping it opens the building", async () => {
  await page.fill("[data-testid=search-input]", "");
  await page.type("[data-testid=search-input]", "lib");
  await page.waitForSelector("[data-testid=suggest] .opt", { timeout: 3000 });
  const first = await page.textContent("[data-testid=suggest] .opt .en");
  if (!/Jungseok Memorial Library/.test(first)) throw new Error("first suggestion: " + first);
  await page.screenshot({ path: path.join(out, "f4-suggestions.png") });
  await page.click("[data-testid=suggest] .opt >> nth=0");
  expectEq(await page.textContent("[data-testid=building-name]"), "Jungseok Memorial Library", "opened");
  expectEq(await page.isHidden("[data-testid=suggest]"), true, "list closes");
});

await check("Suggestions: 'dorm' offers both dormitories; arrow keys + Enter choose", async () => {
  await page.fill("[data-testid=search-input]", "dorm");
  await page.waitForSelector("[data-testid=suggest] .opt");
  const names = await page.$$eval("[data-testid=suggest] .opt .en", (els) => els.map((e) => e.textContent));
  expectEq(names.length, 2, "two suggestions");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expectEq(await page.textContent("[data-testid=building-name]"), "2nd / 3rd Dormitory", "second option chosen");
});

await check("Suggestions: a spelling mistake ('anniversery') shows 'Did you mean…' and Search still opens it", async () => {
  await page.fill("[data-testid=search-input]", "anniversery");
  await page.waitForSelector("[data-testid=suggest] .hint");
  const hint = await page.textContent("[data-testid=suggest] .hint");
  if (!/Did you mean/.test(hint)) throw new Error("hint: " + hint);
  await page.screenshot({ path: path.join(out, "f5-did-you-mean.png") });
  await page.click("[data-testid=search-submit]");
  expectEq(await page.textContent("[data-testid=building-name]"), "60th Anniversary Hall", "opened");
  const msg = await page.textContent("[data-testid=message]");
  if (!/closest match/.test(msg)) throw new Error("message: " + msg);
});

await check("Suggestions: a timetable line suggests the room first", async () => {
  await page.fill("[data-testid=search-input]", "60주년기념관 302");
  await page.waitForSelector("[data-testid=suggest] .opt.room");
  const t = await page.textContent("[data-testid=suggest] .opt.room");
  if (!/Room 302 · 60th Anniversary Hall/.test(t) || !/Floor 3/.test(t)) throw new Error("room suggestion: " + t);
  await page.click("[data-testid=suggest] .opt.room");
  const rooms = await page.$$eval("[data-testid=floor-list] [data-room]", (els) => els.map((e) => e.dataset.room));
  expectEq(rooms.join(","), "302", "jumped to room");
});

// ---------- Courses and professors ----------
await check("Course number 'ISE4133' opens the course: time, room in M Building (Continuing Education), map pin", async () => {
  await search("ISE4133");
  expectEq(await page.isVisible("[data-testid=course-card]"), true, "course card");
  expectEq(await page.textContent("[data-testid=course-title]"), "Software Engineering", "title");
  const slots = await page.textContent("[data-testid=course-slots]");
  if (!/Tue 09:00–12:00/.test(slots) || !/Room 224 \(M-224\)/.test(slots)) throw new Error("slots: " + slots);
  expectEq(await page.isVisible("[data-testid=tab-courses]"), true, "opens on the Courses tab");
  expectEq(await page.evaluate(() => location.hash), "#courses", "address shows the tab");
  await page.screenshot({ path: path.join(out, "f6-course-card.png"), fullPage: true });
});

await check("Course card: 'Show room' opens the building at that room; 'Add to My classes' adds it", async () => {
  await page.click("[data-testid=course-slots] .go >> nth=0");
  expectEq(await page.textContent("[data-testid=building-name]"), "Center for Continuing Education", "building");
  expectEq(await page.isVisible("[data-testid=tab-campus]"), true, "switches to the Campus tab");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "CCE", "map pin");
  await tab("courses");
  expectEq(await page.isVisible("[data-testid=course-card]"), true, "course card kept on its tab");
  await page.click("[data-testid=course-add]");
  expectEq((await page.textContent("[data-testid=course-add]")).trim(), "✓ In My classes", "button state");
  const list = await page.textContent("[data-testid=class-list]");
  if (!/ISE4133 Software Engineering/.test(list) || !/M-224/.test(list)) throw new Error("classes: " + list);
});

await check("Professor 'kabir' opens the professor with all his courses", async () => {
  await search("kabir");
  expectEq(await page.textContent("[data-testid=prof-name]"), "KABIR HUMAYUN", "name");
  const n = await page.locator("[data-testid=prof-courses] li").count();
  if (n < 6) throw new Error("courses listed: " + n);
  await page.click("[data-testid=prof-courses] .course-row >> nth=0");
  expectEq(await page.isVisible("[data-testid=course-card]"), true, "course opens from professor");
});

await check("Professor office: card shows office, floor, phone and email; 'Show the way' opens the room inside Building 6", async () => {
  await search("pirahandeh");
  expectEq(await page.textContent("[data-testid=prof-name]"), "MEHDI PIRAHANDEH", "name");
  expectEq(await page.isVisible("[data-testid=prof-office]"), true, "office box");
  expectEq(await page.textContent("[data-testid=po-room]"), "6-708", "office room");
  const where = await page.textContent("[data-testid=po-where]");
  if (!/Floor 7$/.test(where)) throw new Error("where: " + where);
  expectEq(await page.getAttribute("[data-testid=po-call]", "href"), "tel:+82328609045", "phone link");
  expectEq(await page.getAttribute("[data-testid=po-mail]", "href"), "mailto:mehdi@inha.ac.kr", "email link");
  await page.locator("[data-testid=prof-card]").screenshot({ path: path.join(out, "f25-professor-office.png") });
  await page.click("[data-testid=po-show]");
  expectEq(await page.isVisible("[data-testid=tab-campus]"), true, "Campus tab");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B6", "Building 6 pinned");
  const msg = await page.textContent("[data-testid=message]");
  if (!/Room 708 is on Floor 7/.test(msg)) throw new Error("message: " + msg);
  expectEq(await page.isVisible("[data-testid=indoor]"), true, "way inside on the floor photo");
  // A course card names the office next to the professor
  await search("ISE4133");
  const profs = await page.textContent("#course-profs");
  if (!/\(office /.test(profs) && !/정민오/.test(profs)) throw new Error("profs: " + profs);
  // Faculty with no office listed: email only, no way to show
  await search("Gyutae Kim");
  if ((await page.textContent("[data-testid=prof-name]")) !== "Gyutae Kim") await page.click("[data-testid=choices] .course-row >> text=Gyutae Kim");
  expectEq(await page.textContent("[data-testid=po-room]"), "Not listed", "no office");
  expectEq(await page.isHidden("[data-testid=po-show]"), true, "no way to show");
  expectEq(await page.getAttribute("[data-testid=po-mail]", "href"), "mailto:NeuroVolt@inha.ac.kr", "email");
});

await check("New buildings: room 60주년-808 and Victoria Kim's office 5S135C open their floor maps", async () => {
  await search("60주년-808");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B60", "60th Anniversary Hall pinned");
  let msg = await page.textContent("[data-testid=message]");
  if (!/Room 808 is on Floor 8/.test(msg)) throw new Error("message: " + msg);
  expectEq(await page.isVisible("[data-testid=indoor]"), true, "floor map of the 8th floor");
  await page.locator("[data-testid=indoor]").screenshot({ path: path.join(out, "f26-b60-808.png") });
  await search("Victoria Kim");
  if ((await page.textContent("[data-testid=prof-name]")) !== "Victoria Kim") await page.click("[data-testid=choices] .course-row >> text=Victoria Kim");
  expectEq(await page.textContent("[data-testid=po-room]"), "5S135C", "office");
  const where = await page.textContent("[data-testid=po-where]");
  if (!/Building #5, South wing · Floor 1/.test(where)) throw new Error("where: " + where);
  await page.click("[data-testid=po-show]");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B5", "Building 5 pinned");
  msg = await page.textContent("[data-testid=message]");
  if (!/Room S135C is on Floor 1/.test(msg)) throw new Error("message: " + msg);
  expectEq(await page.isVisible("[data-testid=indoor]"), true, "floor map of the South wing");
  await page.locator("[data-testid=indoor]").screenshot({ path: path.join(out, "f27-b5-s135c.png") });
});

await check("Library: floors 1–5 list reading areas; an area opens on the floor map with the way from the stairs", async () => {
  await search("Library");
  await page.click("[data-testid=view-directory]");
  const floors = await page.$$eval("[data-testid=floor-list] > li", (els) => els.map((e) => e.dataset.floor));
  expectEq(floors.join(","), "1,2,3,4,5", "floors");
  const name = await page.textContent("[data-testid=floor-list] li[data-room='3W'] .room-name");
  if (!/Reading area \(west\)/.test(name)) throw new Error("3W: " + name);
  await page.click("[data-testid=floor-list] li[data-room='3W'] button");
  expectEq(await page.isVisible("[data-testid=indoor]"), true, "floor map");
  expectEq((await page.textContent("#indoor-title")).trim(), "Reading area (west)", "title");
  const last = await page.locator("[data-testid=indoor-steps] li").last().textContent();
  if (!/Reading area \(west\) is on your (left|right)|Reading area \(west\) is ahead/.test(last)) throw new Error("last step: " + last);
  await page.locator("[data-testid=indoor]").screenshot({ path: path.join(out, "f28-library-3w.png") });
});

await check("'mehdi' lists both professors; 'software' lists matching courses", async () => {
  await search("mehdi");
  const profs = await page.$$eval("[data-testid=choices] .t", (els) => els.map((e) => e.textContent));
  expectEq(profs.sort().join(","), "MEHDI PIRAHANDEH,MEHDI SHAMOHAMMADI", "professors");
  await search("software");
  const courses = await page.$$eval("[data-testid=choices] .t", (els) => els.map((e) => e.textContent));
  if (!courses.includes("Software Engineering") || !courses.includes("Software Programming")) throw new Error("courses: " + courses);
});

await check("Suggestions show courses and professors while typing ('softw', 'IGS193')", async () => {
  await page.fill("[data-testid=search-input]", "");
  await page.type("[data-testid=search-input]", "softw");
  await page.waitForSelector("[data-testid=suggest] .opt.course");
  await page.screenshot({ path: path.join(out, "f7-course-suggestions.png") });
  await page.fill("[data-testid=search-input]", "IGS193");
  await page.waitForSelector("[data-testid=suggest] .opt.course");
  const first = await page.textContent("[data-testid=suggest] .opt >> nth=0");
  if (!/IGS193/.test(first)) throw new Error("first: " + first);
  await page.keyboard.press("Escape");
});

await check("Courses panel: IBT Year 1 list, tap a course to open it", async () => {
  await tab("courses");
  await page.fill("[data-testid=course-search]", "");
  await page.dispatchEvent("[data-testid=course-search]", "input");
  await page.selectOption("[data-testid=cf-major]", "IBT");
  await page.click("#cf-years button[data-year='1']");
  const titles = await page.$$eval("[data-testid=course-list] .course-row .t", (els) => els.map((e) => e.textContent));
  if (!titles.includes("Business Software Applications") || titles.includes("Software Engineering")) throw new Error("titles: " + titles);
  await page.locator("[data-testid=courses-panel]").screenshot({ path: path.join(out, "f8-course-list.png") });
  await page.click("[data-testid=course-list] .course-row >> nth=0");
  expectEq(await page.isVisible("[data-testid=course-card]"), true, "course opens");
});

// ---------- Final-demo features ----------
await check("Schedule line '60주년기념관 302' opens the building at Room 302, Floor 3", async () => {
  await search("60주년기념관 302");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B60", "pinned building");
  expectEq(await page.isVisible("[data-testid=directory]"), true, "directory open");
  const rooms = await page.$$eval("[data-testid=floor-list] [data-room]", (els) => els.map((e) => e.dataset.room));
  expectEq(rooms.join(","), "302", "rooms shown");
  const msg = await page.textContent("[data-testid=message]");
  if (!msg.includes("Floor 3")) throw new Error("message was: " + msg);
  await page.screenshot({ path: path.join(out, "f1-schedule-line.png") });
});

await check("Schedule line '2남301' finds Building #2 and says to look on Floor 3", async () => {
  await search("2남301");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B2", "pinned building");
  const msg = await page.textContent("[data-testid=message]");
  if (!/Floor 3/.test(msg)) throw new Error("message was: " + msg);
});

await check("Inside: pick floor 3 and room 326 in 6호관 → the 3rd-floor sign with the route, steps say turn right, room on the right", async () => {
  await search("6호관");
  if (!(await page.isVisible("[data-testid=inside]"))) throw new Error("room picker not shown");
  await page.click("[data-testid=inside-floors] [data-floor='3']");
  await page.click("[data-testid=inside-rooms] [data-room='326']");
  await page.waitForSelector("[data-testid=indoor]", { state: "visible" });
  expectEq(await page.textContent("[data-testid=indoor-title]"), "Room 326", "title");
  expectEq(await page.getAttribute("#indoor-img", "src"), "assets/floors/B6-B9-3F.jpg", "floor photo");
  if (!(await page.$("[data-testid=indoor-svg] .rt-line"))) throw new Error("no route line drawn");
  const steps = await page.$$eval("[data-testid=indoor-steps] li", (els) => els.map((e) => e.textContent));
  if (!/stairs beside 6-327/.test(steps[0])) throw new Error("start: " + steps[0]);
  if (!steps.some((x) => /^Turn right/.test(x))) throw new Error("steps: " + steps.join(" | "));
  expectEq(steps[steps.length - 1], "Room 326 is on your right.", "last step");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, "inside-6-326.png") });
});

await check("Inside: choosing other stairs (on the map or in the list) redraws the route from there", async () => {
  await page.selectOption("[data-testid=indoor-from]", "sNW");
  const first = await page.textContent("[data-testid=indoor-steps] li");
  if (!/6-329 corner/.test(first)) throw new Error("start was: " + first);
  await page.click("[data-testid=indoor-svg] [data-exit='sSW']");
  expectEq(await page.inputValue("[data-testid=indoor-from]"), "sSW", "start after tapping the map");
});

await check("Inside: typing a room; unknown and unreadable rooms get a clear message", async () => {
  await search("7호관");
  await page.fill("[data-testid=inside-room]", "302");
  await page.click("[data-testid=inside-go]");
  if (!/not readable on our photo/.test(await page.textContent("[data-testid=inside-msg]"))) throw new Error("302 message");
  await page.fill("[data-testid=inside-room]", "999");
  await page.click("[data-testid=inside-go]");
  if (!/not on our floor maps/.test(await page.textContent("[data-testid=inside-msg]"))) throw new Error("999 message");
  await page.fill("[data-testid=inside-room]", "432a");
  await page.click("[data-testid=inside-go]");
  if (!/Room 432A/.test(await page.textContent("[data-testid=indoor-title]"))) throw new Error("432A title");
});

await check("Inside: avoid stairs uses the lift on 7호관 6F; buildings without floor maps have no room picker", async () => {
  await search("7호관");
  await page.check("[data-testid=avoid-stairs]");
  await page.fill("[data-testid=inside-room]", "601G");
  await page.click("[data-testid=inside-go]");
  if (!/^🛗/.test((await page.textContent("[data-testid=indoor-from] option:checked")).trim())) throw new Error("not the lift");
  if (!/Take the lift to the 6th floor/.test(await page.textContent("[data-testid=indoor-steps] li"))) throw new Error("lift step");
  await page.uncheck("[data-testid=avoid-stairs]");
  await search("Bomi Hall");
  expectEq(await page.isHidden("[data-testid=inside]"), true, "no picker for Bomi Hall (Building 4)");
  expectEq(await page.isHidden("[data-testid=indoor]"), true, "inside view closed");
});

await check("Inside: a course room ('9-203') and the directory's Map button open the floor map", async () => {
  await search("9-203");
  await page.waitForSelector("[data-testid=indoor]", { state: "visible" });
  expectEq(await page.textContent("[data-testid=indoor-title]"), "Room 203", "title from the room code");
  if (!/Building #9 · Floor 2/i.test(await page.textContent("#indoor-kicker"))) throw new Error("kicker");
  await search("M Building");
  await page.click("[data-testid=view-directory]");
  await page.click("[data-testid=floor-list] [data-inside-room='322']");
  if (!/Room 322/.test(await page.textContent("[data-testid=indoor-title]"))) throw new Error("directory → 322");
});

await check("Walk there: Kakao and Google links point to the building", async () => {
  await search("Hi-Tech Center");
  const kakao = await page.getAttribute("[data-testid=go-kakao]", "href");
  const google = await page.getAttribute("[data-testid=go-google]", "href");
  if (!kakao.startsWith("https://map.kakao.com/link/to/")) throw new Error("kakao " + kakao);
  if (!google.includes("travelmode=walking")) throw new Error("google " + google);
});

await check("Route from my location: drawn in the app along the mapped walkways", async () => {
  await page.selectOption("[data-testid=route-from]", "me");
  await page.click("[data-testid=show-route]");
  await page.waitForFunction(() => /min/.test(document.querySelector("[data-testid=route-info]").textContent), null, { timeout: 5000 });
  const info = await page.textContent("[data-testid=route-info]");
  expectEq(await page.getAttribute("[data-testid=map]", "data-route"), "paths", "route kind");
  if (!/along walkways and streets/.test(info)) throw new Error("info: " + info);
  expectEq(await page.getAttribute("[data-testid=map]", "data-me"), "on", "start is my location");
  expectEq(await page.isVisible("[data-testid=route-credit]"), true, "OpenStreetMap credit shown");
  const steps = await page.$$eval("[data-testid=route-steps] li", (els) => els.map((e) => e.textContent));
  if (!steps.length || !/Arrive at Inha Hi-Tech Center/.test(steps[steps.length - 1])) throw new Error("steps: " + steps);
});
await check("Route from another building follows the campus paths", async () => {
  await page.selectOption("[data-testid=route-from]", "MAIN");
  await page.click("[data-testid=show-route]");
  expectEq(await page.getAttribute("[data-testid=map]", "data-route"), "paths", "route kind");
  const info = await page.textContent("[data-testid=route-info]");
  if (!/^\d+ m · about \d+ min walk along walkways and streets\.$/.test(info)) throw new Error("info: " + info);
  const steps = await page.$$eval("[data-testid=route-steps] li", (els) => els.map((e) => e.textContent));
  if (!/^From Main Building, head (north|east|south|west)/.test(steps[0]) || steps.length < 3) throw new Error("steps: " + steps.join(" / "));
  await page.locator("[data-testid=building-card]").screenshot({ path: path.join(out, "f2-walk-there.png") });
});

await check("Avoid stairs: option re-draws the route and says it is step-free; remembered", async () => {
  await page.check("[data-testid=avoid-stairs]");
  await page.waitForFunction(() => /No stairs on this route\./.test(document.querySelector("[data-testid=route-info]").textContent));
  expectEq(await page.getAttribute("[data-testid=map]", "data-route"), "paths", "route kind");
  expectEq(await page.evaluate(() => localStorage.getItem("inhaassist.avoidStairs")), "true", "saved");
  await page.uncheck("[data-testid=avoid-stairs]");
});

await check("Preview the walk: live guidance with turn, distance left, voice text and arrival", async () => {
  await page.evaluate(() => { window.__inhaDemoMs = 40; });
  await page.selectOption("[data-testid=route-from]", "MAIN");
  await page.click("[data-testid=show-route]");
  expectEq(await page.isVisible("[data-testid=walk-actions]"), true, "walk buttons");
  await page.click("[data-testid=walk-demo]");
  expectEq(await page.isVisible("[data-testid=nav]"), true, "guidance panel");
  await page.waitForFunction(() => /min · arrive \d\d:\d\d/.test(document.querySelector("[data-testid=nav-left]").textContent));
  const now = await page.textContent("[data-testid=nav-now]");
  if (!/^Head (north|east|south|west)/.test(now)) throw new Error("now: " + now);
  await page.evaluate(() => document.getElementById("map-wrap").scrollIntoView());
  await page.screenshot({ path: path.join(out, "f12-walking.png") });
  await page.waitForFunction(() => /You have arrived/.test(document.querySelector("[data-testid=nav-dist]").textContent), null, { timeout: 15000 });
  const spoken = await page.evaluate(() => window.__inhaNav.spoken);
  if (!/^Preview of the walk/.test(spoken[0]) || !spoken.some((t) => /^Head .* for \d+ meters/.test(t)) ||
      spoken[spoken.length - 1] !== "You have arrived at Inha Hi-Tech Center.") throw new Error("spoken: " + spoken.join(" | "));
  await page.evaluate(() => document.getElementById("map-wrap").scrollIntoView());
  await page.screenshot({ path: path.join(out, "f13-arrived.png") });
  await page.click("[data-testid=nav-stop]");
  expectEq(await page.isHidden("[data-testid=nav]"), true, "panel closes");
});

await check("Start walking: follows the phone's GPS along the route, reroutes when off it, arrives", async () => {
  await page.context().setGeolocation({ latitude: 37.4479, longitude: 126.6536 });
  await page.click("[data-testid=walk-start]");
  await page.waitForSelector("[data-testid=nav]:not([hidden])");
  await page.waitForFunction(() => window.__inhaNav && window.__inhaNav.lastG);
  const route = await page.evaluate(() => window.__inhaNav.route.points);
  const left0 = await page.textContent("[data-testid=nav-left]");
  // walk to the middle of the route
  const mid = route[Math.floor(route.length / 2)];
  await page.context().setGeolocation({ latitude: mid[0], longitude: mid[1] });
  await page.waitForFunction((l0) => document.querySelector("[data-testid=nav-left]").textContent !== l0, left0, { timeout: 5000 });
  // two fixes 120 m off the route -> a new route from there
  await page.context().setGeolocation({ latitude: mid[0] - 0.0011, longitude: mid[1] });
  await page.waitForTimeout(300);
  await page.context().setGeolocation({ latitude: mid[0] - 0.00111, longitude: mid[1] + 0.00001 });
  await page.waitForFunction(() => window.__inhaNav.spoken.includes("Rerouting."), null, { timeout: 5000 });
  // reach the building
  const end = route[route.length - 1];
  await page.context().setGeolocation({ latitude: end[0], longitude: end[1] });
  await page.waitForFunction(() => /You have arrived/.test(document.querySelector("[data-testid=nav-dist]").textContent), null, { timeout: 5000 });
  await page.click("[data-testid=nav-stop]");
  await page.context().setGeolocation({ latitude: 37.4479, longitude: 126.6536 });
});

await check("Save a place: star stays after reloading the page", async () => {
  await page.click("[data-testid=save-btn]");
  expectEq((await page.textContent("[data-testid=save-btn]")).trim(), "★ Saved", "star label");
  await page.reload();
  expectEq(await page.isVisible("[data-testid=quick]"), true, "saved row visible after reload");
  const chips = await page.$$eval("#saved-chips .chip", (els) => els.map((e) => e.dataset.id));
  if (!chips.includes("HT")) throw new Error("saved chips: " + chips);
  await page.click("#saved-chips .chip[data-id=HT]");
  expectEq(await page.textContent("[data-testid=building-name]"), "Inha Hi-Tech Center", "chip opens building");
});

await check("Arriving after a walk to room 6-326: the way inside opens and the room list is shown", async () => {
  await page.evaluate(() => { window.__inhaDemoMs = 40; });
  await search("6-326");
  await page.selectOption("[data-testid=route-from]", "MAIN");
  await page.click("[data-testid=show-route]");
  await page.click("[data-testid=walk-demo]");
  await page.waitForFunction(() => /You have arrived/.test(document.querySelector("[data-testid=nav-dist]").textContent), null, { timeout: 20000 });
  const then = await page.textContent("[data-testid=nav-then]");
  if (!/Room 326 is on the 3rd floor/.test(then)) throw new Error("panel: " + then);
  expectEq(await page.textContent("[data-testid=nav-rooms]"), "Way to 326", "button");
  const spoken = await page.evaluate(() => window.__inhaNav.spoken);
  if (!/You have arrived at Building #6\. Room 326 is on the 3rd floor\./.test(spoken[spoken.length - 1])) throw new Error("spoken: " + spoken[spoken.length - 1]);
  expectEq(await page.isVisible("[data-testid=indoor]"), true, "inside view");
  expectEq(await page.isVisible("[data-testid=directory]"), true, "room list");
  await page.screenshot({ path: path.join(out, "f17-arrived-room.png") });
  await page.click("[data-testid=nav-rooms]");
  expectEq(await page.isHidden("[data-testid=nav]"), true, "walk ended");
  expectEq(await page.textContent("[data-testid=indoor-title]"), "Room 326", "inside title");
});

await check("Arriving at a building without a chosen room lists its rooms", async () => {
  await search("Student Center");
  await page.selectOption("[data-testid=route-from]", "MAIN");
  await page.click("[data-testid=show-route]");
  await page.click("[data-testid=walk-demo]");
  await page.waitForFunction(() => /You have arrived/.test(document.querySelector("[data-testid=nav-dist]").textContent), null, { timeout: 20000 });
  expectEq(await page.textContent("[data-testid=nav-then]"), "The rooms of this building are listed below.", "panel");
  expectEq(await page.textContent("[data-testid=nav-rooms]"), "Show rooms", "button");
  expectEq(await page.isVisible("[data-testid=directory]"), true, "room list");
  await page.click("[data-testid=nav-stop]");
});

let classesBefore = 0;
await check("My classes: add a class, see it listed and as the next class", async () => {
  await tab("schedule");
  if (!(await page.isVisible("#class-form"))) await page.click("#classes-panel summary");
  classesBefore = await page.locator("[data-testid=class-list] li.cls").count();
  await page.fill("#c-name", "Software Engineering");
  await page.selectOption("#c-day", "1");
  await page.fill("#c-start", "10:30");
  await page.fill("#c-end", "11:45");
  await page.fill("#c-place", "60주년기념관 302");
  await page.click("#class-form button[type=submit]");
  expectEq(await page.locator("[data-testid=class-list] li.cls").count(), classesBefore + 1, "classes listed");
  expectEq(await page.isVisible("[data-testid=next-class]"), true, "next class banner");
  const banner = await page.textContent("[data-testid=next-class]");
  if (!/Software Engineering/.test(banner)) throw new Error("banner: " + banner);
  await page.screenshot({ path: path.join(out, "f3-my-classes.png"), fullPage: true });
  await page.click("[data-testid=next-class-go]");
  expectEq(await page.isVisible("[data-testid=tab-campus]"), true, "opens the Campus tab");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B60", "banner opens class room");
  await tab("schedule");
});

await check("Header: the next class shows on the other tabs and one tap opens its room", async () => {
  await tab("courses");
  expectEq(await page.isVisible("[data-testid=hdr-next]"), true, "header button on Courses");
  // Which class is next depends on the time of day the test runs, so compare with the saved classes.
  const txt = (await page.textContent("[data-testid=hdr-next]")).trim();
  const name = await page.textContent("#nc-name");
  const names = await page.evaluate(() => JSON.parse(localStorage.getItem("inhaassist.classes") || "[]").map((c) => c.name));
  if (!/^Next class/.test(txt) || names.indexOf(name) < 0) throw new Error("header: " + txt);
  await page.click("[data-testid=hdr-next]");
  expectEq(await page.isVisible("[data-testid=tab-campus]"), true, "opens the Campus tab");
  expectEq(await page.isVisible("[data-testid=building-card]"), true, "opens the class building");
  if (!(await page.textContent("#building-sign")).trim()) throw new Error("no sign badge");
  await tab("schedule");
  expectEq(await page.isHidden("[data-testid=hdr-next]"), true, "hidden on Schedule (its own card is there)");
});

await check("My classes: an unknown room is refused with a clear message", async () => {
  await page.fill("#c-name", "Mystery");
  await page.fill("#c-place", "XYZ 999");
  await page.click("#class-form button[type=submit]");
  expectEq(await page.isVisible("#class-error"), true, "error shown");
  expectEq(await page.locator("[data-testid=class-list] li.cls").count(), classesBefore + 1, "nothing added");
});

await check("My classes: typing 'operat' suggests the course; choosing it fills times and room, adds both meetings", async () => {
  const before = await page.locator("[data-testid=class-list] li.cls").count();
  await page.fill("#c-name", "");
  await page.click("#c-name");
  await page.keyboard.type("operat");
  expectEq(await page.isVisible("[data-testid=c-suggest]"), true, "course suggestions shown");
  const first = await page.textContent("#c-suggest .opt");
  if (!/Operating System/.test(first)) throw new Error("first suggestion: " + first);
  await page.click("#c-suggest .opt");
  expectEq(await page.inputValue("#c-name"), "ISE3137 Operating System", "course name filled");
  expectEq(await page.inputValue("#c-day"), "3", "day filled (Wed)");
  expectEq(await page.inputValue("#c-start"), "13:30", "start filled");
  expectEq(await page.inputValue("#c-end"), "15:00", "end filled");
  expectEq(await page.inputValue("#c-place"), "6-326", "room filled");
  const picked = await page.textContent("[data-testid=c-picked]");
  if (!/Wed 13:30/.test(picked) || !/Fri 13:30/.test(picked)) throw new Error("picked box: " + picked);
  expectEq((await page.textContent("[data-testid=class-submit]")).trim(), "Add all 2 class times", "button label");
  await page.screenshot({ path: path.join(out, "f9-class-autofill.png"), fullPage: false });
  await page.click("[data-testid=class-submit]");
  expectEq(await page.locator("[data-testid=class-list] li.cls").count(), before + 2, "both meetings added");
  expectEq(await page.isVisible("[data-testid=class-ok]"), true, "confirmation shown");
  expectEq(await page.inputValue("#c-name"), "", "form cleared");
  // Keyboard: arrow down + Enter picks; changing the room by hand makes it a single class again
  await page.click("#c-name");
  await page.keyboard.type("data struc");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expectEq(await page.inputValue("#c-place"), "60주년-808", "room filled by keyboard");
  await page.fill("#c-place", "60주년기념관 809");
  await page.dispatchEvent("#c-place", "change");
  expectEq(await page.isVisible("[data-testid=c-picked]"), false, "manual edit drops the course times");
  expectEq((await page.textContent("[data-testid=class-submit]")).trim(), "Add class", "button back to single");
  await page.fill("#c-name", "");
  await page.fill("#c-place", "");
});

// ---------- Tabs, course search, reminders ----------
await check("Tabs: Campus / Courses / Schedule switch pages, and the address opens a tab", async () => {
  await tab("courses");
  expectEq(await page.isVisible("[data-testid=tab-courses]"), true, "courses page");
  expectEq(await page.isHidden("[data-testid=tab-campus]"), true, "campus page hidden");
  expectEq(await page.getAttribute("[data-testid=tabbtn-courses]", "aria-current"), "page", "tab marked");
  await page.goto(url + "#schedule");
  expectEq(await page.isVisible("[data-testid=tab-schedule]"), true, "#schedule opens Schedule");
  expectEq(await page.textContent("#page-tag"), "Your classes and reminders", "header tag");
});

await check("Courses tab: search finds professors and courses as you type", async () => {
  await tab("courses");
  await page.fill("[data-testid=course-search]", "kabir");
  await page.dispatchEvent("[data-testid=course-search]", "input");
  expectEq(await page.isVisible("[data-testid=course-results]"), true, "results shown");
  expectEq(await page.isHidden("[data-testid=courses-panel]"), true, "full list hidden while searching");
  const rows = await page.$$eval("#course-result-list .course-row .t", (els) => els.map((e) => e.textContent));
  if (rows[0] !== "KABIR HUMAYUN" || rows.length < 4) throw new Error("rows: " + rows);
  await page.click("#course-result-list .course-row >> nth=1");
  expectEq(await page.isVisible("[data-testid=course-card]"), true, "course opens");
  await page.fill("[data-testid=course-search]", "");
  await page.dispatchEvent("[data-testid=course-search]", "input");
  expectEq(await page.isVisible("[data-testid=courses-panel]"), true, "full list back");
});

await check("Reminders: off by default; turning on shows the status; time is 20 min and can be changed", async () => {
  await tab("schedule");
  expectEq(await page.isChecked("[data-testid=rem-on]"), false, "off by default");
  expectEq(await page.inputValue("[data-testid=rem-lead]"), "20", "default 20 min");
  await page.click(".switch .track");
  expectEq(await page.isChecked("[data-testid=rem-on]"), true, "switched on");
  const st = await page.textContent("[data-testid=rem-status]");
  if (!/^On/.test(st)) throw new Error("status: " + st);
  await page.selectOption("[data-testid=rem-lead]", "custom");
  expectEq(await page.isVisible("[data-testid=rem-custom]"), true, "custom box");
  await page.fill("[data-testid=rem-custom]", "25");
  await page.click("[data-testid=rem-custom-save]");
  expectEq(await page.inputValue("[data-testid=rem-lead]"), "custom", "custom chosen");
  await page.reload();
  expectEq(await page.isChecked("[data-testid=rem-on]"), true, "stays on after reload");
  expectEq(await page.inputValue("[data-testid=rem-custom]"), "25", "custom time kept");
  await page.selectOption("[data-testid=rem-lead]", "20");
  expectEq(await page.isHidden("[data-testid=rem-custom]"), true, "custom box closes");
});

await check("Reminders: a class starting in 10 minutes shows a reminder", async () => {
  const [day, hhmm, end] = await page.evaluate(() => {
    const d = new Date(Date.now() + 10 * 60000 + 30000), e = new Date(d.getTime() + 75 * 60000);
    const f = (x) => String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0");
    return [String(d.getDay()), f(d), f(e)];
  });
  if (end <= hhmm) return; // too close to midnight for this check
  if (!(await page.isVisible("#class-form"))) await page.click("#classes-panel summary");
  await page.fill("#c-name", "Reminder Test");
  await page.selectOption("#c-day", day);
  await page.fill("#c-start", hhmm);
  await page.fill("#c-end", end);
  await page.fill("#c-place", "Library");
  await page.click("[data-testid=class-submit]");
  if ((await page.textContent("[data-testid=class-submit]")).trim() === "Add anyway") await page.click("[data-testid=class-submit]");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForSelector("[data-testid=toast]:not([hidden])", { timeout: 3000 });
  const t = await page.textContent("[data-testid=toast]");
  if (!/Reminder Test in 1[01] min/.test(t)) throw new Error("toast: " + t);
  await page.screenshot({ path: path.join(out, "f11-reminder.png") });
  await page.click("#toast-go");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "LIB", "reminder opens the room");
  // shown once only
  await tab("schedule");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  expectEq(await page.isHidden("[data-testid=toast]"), true, "not repeated");
});

await check("Reminders: test button and calendar file with alarms", async () => {
  await page.click("[data-testid=rem-test]");
  expectEq(await page.isVisible("[data-testid=toast]"), true, "test reminder shown");
  await page.click("#toast-close");
  await page.click("[data-testid=rem-ics]");
  const ics = await page.evaluate(() => window.__inhaICS || "");
  if (!/BEGIN:VEVENT/.test(ics) || !/TRIGGER:-PT20M/.test(ics) || !/RRULE:FREQ=WEEKLY/.test(ics)) throw new Error("ics: " + ics.slice(0, 200));
  await page.screenshot({ path: path.join(out, "f10-schedule.png"), fullPage: true });
});

await check("Clash warning: a class at the same time as another asks first; 'Add anyway' adds it and marks both", async () => {
  await tab("schedule");
  if (!(await page.isVisible("#class-form"))) await page.click("#classes-panel summary");
  const before = await page.locator("[data-testid=class-list] li.cls").count();
  await page.fill("#c-name", "Clash Test");
  await page.selectOption("#c-day", "3");
  await page.fill("#c-start", "14:00");
  await page.fill("#c-end", "15:30");
  await page.fill("#c-place", "Library");
  await page.click("[data-testid=class-submit]");
  const warn = await page.textContent("#class-error");
  if (!/Time clash with ISE3137 Operating System \(Wed 13:30–15:00\)/.test(warn)) throw new Error("warning: " + warn);
  expectEq(await page.locator("[data-testid=class-list] li.cls").count(), before, "not added yet");
  expectEq((await page.textContent("[data-testid=class-submit]")).trim(), "Add anyway", "button");
  await page.click("[data-testid=class-submit]");
  expectEq(await page.locator("[data-testid=class-list] li.cls").count(), before + 1, "added after confirming");
  expectEq(await page.locator("[data-testid=class-list] .clash-tag").count() >= 2, true, "both classes marked");
});

await check("Grid view: the week as a timetable grid; tapping a class opens its room", async () => {
  await page.click("[data-testid=view-grid]");
  expectEq(await page.isVisible("[data-testid=week-grid]"), true, "grid shown");
  expectEq(await page.isHidden("[data-testid=class-list]"), true, "list hidden");
  const n = await page.locator("#week-grid .wg-cls").count();
  expectEq(n, await page.locator("[data-testid=class-list] li.cls").count(), "one block per class");
  expectEq(await page.locator("#week-grid .wg-cls.clash").count() >= 2, true, "clashes in red");
  await page.locator("[data-testid=timetable]").screenshot({ path: path.join(out, "f15-grid.png") });
  await page.click("#week-grid .wg-cls >> text=Operating System >> nth=0");
  expectEq(await page.getAttribute("[data-testid=map]", "data-pinned"), "B6", "room of the class");
  await tab("schedule");
  await page.click("[data-testid=view-list]");
});

await check("Share timetable: link opens on another phone; compare free time with a friend", async () => {
  await page.click("[data-testid=share-btn]");
  const link = await page.inputValue("[data-testid=share-link]");
  if (!/#t=[A-Za-z0-9_-]{20,}$/.test(link)) throw new Error("link: " + link);
  const p2 = await browser.newPage({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p2.addInitScript(accountsOff);
  await p2.addInitScript(skipTour);
  if (offline) await p2.route((u) => external(u.href), (r) => r.abort());
  await p2.goto(url);
  await p2.evaluate(() => { localStorage.clear(); localStorage.setItem("inhaassist.classes", JSON.stringify([
    { id: 1, name: "Marketing", day: 3, start: "09:00", end: "12:00", place: "Library" }])); });
  await p2.goto("about:blank");
  await p2.goto(link);
  expectEq(await p2.isVisible("[data-testid=import-card]"), true, "import card on the friend's phone");
  await p2.fill("[data-testid=import-name]", "Tuymurod");
  await p2.click("[data-testid=import-friend]");
  expectEq(await p2.textContent("#friend-chips .chip.on"), "Tuymurod", "friend saved");
  await p2.click("#free-days >> text=Wed");
  const free = await p2.$$eval("#free-list li", (els) => els.map((e) => e.textContent));
  if (!free.some((t) => /^12:00–13:30 · both free for 1 h 30 min$/.test(t))) throw new Error("free: " + free.join(" | "));
  await p2.screenshot({ path: path.join(out, "f16-free-time.png"), fullPage: true });
  await p2.close();
  await page.click("[data-testid=share-btn]");
});

await check("Free classrooms: Wednesday 14:00 lists free rooms, not 6-326 (Operating System)", async () => {
  await tab("courses");
  await page.click("#free-rooms summary");
  await page.selectOption("[data-testid=fr-day]", "3");
  await page.fill("[data-testid=fr-time]", "14:00");
  await page.dispatchEvent("[data-testid=fr-time]", "change");
  const rows = await page.$$eval("#fr-list .course-row .t", (els) => els.map((e) => e.textContent));
  if (rows.length < 5 || rows.some((t) => /^6-326 /.test(t))) throw new Error("rows: " + rows.join(" | "));
  await page.click("#fr-list .course-row >> nth=0");
  expectEq(await page.isVisible("[data-testid=tab-campus]"), true, "opens the room on the map");
});

await check("Build my timetable: Year 2 ISE, 15–18 credits, Mon–Thu 9–18, one passed course; plans with no clashes; add one", async () => {
  const p = await freshPage();
  await p.goto(url);
  await p.click("[data-testid=tabbtn-courses]");
  await p.click("#planner > summary");
  await p.selectOption("[data-testid=pl-major]", "ISE");
  await p.selectOption("[data-testid=pl-year]", "2");
  await p.selectOption("[data-testid=pl-min]", "15");
  await p.selectOption("[data-testid=pl-max]", "18");
  await p.click("#pl-days >> text=Fri");                       // no classes on Friday
  expectEq(await p.getAttribute("#pl-days >> text=Fri", "aria-pressed"), "false", "Friday off");
  await p.click("#pl-taken-box > summary");
  await p.check("#pl-taken input[value=GEB1109]");             // English Communication already passed
  expectEq((await p.textContent("#pl-taken-count")).trim(), "(1 ticked)", "taken count");
  await p.click("[data-testid=pl-go]");
  const msg = await p.textContent("[data-testid=pl-msg]");
  if (!/^\d timetables? with no clashes/.test(msg) || !/Left out: 1 you passed/.test(msg)) throw new Error("msg: " + msg);
  const plans = p.locator("[data-testid=pl-plan]");
  const n = await plans.count();
  if (n < 1 || n > 3) throw new Error("plans: " + n);
  const first = await plans.nth(0).textContent();
  if (/GEB1109/.test(first)) throw new Error("passed course suggested");
  if (/\bFri \d/.test(first)) throw new Error("class on Friday: " + first);
  const cr = parseInt(await plans.nth(0).locator(".pl-cr").textContent(), 10);
  if (cr < 15 || cr > 18) throw new Error("credits " + cr);
  await p.locator("[data-testid=pl-plan] >> nth=0").screenshot({ path: path.join(out, "f24-timetable-plan.png") });
  const courses = await plans.nth(0).locator(".pl-courses > li").count();
  await plans.nth(0).locator("[data-testid=pl-add]").click();
  const note = await plans.nth(0).locator(".pl-actions .note-small").textContent();
  expectEq(note, "Added " + courses + " courses to My classes.", "added note");
  await plans.nth(0).locator("[data-testid=pl-open]").click();
  expectEq(await p.isVisible("[data-testid=tab-schedule]"), true, "opens the Schedule tab");
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("inhaassist.classes")));
  expectEq(new Set(saved.map((c) => c.id)).size, saved.length, "every class has its own id");
  expectEq(new Set(saved.map((c) => c.courseId)).size, courses, "all plan courses saved");
  // Asking again keeps those classes and does not suggest them twice
  await p.click("[data-testid=tabbtn-courses]");
  await p.click("[data-testid=pl-go]");
  const again = await p.locator("[data-testid=pl-plan] >> nth=0").textContent();
  if (!/already in My classes/.test(again)) throw new Error("kept classes not shown");
  // Too little time: Tue and Thu 10–16 cannot hold 15 credits
  await p.click("#pl-keep");
  for (const d of ["Mon", "Wed", "Thu"]) await p.click("#pl-days >> text=" + d);   // only Tue left
  await p.fill("[data-testid=pl-from]", "10:00"); await p.fill("[data-testid=pl-to]", "16:00");
  await p.click("[data-testid=pl-go]");
  const warn = await p.textContent("[data-testid=pl-msg]");
  if (!/^(Only \d+ credits fit Tue, 10:00–16:00, not 15|No course of your major fits Tue)/.test(warn)) throw new Error("warn: " + warn);
  await p.close();
});

await check("Board (demo mode): sample posts, category filter, private info refused, new post on this phone", async () => {
  await tab("board");
  const st = await page.textContent("[data-testid=bd-status]");
  if (!/^Demo mode/.test(st)) throw new Error("status: " + st);
  expectEq(await page.locator("#bd-list .bd-post").count(), 3, "three sample posts");
  await page.click("#bd-cats >> text=Housing");
  expectEq(await page.locator("#bd-list .bd-post").count(), 1, "housing filter");
  await page.click("#bd-cats >> text=All");
  await page.click("[data-testid=bd-new]");
  await page.selectOption("[data-testid=bd-cat]", "housing");
  await page.fill("[data-testid=bd-title]", "Room for rent near the main gate");
  await page.fill("[data-testid=bd-body]", "Call me on 010-9876-5432 for details");
  await page.click("[data-testid=bd-submit]");
  const err = await page.textContent("[data-testid=bd-error]");
  if (!/phone numbers/.test(err)) throw new Error("error: " + err);
  await page.fill("[data-testid=bd-body]", "One room in a two-room flat, 5 minutes from the main gate, from January.");
  await page.fill("[data-testid=bd-contact]", "https://open.kakao.com/o/test");
  await page.fill("[data-testid=bd-name]", "Test <b>user</b>");
  await page.click("[data-testid=bd-submit]");
  expectEq(await page.locator("#bd-list .bd-post").count(), 4, "new post listed");
  const first = await page.textContent("#bd-list .bd-post >> nth=0");
  if (!/Room for rent near the main gate/.test(first) || !/Only on this phone/.test(first) || !/Test <b>user<\/b>/.test(first)) throw new Error("post: " + first);
  expectEq(await page.locator("#bd-list b").count(), 0, "name shown as text, not HTML");
  // A post whose category is not chosen goes to Other, not Housing
  await page.click("[data-testid=bd-new]");
  expectEq(await page.inputValue("[data-testid=bd-cat]"), "other", "category starts at Other");
  await page.fill("[data-testid=bd-title]", "Anyone going to the library tonight?");
  await page.fill("[data-testid=bd-body]", "Looking for a study partner for the Software Engineering final.");
  await page.click("[data-testid=bd-submit]");
  await page.click("#bd-cats >> text=Other");
  if (!/library tonight/.test(await page.textContent("#bd-list"))) throw new Error("not under Other");
  await page.click("#bd-cats >> text=Housing");
  if (/library tonight/.test(await page.textContent("#bd-list"))) throw new Error("listed under Housing");
  await page.click("#bd-cats >> text=All");
  await page.screenshot({ path: path.join(out, "f14-board.png"), fullPage: true });
});

await check("Voice search: 'Where is six three two six?' opens room 6-326 inside and answers out loud", async () => {
  const hasRecog = await page.evaluate(() => "webkitSpeechRecognition" in window || "SpeechRecognition" in window);
  await tab("campus");
  expectEq(await page.isVisible("[data-testid=mic-btn]"), hasRecog, "microphone button only where supported");
  const r = await page.evaluate(() => window.__inhaVoice.hear("Where is six three two six?"));
  expectEq(r.query, "6-326", "heard as");
  expectEq(await page.inputValue("[data-testid=search-input]"), "6-326", "search box");
  await page.waitForSelector("[data-testid=indoor]", { state: "visible" });
  expectEq(await page.textContent("[data-testid=indoor-title]"), "Room 326", "inside map opened");
  if (!/^Room 326 is in Building #6, on the 3rd floor\./.test(r.answer)) throw new Error("answer: " + r.answer);
  const lib = await page.evaluate(() => window.__inhaVoice.hear("Take me to the library please"));
  expectEq(await page.textContent("[data-testid=building-name]"), "Jungseok Memorial Library", "library opened");
  if (!/^Here is Jungseok Memorial Library\./.test(lib.answer)) throw new Error("answer: " + lib.answer);
  const rm = await page.evaluate(() => window.__inhaVoice.hear("where is room 101"));
  expectEq(rm.kind, "room", "'room 101' uses the building on screen");
  const none = await page.evaluate(() => window.__inhaVoice.hear("banana spaceship"));
  if (!/^I could not find that/.test(none.answer)) throw new Error("answer: " + none.answer);
});

await check("Weather in the header: temperature and 'Rain at …: take an umbrella' from the forecast", async () => {
  // A forecast made for "now": cloudy 7.6°, rain in three hours.
  const off = 9 * 3600e3, now = Date.now();
  const key = (ms) => new Date(ms + off).toISOString().slice(0, 13) + ":00";
  const start = Math.floor((now + off) / 86400e3) * 86400e3 - off;
  const time = [], temp = [], prob = [], mm = [], code = [];
  for (let h = 0; h < 48; h++) { time.push(key(start + h * 3600e3)); temp.push(8); prob.push(0); mm.push(0); code.push(3); }
  const rainAt = time.indexOf(key(now + 3 * 3600e3));
  prob[rainAt] = 80; code[rainAt] = 61;
  const body = JSON.stringify({ utc_offset_seconds: 32400, current: { temperature_2m: 7.6, weather_code: 3, precipitation: 0, is_day: 1 },
    hourly: { time, temperature_2m: temp, precipitation_probability: prob, precipitation: mm, weather_code: code } });
  const p3 = await browser.newPage({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p3.addInitScript(accountsOff);
  await p3.addInitScript(skipTour);
  if (offline) await p3.route((u) => external(u.href), (r) => r.abort());
  await p3.route(/^https:\/\/api\.open-meteo\.com\//, (r) => r.fulfill({ contentType: "application/json", body }));
  await p3.goto(url);
  await p3.waitForSelector("[data-testid=wx]", { state: "visible", timeout: 5000 });
  expectEq(await p3.textContent("#wx-temp"), "8°", "temperature");
  const tip = await p3.textContent("[data-testid=wx-tip]");
  if (!/^Rain (at|tomorrow at) \d{1,2} (am|pm): take an umbrella$/.test(tip)) throw new Error("tip: " + tip);
  if (!/^Weather at Inha: 8 degrees, cloudy/.test(await p3.getAttribute("[data-testid=wx]", "aria-label"))) throw new Error("label");
  await p3.screenshot({ path: path.join(out, "f18-weather-voice.png") });
  // Offline next time: the saved forecast still shows
  await p3.route(/^https:\/\/api\.open-meteo\.com\//, (r) => r.abort());
  await p3.reload();
  expectEq(await p3.isVisible("[data-testid=wx]"), true, "saved forecast shown offline");
  await p3.close();
});

await check("Welcome tour: three screens on the first visit, not again, and not when opening a friend's link", async () => {
  const p = await freshPage({ tour: true });
  await p.goto(url);
  await p.waitForSelector("[data-testid=tour]", { state: "visible" });
  expectEq(await p.textContent("#tour-title"), "Find any place on campus", "step 1");
  await p.click("[data-testid=tour-next]");
  expectEq(await p.textContent("#tour-title"), "Find the room inside", "step 2");
  if (!(await p.$("#tour-art .tour-map svg polyline"))) throw new Error("no route in the tour map");
  await p.click("[data-testid=tour-next]");
  expectEq(await p.textContent("#tour-title"), "Your week in one place", "step 3");
  expectEq(await p.textContent("[data-testid=tour-next]"), "Start", "last button");
  await p.screenshot({ path: path.join(out, "f19-tour.png") });
  await p.click("[data-testid=tour-next]");
  expectEq(await p.isHidden("[data-testid=tour]"), true, "closed");
  await p.reload();
  await p.waitForTimeout(300);
  expectEq(await p.isHidden("[data-testid=tour]"), true, "not shown again");
  const q = await freshPage({ tour: true });
  await q.goto(url + "#meet=B6/326");
  await q.waitForTimeout(400);
  expectEq(await q.isHidden("[data-testid=tour]"), true, "no tour over a friend's link");
  await p.close(); await q.close();
});

await check("Meet me here: the link opens room 326 with the way inside on a friend's phone", async () => {
  await search("6-326");
  await page.waitForSelector("[data-testid=indoor]", { state: "visible" });
  await page.click("[data-testid=meet-btn]");
  const m = await page.evaluate(() => window.__inhaMeet);
  if (!/#meet=B6\/326$/.test(m.url)) throw new Error("link: " + m.url);
  expectEq(m.text, "Meet me at room 326, Building #6 (6호관).", "message");
  expectEq(await page.isVisible("[data-testid=meet-panel]"), true, "link shown to copy");
  const f = await freshPage();
  await f.goto(m.url);
  await f.waitForSelector("[data-testid=indoor]", { state: "visible" });
  if (!/^Your friend is waiting at room 326, Building #6/.test(await f.textContent("#message"))) throw new Error("friend message");
  expectEq(await f.textContent("[data-testid=indoor-title]"), "Room 326", "room opened");
  await f.close();
});

await check("Door sign: printable poster with a QR link that opens the building", async () => {
  await search("7호관");
  await page.click("[data-testid=sign-btn]");
  await page.waitForSelector("[data-testid=poster]", { state: "visible" });
  expectEq(await page.textContent("#poster-name"), "Student Center", "poster title");
  expectEq(await page.textContent("#poster-sign"), "7", "sign");
  const link = await page.evaluate(() => window.__inhaPoster);
  if (!/#b=B7$/.test(link)) throw new Error("poster link: " + link);
  expectEq(await page.isVisible("[data-testid=poster-warn]"), true, "warns that a local copy is not for printing");
  await page.screenshot({ path: path.join(out, "f20-door-sign.png") });
  await page.click("[data-testid=poster-close]");
  expectEq(await page.isHidden("[data-testid=poster]"), true, "closed");
  const f = await freshPage();
  await f.goto(link);
  await f.waitForSelector("[data-testid=building-card]", { state: "visible" });
  expectEq(await f.textContent("[data-testid=building-name]"), "Student Center", "scanning opens the building");
  await f.close();
});

await check("Schedule extras: class in progress, deadlines, attendance and GPA", async () => {
  const f = await freshPage();
  await f.goto(url);
  await f.evaluate(() => {
    const d = new Date(), pad = (n) => (n < 10 ? "0" : "") + n;
    const s = new Date(d.getTime() - 20 * 60e3), e = new Date(d.getTime() + 40 * 60e3);
    const sameDay = s.getDate() === d.getDate() && e.getDate() === d.getDate();
    localStorage.setItem("inhaassist.classes", JSON.stringify([
      { id: 1, name: "Software Programming", day: d.getDay(), start: sameDay ? pad(s.getHours()) + ":" + pad(s.getMinutes()) : "00:00",
        end: sameDay ? pad(e.getHours()) + ":" + pad(e.getMinutes()) : "23:59", place: "6-326" },
      { id: 2, name: "Software Programming", day: (d.getDay() + 2) % 7, start: "12:00", end: "13:15", place: "6-326" }]));
  });
  await f.reload();
  const hdr = await f.textContent("[data-testid=hdr-next]");
  if (!/Now in class, until \d\d:\d\d/.test(hdr)) throw new Error("header: " + hdr);
  await f.click("[data-testid=tabbtn-schedule]");
  // Deadlines
  await f.fill("[data-testid=dl-title]", "Report 2");
  const due = await f.evaluate(() => { const t = new Date(Date.now() + 3 * 86400e3), p = (n) => (n < 10 ? "0" : "") + n; return t.getFullYear() + "-" + p(t.getMonth() + 1) + "-" + p(t.getDate()); });
  await f.fill("[data-testid=dl-date]", due);
  await f.selectOption("[data-testid=dl-course]", "Software Programming");
  await f.click("[data-testid=dl-add]");
  const item = f.locator("[data-testid=dl-list] li.dl").first();
  if (!/Report 2/.test(await item.textContent()) || !/in \d+ days?/.test(await item.locator(".dl-when").textContent())) throw new Error("deadline row");
  await item.locator(".dl-done").check();
  expectEq(await f.locator("[data-testid=dl-list] li.dl.done").count(), 1, "marked done");
  // Attendance: 2 meetings a week x 16 weeks = 32, so 8 absences allowed
  const row = () => f.locator("[data-testid=att-list] li.att").first();
  expectEq(await row().getAttribute("data-course"), "Software Programming", "grouped by course");
  for (let i = 0; i < 7; i++) await row().locator("button[aria-label^='Add an absence']").click();
  if (!/Missed 7 of 32.*1 more absence allowed/.test(await row().locator(".att-status").textContent())) throw new Error("attendance warn");
  await row().locator("button[aria-label^='Add an absence']").click();
  await row().locator("button[aria-label^='Add an absence']").click();
  if (!/Over the limit/.test(await row().locator(".att-status").textContent())) throw new Error("attendance over");
  // GPA
  await f.click("#gpa summary");
  await f.click("[data-testid=gpa-fill]");
  await f.locator("[data-testid=gpa-rows] li").nth(0).locator("select").nth(1).selectOption("A+");
  await f.click("[data-testid=gpa-add]");
  await f.locator("[data-testid=gpa-rows] li").nth(1).locator("input").fill("Career Design 1");
  await f.locator("[data-testid=gpa-rows] li").nth(1).locator("select").nth(0).selectOption("2");
  await f.locator("[data-testid=gpa-rows] li").nth(1).locator("select").nth(1).selectOption("B+");
  expectEq(await f.textContent("[data-testid=gpa-result]"), "This semester: 4.10 (5 credits).", "GPA");
  await f.fill("[data-testid=gpa-prev-credits]", "30");
  await f.fill("[data-testid=gpa-prev-gpa]", "3.6");
  expectEq(await f.textContent("[data-testid=gpa-result]"), "This semester: 4.10 (5 credits). Overall: 3.67 (35 credits).", "overall");
  await f.screenshot({ path: path.join(out, "f21-schedule-extras.png"), fullPage: true });
  await f.close();
});

await check("Display: dark colours and larger text are saved on the phone", async () => {
  const f = await freshPage();
  await f.goto(url);
  await f.click("[data-testid=settings-btn]");
  await f.click("[data-testid=theme-seg] [data-theme=dark]");
  await f.click("[data-testid=text-seg] [data-text=large]");
  expectEq(await f.getAttribute("html", "data-theme"), "dark", "dark on");
  expectEq(await f.getAttribute("html", "data-text"), "large", "large text on");
  await f.reload();
  expectEq(await f.getAttribute("html", "data-theme"), "dark", "kept after reload");
  const bg = await f.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expectEq(bg, "rgb(12, 21, 36)", "dark page colour");
  const fs = await f.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expectEq(fs, "18px", "larger text");
  await f.screenshot({ path: path.join(out, "f22-dark.png") });
  await f.click("[data-testid=settings-btn]");
  await f.click("[data-testid=theme-seg] [data-theme=light]");
  expectEq(await f.getAttribute("html", "data-theme"), "light", "back to light");
  await f.close();
});

await check("Board (connected): loads posts from the sheet, posts and reports through it", async () => {
  const fake = { posts: [{ id: "a1", time: new Date().toISOString(), category: "question", title: "Where is the International Center?", body: "Which building and floor?", contact: "", name: "Mina" }], reports: [] };
  const p2 = await browser.newPage({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await p2.addInitScript(accountsOff);
  await p2.addInitScript(skipTour);
  await p2.addInitScript(() => {
    let b; Object.defineProperty(window, "INHA_BOARD", { configurable: true, get: () => b,
      set: (v) => { v.url = "https://script.google.com/macros/s/TEST/exec"; b = v; } });
  });
  if (offline) await p2.route((u) => external(u.href), (r) => r.abort());
  await p2.route(/^https:\/\/script\.google\.com\//, async (r) => {
    const req = r.request();
    if (req.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, posts: fake.posts }) });
    const d = JSON.parse(req.postData());
    if (d.action === "create") {
      const post = { id: "n" + fake.posts.length, time: new Date().toISOString(), category: d.category, title: d.title, body: d.body, contact: d.contact, name: d.name };
      fake.posts.unshift(post);
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, post }) });
    }
    fake.reports.push(d.id);
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, reports: 1 }) });
  });
  await p2.goto(url + "#board");
  await p2.waitForFunction(() => /^Updated/.test(document.querySelector("[data-testid=bd-status]").textContent));
  expectEq(await p2.locator("#bd-list .bd-post").count(), 1, "post from the sheet");
  await p2.click("[data-testid=bd-new]");
  await p2.selectOption("[data-testid=bd-cat]", "event");
  await p2.fill("[data-testid=bd-title]", "Board game night");
  await p2.fill("[data-testid=bd-body]", "Friday 7 pm in the Student Center lounge. Everyone welcome.");
  await p2.click("[data-testid=bd-submit]");
  await p2.waitForFunction(() => /^Posted/.test(document.querySelector("[data-testid=bd-status]").textContent));
  expectEq(fake.posts[0].title, "Board game night", "sent to the sheet");
  expectEq(await p2.locator("#bd-list .bd-post").count(), 2, "listed");
  await p2.click("#bd-list .bd-post >> nth=1 >> [data-testid=bd-report]");
  await p2.waitForTimeout(200);
  expectEq(fake.reports[0], "a1", "report sent");
  expectEq(await p2.textContent("#bd-list .bd-post >> nth=1 >> [data-testid=bd-report]"), "Reported", "button updated");
  await p2.close();
});

// A small photo made in the page (what a phone camera would give, only smaller).
async function testPhoto(p, color) {
  const b64 = await p.evaluate((c) => { const cv = document.createElement("canvas"); cv.width = 1600; cv.height = 1200;
    const x = cv.getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1600, 1200); x.fillStyle = "#FFC629"; x.beginPath(); x.arc(800, 600, 380, 0, 7); x.fill();
    return cv.toDataURL("image/png").split(",")[1]; }, color);
  return { name: "photo.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}
async function demoSignIn(p, email) {
  await p.click("[data-testid=settings-btn]");
  await p.fill("[data-testid=acct-demo-email]", email);
  await p.check("[data-testid=acct-agree]");
  await p.click("[data-testid=acct-signin]");
}

await check("Accounts: only Inha Google accounts; profile shown on posts", async () => {
  const f = await freshPage({ cloud: true });
  await f.goto(url + "#board");
  // Signed out: "New post" asks to sign in
  await f.click("[data-testid=bd-new]");
  expectEq(await f.isVisible("[data-testid=settings]"), true, "account sheet opens");
  if (!/Sign in with your Inha Google account to post/.test(await f.textContent("[data-testid=acct-msg]"))) throw new Error("sign-in prompt");
  // Signing in needs the tick under the notice of what is kept
  expectEq(await f.isDisabled("[data-testid=acct-signin]"), true, "sign-in waits for consent");
  await f.check("[data-testid=acct-agree]");
  expectEq(await f.isDisabled("[data-testid=acct-signin]"), false, "sign-in after the tick");
  // A Gmail account is refused
  await f.fill("[data-testid=acct-demo-email]", "someone@gmail.com");
  await f.click("[data-testid=acct-signin]");
  await f.waitForFunction(() => /not an Inha account/.test(document.querySelector("[data-testid=acct-msg]").textContent));
  expectEq(await f.isVisible("[data-testid=acct-out]"), true, "still signed out");
  // Inha account: asked for a profile first
  await f.fill("[data-testid=acct-demo-email]", "tuymurod@inha.edu");
  await f.click("[data-testid=acct-signin]");
  await f.waitForSelector("[data-testid=profile-form]", { state: "visible" });
  await f.fill("[data-testid=pf-name]", "Tuymurod");
  await f.fill("[data-testid=pf-major]", "ISE");
  await f.fill("[data-testid=pf-country]", "Uzbekistan");
  await f.fill("[data-testid=pf-languages]", "Uzbek, Russian, English");
  await f.click("[data-testid=pf-save]");
  await f.waitForSelector("[data-testid=profile-form]", { state: "hidden" });
  expectEq(await f.textContent("[data-testid=acct-name]"), "Tuymurod · ISE · Uzbekistan", "account line");
  expectEq(await f.textContent("[data-testid=hdr-initial]"), "T", "initial on the settings button");
  await f.screenshot({ path: path.join(out, "f23-account.png") });
  await f.click("#settings-close");
  await f.close();
});

await check("Board with accounts: photos, edit, replies, delete", async () => {
  const f = await freshPage({ cloud: true });
  await f.goto(url + "#board");
  await demoSignIn(f, "tuymurod@inha.edu");
  await f.waitForSelector("[data-testid=profile-form]", { state: "visible" });
  await f.fill("[data-testid=pf-name]", "Tuymurod"); await f.fill("[data-testid=pf-country]", "Uzbekistan");
  await f.click("[data-testid=pf-save]");
  await f.waitForSelector("[data-testid=profile-form]", { state: "hidden" });
  await f.click("#settings-close");
  // New post with two photos
  await f.click("[data-testid=bd-new]");
  expectEq(await f.isVisible("[data-testid=bd-name]"), false, "no name field (profile is used)");
  if (!/Posting as Tuymurod · Uzbekistan/.test(await f.textContent("[data-testid=bd-as]"))) throw new Error("posting as");
  await f.selectOption("[data-testid=bd-cat]", "lost");
  await f.fill("[data-testid=bd-title]", "Found a blue umbrella in 6-326");
  await f.fill("[data-testid=bd-body]", "Left after the 12:00 class on Tuesday. It is at the 6호관 office now.");
  await f.setInputFiles("[data-testid=bd-photos]", [await testPhoto(f, "#1F6FD1"), await testPhoto(f, "#0B2A5B")]);
  expectEq(await f.locator("[data-testid=bd-thumbs] li").count(), 2, "two thumbnails");
  await f.setInputFiles("[data-testid=bd-photos]", [await testPhoto(f, "#C43"), await testPhoto(f, "#3a3")]);
  expectEq(await f.locator("[data-testid=bd-thumbs] li").count(), 3, "at most three photos");
  if (!/Up to 3 photos/.test(await f.textContent("[data-testid=bd-error]"))) throw new Error("photo limit message");
  await f.locator("[data-testid=bd-thumbs] li >> nth=2 >> .thumb-x").click();
  await f.click("[data-testid=bd-submit]");
  await f.waitForFunction(() => /Posted/.test(document.querySelector("[data-testid=bd-status]").textContent));
  const post = f.locator(".bd-post", { hasText: "Found a blue umbrella" });
  expectEq(await post.locator("[data-testid=bd-post-photos] img").count(), 2, "photos on the post");
  if (!/Tuymurod · Uzbekistan/.test(await post.locator(".author").textContent())) throw new Error("author line");
  // The photo was shrunk on the phone before upload (demo keeps 640 px)
  const w = await post.locator("[data-testid=bd-post-photos] img >> nth=0").evaluate((i) => i.naturalWidth);
  if (w > 640) throw new Error("photo not resized: " + w);
  await post.locator("[data-testid=bd-post-photos] button >> nth=0").click();
  expectEq(await f.isVisible("[data-testid=photo-view]"), true, "photo opens full size");
  await f.keyboard.press("Escape");
  expectEq(await f.isVisible("[data-testid=photo-view]"), false, "Escape closes it");
  // Edit: new title, drop one photo
  await post.locator("[data-testid=bd-edit]").click();
  expectEq(await f.textContent("#bd-form-title"), "Edit post", "edit form");
  expectEq(await f.locator("[data-testid=bd-thumbs] li").count(), 2, "current photos shown");
  await f.locator("[data-testid=bd-thumbs] li >> nth=1 >> .thumb-x").click();
  await f.fill("[data-testid=bd-title]", "Found a blue umbrella in 6-326 (still here)");
  await f.click("[data-testid=bd-submit]");
  await f.waitForFunction(() => /Changes saved/.test(document.querySelector("[data-testid=bd-status]").textContent));
  const edited = f.locator(".bd-post", { hasText: "(still here)" });
  expectEq(await edited.locator("[data-testid=bd-post-photos] img").count(), 1, "one photo left");
  if (!/edited/.test(await edited.locator(".bd-top").textContent())) throw new Error("edited mark");
  // Reply
  await edited.locator("[data-testid=bd-replies-btn]").click();
  await edited.locator("[data-testid=bd-reply-text]").fill("Call me at 010-1234-5678");
  await edited.locator("[data-testid=bd-reply-send]").click();
  if (!/phone numbers/.test(await edited.locator(".bd-reply-form .message").textContent())) throw new Error("private reply allowed");
  await edited.locator("[data-testid=bd-reply-text]").fill("It's mine! I'll pick it up after 3 pm.");
  await edited.locator("[data-testid=bd-reply-send]").click();
  await f.waitForFunction(() => /Replies \(1\)/.test(document.body.textContent));
  await f.waitForSelector(".bd-reply");
  if (!/It's mine/.test(await f.textContent(".bd-reply"))) throw new Error("reply shown");
  await f.screenshot({ path: path.join(out, "f24-board-photos.png"), fullPage: true });
  // Another student sees it but cannot edit or delete it
  await f.click("[data-testid=settings-btn]"); await f.click("[data-testid=acct-signout]"); await f.click("#settings-close");
  await demoSignIn(f, "bao@inha.edu");
  await f.waitForSelector("[data-testid=profile-form]", { state: "visible" });
  await f.click("#settings-close");
  const other = f.locator(".bd-post", { hasText: "(still here)" });
  expectEq(await other.locator("[data-testid=bd-edit]").count(), 0, "no Edit for others");
  expectEq(await other.locator("[data-testid=bd-report]").count(), 1, "Report for others");
  // Back as the author: delete needs a second tap
  await f.click("[data-testid=settings-btn]"); await f.click("[data-testid=acct-signout]"); await f.click("#settings-close");
  await demoSignIn(f, "tuymurod@inha.edu");
  await f.click("#settings-close");
  const mine = f.locator(".bd-post", { hasText: "(still here)" });
  await mine.locator("[data-testid=bd-delete]").click();
  expectEq(await mine.locator("[data-testid=bd-delete]").textContent(), "Tap again to delete", "confirm step");
  await mine.locator("[data-testid=bd-delete]").click();
  await f.waitForFunction(() => /Post deleted/.test(document.querySelector("[data-testid=bd-status]").textContent));
  expectEq(await f.locator(".bd-post", { hasText: "(still here)" }).count(), 0, "post gone");
  await f.close();
});

await check("Sync: classes and deadlines follow you to another device (grades do not); Delete my account", async () => {
  const a = await freshPage({ cloud: true });
  await a.goto(url + "#schedule");
  await demoSignIn(a, "tuymurod@inha.edu");
  await a.waitForSelector("[data-testid=profile-form]", { state: "visible" });
  await a.fill("[data-testid=pf-name]", "Tuymurod"); await a.click("[data-testid=pf-save]");
  await a.waitForSelector("[data-testid=profile-form]", { state: "hidden" });
  await a.click("#settings-close");
  await a.evaluate(() => {
    localStorage.setItem("inhaassist.classes", JSON.stringify([{ id: 11, name: "Software Engineering", day: 2, start: "12:00", end: "13:15", place: "M-224" }]));
    localStorage.setItem("inhaassist.gpa", JSON.stringify({ rows: [{ name: "Software Engineering", credits: "3", grade: "A+" }], prev: { credits: "", gpa: "" } }));
  });
  await a.reload();
  await a.fill("[data-testid=dl-title]", "Final report");
  await a.click("[data-testid=dl-add]");
  await a.waitForFunction(() => { try { const d = JSON.parse(localStorage.getItem("inhaassist.demo-cloud")); const u = Object.values(d.userData)[0]; return u && u.data.deadlines && u.data.deadlines.length === 1 && u.data.classes.length === 1; } catch (e) { return false; } }, null, { timeout: 8000 });
  const server = await a.evaluate(() => localStorage.getItem("inhaassist.demo-cloud"));
  if (/"gpa"|A\+/.test(server)) throw new Error("grades were sent to the account");
  await a.close();
  // A second phone: empty, then signs in with the same account
  const b = await freshPage({ cloud: true });
  await b.addInitScript((db) => { if (!localStorage.getItem("inhaassist.demo-cloud")) localStorage.setItem("inhaassist.demo-cloud", db); }, server.replace(/"user":\{[^}]*\}/, '"user":null'));
  await b.goto(url + "#schedule");
  expectEq(await b.locator("[data-testid=dl-list] li.dl").count(), 0, "empty before sign-in");
  await demoSignIn(b, "tuymurod@inha.edu");
  await b.waitForFunction(() => document.querySelectorAll("[data-testid=dl-list] li.dl").length === 1, null, { timeout: 8000 });
  if (!/Final report/.test(await b.textContent("[data-testid=dl-list]"))) throw new Error("deadline synced");
  if (!/Software Engineering/.test(await b.textContent("#class-list"))) throw new Error("class synced");
  if (!/Synced today at/.test(await b.textContent("[data-testid=acct-sync]"))) throw new Error("sync time shown");
  // Delete my account: two taps; the account's data is gone, the phone keeps its classes
  await b.click("[data-testid=acct-delete]");
  expectEq(await b.textContent("[data-testid=acct-delete]"), "Tap again to delete everything", "confirm step");
  await b.click("[data-testid=acct-delete]");
  await b.waitForFunction(() => /were deleted/.test(document.querySelector("[data-testid=acct-msg]").textContent));
  expectEq(await b.isVisible("[data-testid=acct-out]"), true, "signed out");
  const left = await b.evaluate(() => JSON.parse(localStorage.getItem("inhaassist.demo-cloud")));
  expectEq(Object.keys(left.userData).length + Object.keys(left.profiles).filter((k) => /tuymurod/.test(k)).length, 0, "account data removed");
  expectEq(await b.locator("[data-testid=dl-list] li.dl").count(), 1, "deadline still on this phone");
  await b.close();
});

await check("Map library: the satellite map starts with no script errors (Leaflet)", async () => {
  if (!fs.existsSync(path.join(root, "node_modules", "leaflet", "dist", "leaflet.js"))) { console.log("  (skipped: run npm install to get leaflet)"); return; }
  const f = await freshPage({ leaflet: true });
  const before = pageErrors.length;
  await f.goto(url);
  expectEq(await f.evaluate(() => window.__inhaMapKind), "leaflet", "map kind");
  await f.fill("[data-testid=search-input]", "60th Anniversary");
  await f.click("[data-testid=search-submit]");
  expectEq(await f.getAttribute("[data-testid=map]", "data-pinned"), "B60", "pinned building");
  expectEq(await f.isVisible("[data-testid=hdr-next]"), false, "no class, no header button");
  if (pageErrors.length > before) throw new Error("script error: " + pageErrors[before]);
  await f.close();
});

await check("Map library: a changed copy from the CDN is refused (integrity check) and the offline sketch shows", async () => {
  if (!fs.existsSync(path.join(root, "node_modules", "leaflet", "dist", "leaflet.js"))) { console.log("  (skipped: run npm install to get leaflet)"); return; }
  const f = await freshPage({ leaflet: "tampered" });
  await f.goto(url);
  expectEq(await f.evaluate(() => typeof window.L), "undefined", "library refused");
  expectEq(await f.evaluate(() => window.__inhaMapKind), "fallback", "map kind");
  await f.close();
});

await check("Mobile: no horizontal scroll at 390px width (every tab)", async () => {
  for (const t of ["campus", "courses", "schedule", "board"]) {
    await tab(t);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw) throw new Error(`${t}: scrollWidth ${sw} > clientWidth ${cw}`);
  }
});

await check("Phone home: Popular places row opens a building; the map is taller until a place is chosen", async () => {
  const f = await freshPage();
  await f.goto(url);
  expectEq(await f.isVisible("[data-testid=popular]"), true, "popular row");
  const names = await f.$$eval("#popular-chips .chip", (els) => els.map((e) => e.dataset.id));
  expectEq(names.join(","), "LIB,B7,B60,B6,CCE", "popular places");
  const tall = await f.evaluate(() => document.getElementById("map").getBoundingClientRect().height);
  if (tall <= 300) throw new Error("home map height " + tall);
  await f.click("#popular-chips .chip[data-id=LIB]");
  expectEq(await f.textContent("[data-testid=building-name]"), "Jungseok Memorial Library", "chip opens the building");
  const h = await f.evaluate(() => document.getElementById("map").getBoundingClientRect().height);
  expectEq(Math.round(h), 300, "map height with a building chosen");
  if (/LIB/.test(await f.$$eval("#popular-chips .chip", (els) => els.map((e) => e.dataset.id).join(",")))) throw new Error("Library still under Popular after it became recent");
  await f.close();
});

await check("Laptop (1366x768): map on the left on every tab, tabs in the header, no sideways scroll", async () => {
  const f = await freshPage();
  await f.setViewportSize({ width: 1366, height: 768 });
  await f.goto(url);
  expectEq(await f.evaluate(() => document.documentElement.classList.contains("wide")), true, "wide layout");
  expectEq(await f.evaluate(() => !!document.querySelector("#stage #map-wrap")), true, "map in the left area");
  expectEq(await f.evaluate(() => !!document.querySelector(".top .tabbar")), true, "tabs in the header");
  const box = await f.locator("[data-testid=map]").boundingBox();
  if (!box || box.x > 40 || box.width < 700 || box.height < 600) throw new Error("map box " + JSON.stringify(box));
  for (const t of ["courses", "schedule", "board", "campus"]) {
    await f.click(`[data-testid=tabbtn-${t}]`);
    expectEq(await f.isVisible("[data-testid=map]"), true, t + ": map visible");
    const [sw, cw] = await f.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw) throw new Error(`${t}: scrollWidth ${sw} > clientWidth ${cw}`);
  }
  await f.fill("[data-testid=search-input]", "6-326"); await f.click("[data-testid=search-submit]");
  await f.waitForSelector("[data-testid=indoor]", { state: "visible" });
  const panel = await f.locator("[data-testid=indoor]").boundingBox();
  if (panel.x < box.x + box.width) throw new Error("floor map not in the right panel");
  // Back to phone width: the one-column layout returns
  await f.setViewportSize({ width: 390, height: 844 }); await f.waitForTimeout(300);
  expectEq(await f.evaluate(() => !!document.querySelector("#tab-campus #map-wrap") && document.querySelector(".tabbar").parentNode === document.body), true, "phone layout back");
  await f.close();
});

await check("No script errors on any page", async () => {
  if (pageErrors.length) throw new Error(pageErrors.join(" | "));
});

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
