import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  LEVEL_M, LEVEL_COUNT, GATE_PX, WORLDS, COURSE_TUNE, APPLE_TUNE, levelAt, levelAtX, levelStartX, levelSpec,
} from '../js/levels.js';
import { THEMES } from '../js/themes.js';
import { createWorld, generateUntil, maxGapWidth, nextGateX, widthSpeedAt } from '../js/world.js';
import { PX_PER_M } from '../js/constants.js';

const LV = LEVEL_M * PX_PER_M; // one level in px

test('levels: 20 levels of 500 m, speed rising 4.6 → 9.7', () => {
  eq([LEVEL_M, LEVEL_COUNT, GATE_PX], [500, 20, 400]);
  let prev = 0;
  for (let n = 1; n <= 20; n++) {
    const L = levelSpec(n);
    assert(L.speed > prev, `speed must rise at level ${n}`);
    prev = L.speed;
  }
  eq([levelSpec(1).speed, levelSpec(20).speed], [4.6, 9.7]);
  assert(!('spacing' in levelSpec(1)), 'spacing is gone: COURSE_TUNE.react sets the room now');
});

test('levels: speed steps up every level, 4.6 at L1 to 5.4 at L5, then 4 + 0.3 (n - 1)', () => {
  eq([1, 2, 3, 4, 5].map((n) => levelSpec(n).speed), [4.6, 4.8, 5.0, 5.2, 5.4]);
  for (let n = 6; n <= 20; n++) eq(levelSpec(n).speed, +(4 + 0.3 * (n - 1)).toFixed(2));
  for (let n = 2; n <= 20; n++) assert(levelSpec(n).speed > levelSpec(n - 1).speed, `level ${n} not faster`);
});

test('levels: every L1-5 Apple row is harder than the one before (creep, life, attack)', () => {
  for (let n = 2; n <= 5; n++) {
    const a = APPLE_TUNE[n - 2], b = APPLE_TUNE[n - 1];
    assert(b.creep >= a.creep && b.lifeBonus > a.lifeBonus && b.atk[0] < a.atk[0], `level ${n} is not a step up`);
  }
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
  eq([levelAt(0), levelAt(499.9), levelAt(500), levelAt(9999), levelAt(25000)], [1, 1, 2, 20, 20]);
  eq(levelAtX(25000), 2);
  eq([levelStartX(1), levelStartX(3)], [0, 50000]);
});

const leveled = (seed, until) => {
  const w = createWorld(mulberry32(seed), { leveled: true });
  generateUntil(w, until);
  return w;
};
const spanOf = (o) => [o.x, o.x + o.w];

test('levels: every level mark has a 400 px flat, safe gate', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const w = leveled(seed, 6 * LV);
    for (let k = 1; k <= 5; k++) {
      const m = k * LV;
      const things = [...w.gaps, ...w.obstacles, ...w.platforms, ...w.steps, ...w.items, ...w.doors];
      for (const o of things) {
        const [a, b] = spanOf({ x: o.x, w: o.w ?? 40 });
        assert(b <= m - GATE_PX / 2 || a >= m + GATE_PX / 2, `seed ${seed}: something at ${Math.round(a)} inside the gate at ${m}`);
      }
    }
  }
  eq(nextGateX(10), 25000);
  eq(nextGateX(499999), 500000);
  eq(nextGateX(500001), Infinity);
});

test('levels: pits stay clearable while Pip speeds up after a level mark', () => {
  eq(widthSpeedAt(LV + 100), levelSpec(1).speed, 'just after the mark: the slower speed');
  eq(widthSpeedAt(LV + 5000), levelSpec(2).speed);
  for (let seed = 1; seed <= 3; seed++) {
    for (const g of leveled(seed, 21 * LV).gaps) {
      if (g.kind && g.kind !== 'pit') continue;
      assert(g.w <= maxGapWidth(widthSpeedAt(g.x)) + 1e-6, `seed ${seed}: pit of ${g.w} at ${g.x}`);
    }
  }
});

test('themes: one backdrop per world, in the same order', () => {
  eq(THEMES.map((t) => t.id), WORLDS.map((w) => w.id));
  for (const t of THEMES) assert(typeof t.back === 'function' && t.ground.top && t.ground.body && t.ground.line, t.id);
});

test('levels: COURSE_TUNE has a row per level; react falls to 12, shares rise, hearts get rarer', () => {
  eq(COURSE_TUNE.length, 20);
  for (let n = 1; n <= 20; n++) eq(levelSpec(n).course, COURSE_TUNE[n - 1], `level ${n} reads its row`);
  const col = (k) => COURSE_TUNE.map((row) => row[k]);
  // Levels-and-weather spec §2.2: levels 1-5 step up every level from a harder start (level 1 was
  // react 40, hazardShare 0.73, with levels 1-3 alike and no chains before level 4).
  eq([COURSE_TUNE[0].chain, COURSE_TUNE[0].chainMax, COURSE_TUNE[0].flyerShare], [0, 0, 0], 'level 1 has no chains and no flyers');
  assert(COURSE_TUNE[0].react < 40 && COURSE_TUNE[0].hazardShare > 0.73, 'level 1 is harder than the old level 1');
  assert(col('chain')[1] > 0, 'chains from level 2');
  for (let i = 1; i < 5; i++) {
    const [a, b] = [COURSE_TUNE[i - 1], COURSE_TUNE[i]];
    assert(b.react < a.react || b.hazardShare > a.hazardShare || b.chain > a.chain || b.flyerShare > a.flyerShare, `level ${i + 1} is no harder than level ${i}`);
  }
  for (let i = 1; i < 20; i++) {
    assert(col('react')[i] <= col('react')[i - 1], `react rises at level ${i + 1}`);
    for (const k of ['hazardShare', 'chain', 'chainMax', 'punchShare']) assert(col(k)[i] >= col(k)[i - 1], `${k} drops at level ${i + 1}`);
    assert(col('heartShare')[i] <= col('heartShare')[i - 1], `heartShare rises at level ${i + 1}`);
  }
  assert(col('react').every((r) => r >= 12), 'react never below 12 frames');
  for (let n = 2; n <= 20; n++) {
    const m = COURSE_TUNE[n - 1].chainMax;
    assert(m >= 2 && m <= 4, `chainMax ${m} at level ${n}`);
  }
  assert(col('hazardShare')[19] >= 0.85 && col('hazardShare')[19] <= 0.95, 'level 20 is nearly all hazards');
});
