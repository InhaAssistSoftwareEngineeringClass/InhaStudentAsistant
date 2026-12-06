/*
 * Weather in the header: today's conditions on campus and one tip when it matters
 * ("Rain at 3 pm: take an umbrella"). Data: Open-Meteo forecast for Inha's campus
 * (free, no key). Pure logic (no DOM), so it runs in Node tests too.
 *
 *   summarize(data, now) -> { temp: 11, kind: "rain", label: "Rain", tip: "Rain at 3 pm: take an umbrella" }
 */
(function (root) {
  "use strict";

  var URL = "https://api.open-meteo.com/v1/forecast?latitude=37.4505&longitude=126.6544" +
    "&current=temperature_2m,weather_code,precipitation,is_day" +
    "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code" +
    "&timezone=Asia%2FSeoul&forecast_days=2";

  var LOOK_AHEAD_H = 12;     // tips cover the next 12 hours
  var WET_PROB = 50;         // % chance that counts as "it will rain"
  var WET_MM = 0.3;          // or this much rain in the hour

  function kindOf(code) {
    if (code === 0 || code === 1) return "clear";
    if (code === 2) return "partly";
    if (code === 3) return "cloud";
    if (code === 45 || code === 48) return "fog";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
    if (code >= 95) return "storm";
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
    return "cloud";
  }
  var LABEL = { clear: "Clear", partly: "Partly cloudy", cloud: "Cloudy", fog: "Fog", rain: "Rain", snow: "Snow", storm: "Thunderstorm" };

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  // The forecast's local hour key ("2026-12-06T15:00") for a moment, using the forecast's own UTC offset.
  function hourKey(date, offsetSec) {
    var d = new Date(date.getTime() + (offsetSec || 0) * 1000);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + ":00";
  }
  function clock(key) { // "2026-12-06T15:00" -> "3 pm"
    var h = Number(key.slice(11, 13));
    return (h % 12 || 12) + (h < 12 ? " am" : " pm");
  }

  function summarize(data, now) {
    if (!data || !data.current || !data.hourly || !data.hourly.time) return null;
    now = now || new Date();
    var cur = data.current, H = data.hourly, off = data.utc_offset_seconds || 32400;
    var kind = kindOf(cur.weather_code);
    var out = { temp: Math.round(cur.temperature_2m), kind: kind, label: LABEL[kind], night: cur.is_day === 0, tip: "", tipKind: "" };

    var startKey = hourKey(now, off), today = startKey.slice(0, 10);
    var i0 = H.time.indexOf(startKey);
    if (i0 < 0) i0 = 0;
    var i1 = Math.min(H.time.length, i0 + LOOK_AHEAD_H + 1);

    var wetNow = cur.precipitation > 0.1 || kind === "rain" || kind === "snow" || kind === "storm";
    if (wetNow) {
      out.tip = kind === "snow" ? "Snowing now: watch your step on the hills" : "Raining now: take an umbrella";
      out.tipKind = kind === "snow" ? "snow" : "rain";
      return out;
    }
    for (var i = i0 + 1; i < i1; i++) {
      var k = kindOf(H.weather_code[i]);
      var wet = (H.precipitation_probability[i] || 0) >= WET_PROB || (H.precipitation[i] || 0) >= WET_MM ||
        k === "rain" || k === "snow" || k === "storm";
      if (!wet) continue;
      var when = (H.time[i].slice(0, 10) === today ? "at " : "tomorrow at ") + clock(H.time[i]);
      if (k === "snow") { out.tip = "Snow " + when + ": dress warm"; out.tipKind = "snow"; }
      else if (k === "storm") { out.tip = "Storms " + when + ": take an umbrella"; out.tipKind = "rain"; }
      else { out.tip = "Rain " + when + ": take an umbrella"; out.tipKind = "rain"; }
      out.tip = out.tip.charAt(0).toUpperCase() + out.tip.slice(1);
      return out;
    }
    var temps = H.temperature_2m.slice(i0, i1);
    var lo = Math.min.apply(null, temps.concat([cur.temperature_2m])), hi = Math.max.apply(null, temps.concat([cur.temperature_2m]));
    if (lo <= -5) { out.tip = "Very cold, down to " + Math.round(lo) + "°: wear a warm coat"; out.tipKind = "cold"; }
    else if (lo <= 0) { out.tip = "Below freezing later: wear a warm coat"; out.tipKind = "cold"; }
    else if (hi >= 31) { out.tip = "Hot, up to " + Math.round(hi) + "°: bring water"; out.tipKind = "hot"; }
    return out;
  }

  var api = { URL: URL, summarize: summarize, kindOf: kindOf, hourKey: hourKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InhaWeather = api;
})(this);
