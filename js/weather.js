// Each level's weather (2026-12-14 levels-and-weather spec §4): a look, and up to three effects on
// play — wind (air drift), low visibility (the world ahead hidden past vis) and ice (landing slide,
// sluggish walk). Pure: the game owns w.active and turns it off in fights, sky stages and the intro.
import { levelSpec } from './levels.js';
import { randInt } from './rng.js';

export const GUST_FRAMES = [240, 420];
export const LIGHTNING_EVERY = [240, 480];
export const LIGHTNING_FRAMES = 8;
export const VIS_EDGE = 80; // soft edge: fully hidden at vis + VIS_EDGE
export const ICE_SLIDE = 2.5;
export const ICE_DECAY = 0.15;
export const ICE_WALK_ACCEL = 0.35;

const row = (look, { wind = null, vis = null, ice = false, lightning = false } = {}) => ({ look, wind, vis, ice, lightning });
export const WEATHER = [
  row('spring-morning'),
  row('breezy-afternoon', { wind: [0.2, 0.6] }),
  row('golden-evening'),
  row('gusty-dusk', { wind: [-0.7, 0.7] }),
  row('starry-night'),
  row('night-rain', { vis: 620 }),
  row('morning-mist'),
  row('heavy-fog', { vis: 560 }),
  row('blazing-noon'),
  row('sandstorm', { wind: [-1.0, -0.4], vis: 620 }),
  row('snowfall', { ice: true }),
  row('blizzard', { ice: true, wind: [-0.8, 0.8], vis: 600 }),
  row('drizzle'),
  row('thunderstorm', { vis: 560, lightning: true }),
  row('sea-breeze'),
  row('stormy-sea', { wind: [-1.0, 1.0], vis: 600 }),
  row('ash-fall', { vis: 560 }),
  row('ember-storm', { wind: [-1.0, 1.0] }),
  row('dark-clouds', { vis: 570 }),
  row('final-storm', { wind: [-1.0, 1.0], vis: 590, lightning: true }),
];

export const visFloor = (n) => { const L = levelSpec(n); return L.speed * (L.course.react + 40) + 60; };

export function weatherLabel(n) {
  const r = WEATHER[n - 1];
  return [r.ice && 'Icy ground', r.wind && 'Windy', r.vis && 'Fog: hazards appear late'].filter(Boolean).join(' · ');
}

const roll = (rng, [lo, hi]) => +(lo + (hi - lo) * rng()).toFixed(2);

// prev: the weather being replaced mid-run. Wind changes only on the ground, so the old wind carries
// on (even when the new level has none) until Pip next lands; stepWeather then takes the new one.
export function createWeather(rng, n, prev = null) {
  const r = WEATHER[n - 1];
  const w = {
    n, rng, row: r, active: true,
    wind: r.wind ? roll(rng, r.wind) : 0, nextWind: null, gustT: r.wind ? randInt(rng, ...GUST_FRAMES) : Infinity,
    flash: 0, flashT: r.lightning ? randInt(rng, ...LIGHTNING_EVERY) : Infinity,
  };
  if (prev && prev.wind !== w.wind) { w.nextWind = w.wind; w.wind = prev.wind; }
  return w;
}

export function stepWeather(w, onGround) {
  if (w.row.wind && w.nextWind === null && --w.gustT <= 0) w.nextWind = roll(w.rng, w.row.wind);
  if (w.nextWind !== null && onGround) {
    w.wind = w.nextWind; w.nextWind = null;
    w.gustT = w.row.wind ? randInt(w.rng, ...GUST_FRAMES) : Infinity;
  }
  if (w.flash > 0) w.flash--;
  if (w.row.lightning && --w.flashT <= 0) { w.flash = LIGHTNING_FRAMES; w.flashT = randInt(w.rng, ...LIGHTNING_EVERY); }
}

export const windNow = (w) => (w && w.active ? w.wind : 0);
export const visNow = (w) => (w && w.active && w.row.vis && w.flash === 0 ? w.row.vis : Infinity);
export const sightVis = (w) => (w && w.active && w.row.vis ? w.row.vis : Infinity); // robots: lightning doesn't count
export const iceOn = (w) => !!(w && w.active && w.row.ice);

// The world x past which a player sees nothing (Infinity when clear). flash: false for the robots.
export function viewEdgeX(scrollX, pip, w, { flash = true } = {}) {
  const vis = flash ? visNow(w) : sightVis(w);
  return vis === Infinity ? Infinity : scrollX + pip.x + pip.w + vis;
}
