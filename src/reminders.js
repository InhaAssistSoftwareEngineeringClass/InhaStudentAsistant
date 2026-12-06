/*
 * InhaAssist class reminders (no DOM).
 *
 *   dueReminders(classes, now, leadMin, sent) -> [{ cls, key, startsAt, minutesLeft }]
 *       classes that start within the next leadMin minutes and were not reminded yet
 *       (sent: { key: true }). The key is "classId@YYYY-MM-DD", so each meeting is
 *       reminded once.
 *   pruneSent(sent, now)          -> sent without keys older than yesterday
 *   toICS(classes, opts)          -> iCalendar text: one weekly event per class with an
 *       alarm leadMin minutes before, for the phone's own calendar app (which can remind
 *       even when InhaAssist is closed).
 *
 * Times are the phone's local time (Korea time on campus).
 */
(function (root) {
  function minutesOf(hhmm) {
    var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  // The next start of a weekly class at or after `now` (today counts if it has not started).
  function nextStart(cls, now) {
    var s = minutesOf(cls.start);
    if (s === null || cls.day == null) return null;
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(s / 60), s % 60, 0, 0);
    var add = (cls.day - now.getDay() + 7) % 7;
    d.setDate(d.getDate() + add);
    if (d <= now) d.setDate(d.getDate() + 7);
    return d;
  }

  function dueReminders(classes, now, leadMin, sent) {
    var out = [];
    (classes || []).forEach(function (c) {
      var at = nextStart(c, now);
      if (!at) return;
      var left = (at - now) / 60000;
      if (left <= 0 || left > leadMin) return;
      var key = c.id + "@" + dateKey(at);
      if (sent && sent[key]) return;
      out.push({ cls: c, key: key, startsAt: at, minutesLeft: Math.ceil(left) });
    });
    return out.sort(function (a, b) { return a.startsAt - b.startsAt; });
  }

  function pruneSent(sent, now) {
    var y = new Date(now.getTime() - 86400000), keep = {};
    var cut = dateKey(y);
    Object.keys(sent || {}).forEach(function (k) {
      var d = k.split("@")[1];
      if (d && d >= cut) keep[k] = true;
    });
    return keep;
  }

  // ---------- iCalendar ----------
  function esc(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n"); }
  function stamp(d) { // local date-time "YYYYMMDDTHHMMSS"
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
  }
  function utcStamp(d) {
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z";
  }
  // Lines longer than 75 octets are folded (RFC 5545); a simple character count is close enough here.
  function fold(line) {
    var out = [];
    while (line.length > 74) { out.push(line.slice(0, 74)); line = " " + line.slice(74); }
    out.push(line);
    return out.join("\r\n");
  }

  // opts: { leadMin, now, until: Date (last day), where: function(cls) -> location text }
  function toICS(classes, opts) {
    opts = opts || {};
    var now = opts.now || new Date(), lead = opts.leadMin || 20;
    var until = opts.until || new Date(now.getFullYear(), 11, 31, 23, 59);
    var L = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//InhaAssist//Team 10//EN", "CALSCALE:GREGORIAN",
      "X-WR-CALNAME:Inha classes",
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD", "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900", "TZNAME:KST", "END:STANDARD", "END:VTIMEZONE"
    ];
    (classes || []).forEach(function (c) {
      var start = nextStart(c, new Date(now.getFullYear(), now.getMonth(), now.getDate()));
      if (!start) return;
      var endMin = minutesOf(c.end), end = new Date(start);
      end.setHours(Math.floor((endMin === null ? minutesOf(c.start) + 75 : endMin) / 60), (endMin === null ? minutesOf(c.start) + 75 : endMin) % 60);
      var where = opts.where ? opts.where(c) : c.place;
      L.push(
        "BEGIN:VEVENT",
        "UID:" + c.id + "-" + c.day + "-" + String(c.start).replace(":", "") + "@inhaassist",
        "DTSTAMP:" + utcStamp(now),
        "DTSTART;TZID=Asia/Seoul:" + stamp(start),
        "DTEND;TZID=Asia/Seoul:" + stamp(end),
        "RRULE:FREQ=WEEKLY;UNTIL=" + utcStamp(until),
        fold("SUMMARY:" + esc(c.name)),
        fold("LOCATION:" + esc(where)),
        fold("DESCRIPTION:" + esc("Added from InhaAssist. Room: " + c.place)),
        "BEGIN:VALARM", "ACTION:DISPLAY", fold("DESCRIPTION:" + esc(c.name + " in " + lead + " min")),
        "TRIGGER:-PT" + lead + "M", "END:VALARM",
        "END:VEVENT"
      );
    });
    L.push("END:VCALENDAR");
    return L.join("\r\n") + "\r\n";
  }

  var api = { dueReminders: dueReminders, pruneSent: pruneSent, nextStart: nextStart, toICS: toICS, dateKey: dateKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaReminders = api;
})(this);
