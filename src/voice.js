/*
 * Voice search: turns what speech recognition heard into a search the app understands.
 * Pure logic (no DOM), so it runs in Node tests too.
 *
 *   voiceQuery("Where is six three two six?")          -> "6-326"
 *   voiceQuery("building six room three twenty six")   -> "6-326"
 *   voiceQuery("take me to the library please")        -> "library"
 *   voiceQuery("em two two four")                      -> "M-224"
 *   roomOnly("room 326")                               -> "326"   (the app adds the open building)
 */
(function (root) {
  "use strict";

  var UNITS = { zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  var TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  // Words recognition often hears instead of the number
  var SOUNDALIKE = { to: null, too: null, for: null, won: "one", tree: "three", ate: "eight", free: "three" };

  var LEAD = /^(?:(?:hey|ok|okay)\s+)?(?:where\s+is|where's|wheres|where\s+are|where\s+can\s+i\s+find|find|show\s+me|show|take\s+me\s+to|go\s+to|how\s+do\s+i\s+get\s+to|how\s+to\s+get\s+to|directions\s+to|navigate\s+to|open|search\s+for|search|look\s+up|i\s+need\s+to\s+go\s+to|i\s+want\s+to\s+go\s+to)\s+/;

  function isNumWord(w) { return w in UNITS || w in TEENS || w in TENS || w === "hundred"; }

  // A run of number words -> digits. Spoken room numbers come in several shapes:
  // "three two six", "three twenty six", "three hundred twenty six", "twenty six".
  function wordsToDigits(words) {
    var out = "", i = 0;
    while (i < words.length) {
      var w = words[i];
      if (w in UNITS && words[i + 1] === "hundred") {
        var n = UNITS[w] * 100, j = i + 2;
        if (words[j] === "and") j++;
        if (words[j] in TENS) { n += TENS[words[j]]; j++; if (words[j] in UNITS) { n += UNITS[words[j]]; j++; } }
        else if (words[j] in TEENS) { n += TEENS[words[j]]; j++; }
        else if (words[j] in UNITS) { n += UNITS[words[j]]; j++; }
        out += String(n); i = j; continue;
      }
      if (w in TENS) {
        var t = TENS[w];
        if (words[i + 1] in UNITS && UNITS[words[i + 1]] > 0) { out += String(t + UNITS[words[i + 1]]); i += 2; continue; }
        out += String(t); i++; continue;
      }
      if (w in TEENS) { out += String(TEENS[w]); i++; continue; }
      if (w in UNITS) { out += String(UNITS[w]); i++; continue; }
      i++;
    }
    return out;
  }

  function digitize(text) {
    var words = text.split(/\s+/), out = [], run = [];
    function flush() { if (run.length) { out.push(wordsToDigits(run)); run = []; } }
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (SOUNDALIKE[w] && (run.length || isNumWord(words[i + 1] || ""))) w = SOUNDALIKE[w];
      if (isNumWord(w) || (w === "and" && run.length && words[i - 1] === "hundred")) { run.push(w); continue; }
      flush(); out.push(w);
    }
    flush();
    return out.join(" ");
  }

  function voiceQuery(transcript) {
    var s = String(transcript || "").toLowerCase().trim();
    s = s.replace(/[?!.,]+/g, " ").replace(/\s+/g, " ").trim();
    s = s.replace(LEAD, "");
    s = s.replace(/\s+please$/, "").replace(/^the\s+/, "").replace(/\s+(?:on the map|on campus)$/, "");
    s = s.replace(/\s+(?:dash|hyphen|minus)\s+/g, " - ");
    s = digitize(s);
    s = s.replace(/(\d)\s*-\s*(\d)/g, "$1-$2");
    s = s.replace(/\b(\d{3})\s([a-f])$/, "$1$2");          // "432 a" -> 432a (letter rooms)
    // "em 224", "m 224", "m two two four" -> M-224 (M Building rooms as in course codes)
    s = s.replace(/^(?:em|m)\s*-?\s*(\d{3}[a-z]?)$/, "M-$1");
    // "building 6 room 326", "room 326 in building 6", "326 in building 6"
    var m = /^building\s+(\d{1,2})\s+(?:room\s+)?(\d{3}[a-z]?)$/.exec(s) ||
            /^(?:room\s+)?(\d{3}[a-z]?)\s+(?:in|at|of)\s+building\s+(\d{1,2})$/.exec(s);
    if (m) return /^building/.test(s) ? m[1] + "-" + m[2].toUpperCase() : m[2] + "-" + m[1].toUpperCase();
    // "6326" -> 6-326 when the first digit is one of the numbered buildings
    var four = /^(\d)\s?(\d{3}[a-z]?)$/.exec(s);
    if (four && "1245679".indexOf(four[1]) >= 0) return four[1] + "-" + four[2].toUpperCase();
    // "6 326" -> 6-326
    var two = /^(\d{1,2})\s+(\d{3}[a-z]?)$/.exec(s);
    if (two) return two[1] + "-" + two[2].toUpperCase();
    s = s.replace(/(\d{3})([a-z])\b/g, function (_, d, l) { return d + l.toUpperCase(); });
    return s.trim();
  }

  // "room 326" with no building: the app uses the building that is open on screen.
  function roomOnly(query) {
    var m = /^(?:room\s+)?(\d{3}[A-Za-z]?)$/.exec(String(query || "").trim());
    return m ? m[1].toUpperCase() : null;
  }

  var api = { voiceQuery: voiceQuery, roomOnly: roomOnly, digitize: digitize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaVoice = api;
})(this);
