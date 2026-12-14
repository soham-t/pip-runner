import { test, assert, eq } from './harness.js';
import { THEMES, LOOKS, drawBackdrop, drawLevelBackdrop, drawScene, drawTerrain, drawFlash } from '../js/themes.js';
import { WEATHER } from '../js/weather.js';
import { GROUND_Y } from '../js/constants.js';

function canvas() {
  const c = document.createElement('canvas');
  c.width = 960; c.height = 540;
  return c.getContext('2d', { willReadFrequently: true });
}
const px = (ctx, x, y) => [...ctx.getImageData(x, y, 1, 1).data].join(',');
const emptyWorld = { gaps: [], steps: [], platforms: [] };

test('themes: all 10 backdrops paint the sky and look different', () => {
  const seen = new Set();
  THEMES.forEach((t, i) => {
    const ctx = canvas();
    drawBackdrop(ctx, i, 1234, 50);
    for (const [x, y] of [[10, 10], [480, 300], [950, 440]]) assert(ctx.getImageData(x, y, 1, 1).data[3] === 255, `${t.id} left a hole at ${x},${y}`);
    seen.add(px(ctx, 480, 30));
  });
  assert(seen.size >= 9, `only ${seen.size} different skies`);
});

test('themes: the crossfade sits between the two backdrops', () => {
  const a = canvas(); drawLevelBackdrop(a, 1, 0, 0);
  const b = canvas(); drawLevelBackdrop(b, 5, 0, 0);
  const m = canvas(); drawScene(m, 1, 5, 0.5, 0, 0);
  const mid = px(m, 480, 30);
  assert(mid !== px(a, 480, 30) && mid !== px(b, 480, 30), 'half-way colour differs from both ends');
  const end = canvas(); drawScene(end, 1, 5, 1, 0, 0);
  assert(px(end, 480, 30) === px(b, 480, 30), 'fully faded = new backdrop');
});

test('themes: fading into the night world blends the moon, not just the sky', () => {
  const a = canvas(); drawLevelBackdrop(a, 1, 0, 0);
  const b = canvas(); drawLevelBackdrop(b, 5, 0, 0);
  const m = canvas(); drawScene(m, 1, 5, 0.5, 0, 0);
  const [x, y] = [780, 90]; // on the moon, clear of the meadow sun
  const mid = px(m, x, y);
  assert(px(b, x, y) !== px(a, x, y), 'test pixel must differ between the two worlds');
  assert(mid !== px(a, x, y) && mid !== px(b, x, y), 'moon pixel should be a blend at half fade');
});

test('themes: each world paints its own ground, with pits left dark', () => {
  const bodies = new Set();
  THEMES.forEach((t, i) => {
    const ctx = canvas();
    drawTerrain(ctx, { ...emptyWorld, gaps: [{ x: 600, w: 100, kind: 'pit' }] }, 0, i, 0);
    bodies.add(px(ctx, 110, GROUND_Y + 40));
    const pit = ctx.getImageData(650, GROUND_Y + 40, 1, 1).data;
    assert(pit[0] < 60 && pit[1] < 70, `${t.id}: pit should be dark`);
  });
  assert(bodies.size >= 8, `only ${bodies.size} different grounds`);
});

test('themes: raised steps are painted in the ground colours', () => {
  const ctx = canvas();
  drawTerrain(ctx, { ...emptyWorld, steps: [{ x: 300, w: 200, h: 80 }] }, 0, 0, 0);
  assert(ctx.getImageData(400, GROUND_Y - 60, 1, 1).data[3] === 255, 'step body painted');
  assert(ctx.getImageData(100, GROUND_Y - 60, 1, 1).data[3] === 0, 'nothing painted above flat ground');
});

test('themes: water and lava pools are drawn as liquid, not as dark pits', () => {
  const ctx = canvas();
  drawTerrain(ctx, { ...emptyWorld, gaps: [{ x: 100, w: 200, kind: 'water' }, { x: 500, w: 200, kind: 'lava' }] }, 0, 6, 0);
  const water = ctx.getImageData(200, GROUND_Y + 40, 1, 1).data;
  const lava = ctx.getImageData(600, GROUND_Y + 40, 1, 1).data;
  assert(water[2] > 150 && water[2] > water[0], `water should be blue, got ${water}`);
  assert(lava[0] > 200 && lava[0] > lava[2], `lava should be red-orange, got ${lava}`);
});

test('themes: every look id in WEATHER has a look', () => {
  for (const r of WEATHER) assert(LOOKS[r.look], `no look for ${r.look}`);
});

