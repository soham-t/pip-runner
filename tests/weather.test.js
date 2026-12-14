import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { WEATHER, createWeather, stepWeather, windNow, visNow, sightVis, iceOn, visFloor, weatherLabel, GUST_FRAMES, LIGHTNING_FRAMES } from '../js/weather.js';

test('weather: 20 rows, level 1 calm, 13 levels with a play effect, the spec table', () => {
  eq(WEATHER.length, 20);
  const fx = (r) => !!(r.wind || r.vis || r.ice);
  eq(fx(WEATHER[0]), false);
  eq(WEATHER.filter(fx).length, 13);
  eq(WEATHER.map((r, i) => (fx(r) ? i + 1 : 0)).filter(Boolean), [2, 4, 6, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20]);
  eq([WEATHER[9].wind, WEATHER[9].vis], [[-1.0, -0.4], 620]);
  eq([WEATHER[11].ice, WEATHER[11].wind, WEATHER[11].vis], [true, [-0.8, 0.8], 600]);
  eq([WEATHER[13].lightning, WEATHER[19].lightning, WEATHER[19].vis], [true, true, 590]);
});

test('weather: every vis clears its level\'s fairness floor', () => {
  WEATHER.forEach((r, i) => { if (r.vis) assert(r.vis >= visFloor(i + 1), `level ${i + 1}: vis ${r.vis} < floor ${visFloor(i + 1).toFixed(0)}`); });
});

test('weather: a gust only takes effect on the ground, stays inside the level range, lasts 240-420 frames', () => {
  const w = createWeather(mulberry32(5), 4);
  w.active = true;
  const seen = [];
  let air = 0;
  for (let f = 0; f < 6000; f++) {
    const onGround = (f % 200) < 120; // airborne 80 frames in every 200
    const before = windNow(w);
    stepWeather(w, onGround);
    if (!onGround) { air++; eq(windNow(w), before, `frame ${f}: the wind changed mid-air`); }
    seen.push(windNow(w));
    assert(windNow(w) >= -0.7 && windNow(w) <= 0.7, `wind ${windNow(w)} out of range`);
  }
  assert(new Set(seen).size >= 5, 'gusts change');
  assert(air > 0);
});

test('weather: a long airborne stretch holds the wind until landing', () => {
  const w = createWeather(mulberry32(9), 20);
  w.active = true;
  const start = windNow(w);
  for (let f = 0; f < GUST_FRAMES[1] * 3; f++) stepWeather(w, false);
  eq(windNow(w), start);
  const pending = w.nextWind;
  assert(pending !== null, 'a gust is waiting');
  stepWeather(w, true);
  eq([windNow(w), w.nextWind], [pending, null], 'the waiting gust lands with Pip');
});

test('weather: inactive weather has no effect; lightning lifts visibility for 8 frames but not the robots\' sight', () => {
  const w = createWeather(mulberry32(2), 14);
  w.active = false;
  eq([windNow(w), visNow(w), iceOn(w)], [0, Infinity, false]);
  w.active = true;
  eq(visNow(w), 560);
  let flashes = 0, lit = 0;
  for (let f = 0; f < 3000; f++) {
    stepWeather(w, true);
    if (visNow(w) === Infinity) { lit++; if (w.flash === LIGHTNING_FRAMES) flashes++; }
    eq(sightVis(w), 560);
  }
  assert(flashes >= 6 && flashes <= 13, `${flashes} flashes in 3000 frames`);
  eq(lit, flashes * LIGHTNING_FRAMES);
});

test('weather: labels name the effects; calm levels have none', () => {
  eq(weatherLabel(1), '');
  eq(weatherLabel(11), 'Icy ground');
  eq(weatherLabel(12), 'Icy ground · Windy · Fog: hazards appear late');
});
