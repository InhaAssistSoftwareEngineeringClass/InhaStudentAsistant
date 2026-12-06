// Weather in the header: one tip from the Open-Meteo forecast.
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../src/weather.js");

// A forecast for 48 hours from 2026-12-07 00:00 Seoul time (UTC+9), dry and 6°C unless changed.
function forecast(patch) {
  const time = [], t = [], p = [], mm = [], code = [];
  for (let h = 0; h < 48; h++) {
    const d = new Date(Date.UTC(2026, 11, 6, 15 + h)); // 00:00 KST on Dec 7 = 15:00 UTC on Dec 6
    const k = new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 13) + ":00";
    time.push(k); t.push(6); p.push(0); mm.push(0); code.push(2);
  }
  const data = { utc_offset_seconds: 32400, current: { temperature_2m: 6.4, weather_code: 2, precipitation: 0, is_day: 1 },
    hourly: { time, temperature_2m: t, precipitation_probability: p, precipitation: mm, weather_code: code } };
  if (patch) patch(data);
  return data;
}
const at = (hourKst) => new Date(Date.UTC(2026, 11, 6, 15 + hourKst, 10)); // Dec 7, hh:10 Seoul time

test("A dry, mild day: temperature and sky, no tip", () => {
  const w = W.summarize(forecast(), at(9));
  assert.equal(w.temp, 6); assert.equal(w.kind, "partly"); assert.equal(w.tip, "");
});

test("Rain later today: 'Rain at 3 pm: take an umbrella'", () => {
  const w = W.summarize(forecast((d) => { d.hourly.precipitation_probability[15] = 70; d.hourly.weather_code[15] = 61; }), at(9));
  assert.equal(w.tip, "Rain at 3 pm: take an umbrella"); assert.equal(w.tipKind, "rain");
});

test("Rain after midnight says tomorrow; snow and storms get their own tips", () => {
  const late = W.summarize(forecast((d) => { d.hourly.precipitation[26] = 1.2; }), at(20));
  assert.equal(late.tip, "Rain tomorrow at 2 am: take an umbrella");
  const snow = W.summarize(forecast((d) => { d.hourly.weather_code[12] = 73; }), at(9));
  assert.equal(snow.tip, "Snow at 12 pm: dress warm");
  const storm = W.summarize(forecast((d) => { d.hourly.weather_code[11] = 95; }), at(9));
  assert.equal(storm.tip, "Storms at 11 am: take an umbrella");
});

test("Raining now beats later; rain more than 12 hours away is not mentioned", () => {
  const now = W.summarize(forecast((d) => { d.current.weather_code = 63; d.current.precipitation = 0.8; }), at(9));
  assert.equal(now.tip, "Raining now: take an umbrella"); assert.equal(now.kind, "rain");
  const far = W.summarize(forecast((d) => { d.hourly.weather_code[23] = 61; }), at(9));
  assert.equal(far.tip, "");
});

test("Cold and heat tips when there is no rain", () => {
  const cold = W.summarize(forecast((d) => { d.hourly.temperature_2m[14] = -7.6; }), at(9));
  assert.equal(cold.tip, "Very cold, down to -8°: wear a warm coat");
  const hot = W.summarize(forecast((d) => { d.hourly.temperature_2m[14] = 33; }), at(9));
  assert.equal(hot.tip, "Hot, up to 33°: bring water");
  assert.equal(W.summarize(null, at(9)), null);
});