test('themes: the two levels of every world look clearly different', () => {
  for (let world = 0; world < 10; world++) {
    const a = canvas(); drawLevelBackdrop(a, 2 * world + 1, 1234, 50);
    const b = canvas(); drawLevelBackdrop(b, 2 * world + 2, 1234, 50);
    const da = a.getImageData(0, 0, 960, 300).data, db = b.getImageData(0, 0, 960, 300).data;
    let diff = 0;
    for (let i = 0; i < da.length; i += 4) diff += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    const mean = diff / (da.length / 4) / 3;
    assert(mean >= 12, `world ${world}: levels ${2 * world + 1} and ${2 * world + 2} differ by only ${mean.toFixed(1)} per channel`);
  }
});

test('themes: all 20 level looks paint without holes and without throwing', () => {
  for (let n = 1; n <= 20; n++) {
    const ctx = canvas();
    drawLevelBackdrop(ctx, n, 999, 77, 0.8);
    for (const [x, y] of [[10, 10], [480, 300], [950, 440]]) assert(ctx.getImageData(x, y, 1, 1).data[3] === 255, `level ${n} left a hole at ${x},${y}`);
  }
});

test('themes: the level crossfade sits between the two looks', () => {
  const a = canvas(); drawLevelBackdrop(a, 7, 0, 0);
  const b = canvas(); drawLevelBackdrop(b, 8, 0, 0);
  const m = canvas(); drawScene(m, 7, 8, 0.5, 0, 0);
  const [pa, pb, pm] = [a, b, m].map((c) => c.getImageData(480, 40, 1, 1).data);
  for (let k = 0; k < 3; k++) assert(pm[k] >= Math.min(pa[k], pb[k]) - 2 && pm[k] <= Math.max(pa[k], pb[k]) + 2, `channel ${k}`);
});

test('themes: wind leans the weather particles', () => {
  const a = canvas(); drawLevelBackdrop(a, 6, 0, 40, 0);
  const b = canvas(); drawLevelBackdrop(b, 6, 0, 40, 1);
  const da = a.getImageData(0, 0, 960, 460).data, db = b.getImageData(0, 0, 960, 460).data;
  let same = true;
  for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1]) { same = false; break; }
  assert(!same, 'rain should slant differently with wind');
});

test('themes: looks match the spec table (sunbeams L7, fireflies L8, lamps L5, neon L6, torches L19, rainbow L13)', () => {
  const p = (n) => LOOKS[WEATHER[n - 1].look];
  assert(p(7).particles === 'sunbeams' && p(8).particles === 'fireflies', 'L7 sunbeams, L8 fireflies');
  assert(p(5).lamps && p(6).neon && p(19).torches && p(13).rainbow, 'lamps, neon, torches, rainbow');
  assert(!p(5).moon, 'the night backdrop already has the moon');
});

test('themes: lamps, neon and torches scroll with the world', () => {
  for (const n of [5, 6, 19]) {
    const a = canvas(); drawLevelBackdrop(a, n, 0, 0);
    const b = canvas(); drawLevelBackdrop(b, n, 90, 0);
    const da = a.getImageData(0, 0, 960, 460).data, db = b.getImageData(0, 0, 960, 460).data;
    let d = 0;
    for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 2] !== db[i + 2]) d++;
    assert(d > 2000, `level ${n} did not change with scrollX`);
  }
});

test('themes: a wind change of one easing step moves every particle by only a few px', () => {
  // A recording context: the drawing calls' coordinates, in order, for a given wind.
  const record = (n, wind) => {
    const out = [];
    const grad = { addColorStop() {} };
    const ctx = new Proxy({}, {
      get: (_, k) => (k === 'createLinearGradient' ? () => grad : (...a) => { for (const v of a) if (typeof v === 'number') out.push(v); }),
      set: () => true,
    });
    drawLevelBackdrop(ctx, n, 300, 40, wind);
    return out;
  };
  for (const n of [2, 4, 6, 10, 11, 12, 16, 17, 18, 20]) {
    const a = record(n, 0), b = record(n, 0.02), big = record(n, 1);
    eq(a.length, b.length);
    let moved = 0, bigMoved = 0;
    for (let i = 0; i < a.length; i++) { moved = Math.max(moved, Math.abs(a[i] - b[i])); bigMoved = Math.max(bigMoved, Math.abs(a[i] - big[i])); }
    assert(moved <= 4, `level ${n}: one easing step moved something ${moved.toFixed(1)} px`);
    assert(bigMoved >= 15, `level ${n}: wind should lean the particles (moved ${bigMoved.toFixed(1)})`);
  }
});

test('themes: lightning wash brightens the sky but stays below full white', () => {
  const c = canvas(); drawLevelBackdrop(c, 14, 0, 0);
  const before = c.getImageData(480, 40, 1, 1).data.slice();
  drawFlash(c, 8);
  const after = c.getImageData(480, 40, 1, 1).data;
  assert(after[0] > before[0] + 20, 'sky should brighten');
  const w = canvas(); w.fillStyle = '#000'; w.fillRect(0, 0, 960, 540); drawFlash(w, 8);
  assert(w.getImageData(480, 40, 1, 1).data[0] < 140, 'flash alpha stays moderate');
});
