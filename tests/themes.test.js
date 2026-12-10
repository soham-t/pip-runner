import { test, assert } from './harness.js';
import { THEMES, drawBackdrop, drawScene, drawTerrain } from '../js/themes.js';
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
  const a = canvas(); drawBackdrop(a, 0, 0, 0);
  const b = canvas(); drawBackdrop(b, 2, 0, 0);
  const m = canvas(); drawScene(m, 0, 2, 0.5, 0, 0);
  const mid = px(m, 480, 30);
  assert(mid !== px(a, 480, 30) && mid !== px(b, 480, 30), 'half-way colour differs from both ends');
  const end = canvas(); drawScene(end, 0, 2, 1, 0, 0);
  assert(px(end, 480, 30) === px(b, 480, 30), 'fully faded = new backdrop');
});

test('themes: fading into the night world blends the moon, not just the sky', () => {
  const a = canvas(); drawBackdrop(a, 0, 0, 0);
  const b = canvas(); drawBackdrop(b, 2, 0, 0);
  const m = canvas(); drawScene(m, 0, 2, 0.5, 0, 0);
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
