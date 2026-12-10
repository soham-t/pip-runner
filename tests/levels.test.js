import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  LEVEL_M, LEVEL_COUNT, GATE_PX, WORLDS, levelAt, levelAtX, levelStartX, levelSpec,
} from '../js/levels.js';
import { THEMES } from '../js/themes.js';
import { createWorld, generateUntil, maxGapWidth, nextGateX, widthSpeedAt } from '../js/world.js';

test('levels: 20 levels of 1 km, speed rising 4.0 → 9.7, spacing 1.6 → 1.0', () => {
  eq([LEVEL_M, LEVEL_COUNT, GATE_PX], [1000, 20, 400]);
  let prev = 0;
  for (let n = 1; n <= 20; n++) {
    const L = levelSpec(n);
    assert(L.speed > prev, `speed must rise at level ${n}`);
    prev = L.speed;
  }
  eq([levelSpec(1).speed, levelSpec(20).speed], [4, 9.7]);
  eq([levelSpec(1).spacing, levelSpec(8).spacing, levelSpec(16).spacing, levelSpec(20).spacing], [1.6, 1.32, 1, 1]);
});

test('levels: 10 worlds, a new one every 2 levels', () => {
  eq(WORLDS.map((w) => w.id), ['meadow', 'sunset', 'night', 'forest', 'desert', 'snow', 'river', 'docks', 'volcano', 'fortress']);
  for (let n = 1; n <= 20; n++) eq(levelSpec(n).world, Math.floor((n - 1) / 2), `level ${n}`);
  eq(levelSpec(19).worldName, "Apple's Fortress");
});

test('levels: step caps, pools and floats switch on at the right levels', () => {
  eq([1, 2, 3, 8, 9, 20].map((n) => levelSpec(n).stepCap), [0, 40, 70, 70, 90, 90]);
  eq([12, 13, 16, 17, 20].map((n) => levelSpec(n).pool), [null, 'water', 'water', 'lava', 'lava']);
  eq(levelSpec(13).floatKinds, ['log', 'pad']);
  eq(levelSpec(15).floatKinds, ['pier', 'crate']);
  eq(levelSpec(18).floatKinds, ['stone']);
  eq([levelSpec(11).barrelSkin, levelSpec(15).barrelSkin, levelSpec(1).barrelSkin], ['snowball', 'crate', 'barrel']);
});

test('levels: distance → level, capped at 20', () => {
  eq([levelAt(0), levelAt(999.9), levelAt(1000), levelAt(19999), levelAt(25000)], [1, 1, 2, 20, 20]);
  eq(levelAtX(50000), 2);
  eq([levelStartX(1), levelStartX(3)], [0, 100000]);
});

const leveled = (seed, until) => {
  const w = createWorld(mulberry32(seed), { leveled: true });
  generateUntil(w, until);
  return w;
};
const spanOf = (o) => [o.x, o.x + o.w];

test('levels: every level mark has a 400 px flat, safe gate', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const w = leveled(seed, 6 * 50000);
    for (let k = 1; k <= 5; k++) {
      const m = k * 50000;
      const things = [...w.gaps, ...w.obstacles, ...w.platforms, ...w.steps, ...w.items, ...w.doors];
      for (const o of things) {
        const [a, b] = spanOf({ x: o.x, w: o.w ?? 40 });
        assert(b <= m - GATE_PX / 2 || a >= m + GATE_PX / 2, `seed ${seed}: something at ${Math.round(a)} inside the gate at ${m}`);
      }
    }
  }
  eq(nextGateX(10), 50000);
  eq(nextGateX(999999), 1000000);
  eq(nextGateX(1000001), Infinity);
});

test('levels: pits stay clearable while Pip speeds up after a level mark', () => {
  eq(widthSpeedAt(50000 + 100), levelSpec(1).speed, 'just after the mark: the slower speed');
  eq(widthSpeedAt(50000 + 5000), levelSpec(2).speed);
  for (let seed = 1; seed <= 3; seed++) {
    for (const g of leveled(seed, 21 * 50000).gaps) {
      if (g.kind && g.kind !== 'pit') continue;
      assert(g.w <= maxGapWidth(widthSpeedAt(g.x)) + 1e-6, `seed ${seed}: pit of ${g.w} at ${g.x}`);
    }
  }
});

test('themes: one backdrop per world, in the same order', () => {
  eq(THEMES.map((t) => t.id), WORLDS.map((w) => w.id));
  for (const t of THEMES) assert(typeof t.back === 'function' && t.ground.top && t.ground.body && t.ground.line, t.id);
});
