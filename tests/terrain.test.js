import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { GROUND_Y, PIP_X, PIP_W, PIP_H } from '../js/constants.js';
import { levelSpec, levelAtX, levelStartX, GATE_PX, LEVEL_M } from '../js/levels.js';
import { createWorld, generateUntil, hazardSpacing, supportsAt, maxGapWidth, FULL_JUMP } from '../js/world.js';
import { createBody, stepBody } from '../js/physics.js';
import { groundTopAt, faceHit, stepBlocks, STEP_MAX_TOTAL, poolLayout, bobFloats, FLOAT_TOP, FLOAT_BOB } from '../js/terrain.js';
import { headless, step } from './headless.js';

const leveled = (seed, until) => {
  const w = createWorld(mulberry32(seed), { leveled: true });
  generateUntil(w, until);
  return w;
};
// Groups touching step blocks into one formation (up, maybe up again, then down).
export function formations(steps) {
  const out = [];
  for (const q of [...steps].sort((a, b) => a.x - b.x)) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.end - q.x) < 1e-6) { last.blocks.push(q); last.end = q.x + q.w; }
    else out.push({ start: q.x, end: q.x + q.w, blocks: [q] });
  }
  return out;
}

test('terrain: no steps in level 1; steps from level 2', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = leveled(seed, 4 * levelStartX(2));
    assert(w.steps.every((q) => q.x >= levelStartX(2)), `seed ${seed}: a step in level 1`);
    assert(w.steps.length > 0, `seed ${seed}: no steps in levels 2-4`);
  }
});

test('terrain: every step face is within its level cap; tops never above GROUND_Y − 150', () => {
  for (let seed = 1; seed <= 5; seed++) {
    for (const f of formations(leveled(seed, 21 * levelStartX(2)).steps)) {
      const cap = levelSpec(levelAtX(f.start)).stepCap;
      let prev = 0;
      for (const q of f.blocks) {
        assert(q.h - prev <= cap + 1e-6, `seed ${seed}: ${q.h - prev} px face at ${Math.round(q.x)} (cap ${cap})`);
        assert(q.h <= STEP_MAX_TOTAL, `seed ${seed}: step ${q.h} px tall`);
        prev = q.h;
      }
    }
  }
});

test('terrain: each tier is a full spacing long, with run-up and landing room clear', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = leveled(seed, 21 * levelStartX(2));
    const hazards = [...w.gaps, ...w.obstacles, ...w.platforms];
    for (const f of formations(w.steps)) {
      const sp = levelSpec(levelAtX(f.start)).speed;
      for (const q of f.blocks) assert(q.w >= hazardSpacing(sp) - 1e-6, `seed ${seed}: short tier at ${Math.round(q.x)}`);
      const room = sp * FULL_JUMP.airFrames;
      for (const h of hazards) {
        assert(h.x + h.w <= f.start - room || h.x >= f.end + room, `seed ${seed}: hazard at ${Math.round(h.x)} too close to steps ${Math.round(f.start)}-${Math.round(f.end)}`);
      }
    }
  }
});

test('terrain: stepBlocks makes 1 or 2 tiers that go up and come back down', () => {
  const rng = mulberry32(3);
  let twoTier = 0;
  for (let i = 0; i < 200; i++) {
    const b = stepBlocks(rng, 1000, 90, 500);
    assert(b.length === 1 || b.length === 3, `got ${b.length} blocks`);
    if (b.length === 3) { twoTier++; assert(b[1].h > b[0].h && b[2].h === b[0].h, 'up, up, down'); }
    for (let k = 1; k < b.length; k++) eq(b[k].x, b[k - 1].x + b[k - 1].w);
  }
  assert(twoTier > 40 && twoTier < 160, `${twoTier} two-tier formations of 200`);
});

test('terrain: ground height, supports and faces see the steps', () => {
  const w = createWorld(mulberry32(1));
  w.steps.push({ x: 1000, w: 400, h: 60 });
  eq([groundTopAt(w, 999), groundTopAt(w, 1000), groundTopAt(w, 1399), groundTopAt(w, 1400)], [GROUND_Y, GROUND_Y - 60, GROUND_Y - 60, GROUND_Y]);
  assert(supportsAt(w, 1100, 1136).includes(GROUND_Y - 60), 'step top supports Pip');
  eq(faceHit(w, 980, 1016, GROUND_Y), 1000, 'running into the face from the ground');
  eq(faceHit(w, 980, 1016, GROUND_Y - 60), null, 'level with the top: no face');
  eq(faceHit(w, 1380, 1416, GROUND_Y - 60), null, 'dropping down is always safe');
});

function faceAhead(r, h = 60, dist = 40) {
  const st = r.st;
  const faceX = st.scrollX + st.pip.x + st.pip.w + dist;
  st.world.steps.push({ x: faceX, w: 600, h });
  st.world.nextX = faceX + 3000;
  return faceX;
}

test('terrain: running into a step face pushes Pip back without hurting him', () => {
  const r = headless();
  r.game.debug.jumpTo(3, 100);
  const faceX = faceAhead(r);
  const lives = r.st.lives;
  step(r, 20);
  eq(r.st.lives, lives);
  eq(Math.round(r.st.pip.x + r.st.pip.w), Math.round(faceX - r.st.scrollX), 'Pip touches the face');
});

test('terrain: pushed off the left edge costs one life and puts Pip on top of the step', () => {
  const r = headless();
  r.game.debug.jumpTo(3, 100);
  faceAhead(r);
  const lives = r.st.lives;
  step(r, 80);
  eq(r.st.lives, lives - 1);
  eq([r.st.pip.x, r.st.pip.y + r.st.pip.h], [PIP_X, GROUND_Y - 60]);
});

test('terrain: walking into a face during the speed ease after a level mark only pushes', () => {
  const r = headless();
  r.game.debug.jumpTo(2, LEVEL_M - 0.5);
  const faceX = faceAhead(r, 40, 60);
  const lives = r.st.lives;
  r.input.press('right');
  step(r, 30);
  eq(r.st.level, 3);
  eq(r.st.lives, lives);
  eq(Math.round(r.st.pip.x + r.st.pip.w), Math.round(faceX - r.st.scrollX));
});

test('terrain: a jump clears a 90 px face and lands on top', () => {
  const r = headless();
  r.game.debug.jumpTo(9, 100);
  faceAhead(r, 90, 160);
  r.input.press('jump');
  step(r, 60);
  r.input.release('jump');
  eq(r.st.pip.y + r.st.pip.h, GROUND_Y - 90);
  assert(r.st.pip.x === PIP_X, 'not pushed back');
});

test('terrain: water pools from level 13, lava from 17, none before', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const w = leveled(seed, 21 * levelStartX(2));
    for (const g of w.gaps) {
      const n = levelAtX(g.x);
      if (g.kind === 'water') assert(n >= 13 && n <= 16, `seed ${seed}: water in level ${n}`);
      if (g.kind === 'lava') assert(n >= 17, `seed ${seed}: lava in level ${n}`);
    }
    assert(w.gaps.some((g) => g.kind === 'water') && w.gaps.some((g) => g.kind === 'lava'), `seed ${seed}: both kinds appear`);
  }
});

test('terrain: pools are wider than a jump but every hop is within a jump', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = leveled(seed, 21 * levelStartX(2));
    for (const pool of w.gaps.filter((g) => g.kind === 'water' || g.kind === 'lava')) {
      const hopMax = maxGapWidth(levelSpec(levelAtX(pool.x)).speed);
      assert(pool.w <= 2.5 * hopMax + 1e-6, `seed ${seed}: pool ${Math.round(pool.w)} wide`);
      const feet = w.platforms.filter((p) => p.pool === pool).sort((a, b) => a.x - b.x);
      assert(feet.length >= 1, 'at least one foothold');
      let edge = pool.x;
      for (const f of feet) { assert(f.x - edge <= hopMax + 1e-6, `seed ${seed}: hop of ${Math.round(f.x - edge)}`); edge = f.x + f.w; }
      assert(pool.x + pool.w - edge <= hopMax + 1e-6, `seed ${seed}: last hop ${Math.round(pool.x + pool.w - edge)}`);
    }
  }
});

test('terrain: floats match the world: logs and pads, piers and crates, stones', () => {
  const w = leveled(2, 21 * levelStartX(2));
  const kindsIn = (lo, hi) => new Set(w.platforms.filter((p) => p.pool && levelAtX(p.x) >= lo && levelAtX(p.x) <= hi).map((p) => p.kind));
  for (const k of kindsIn(13, 14)) assert(['log', 'pad'].includes(k), `River Delta float ${k}`);
  for (const k of kindsIn(15, 16)) assert(['pier', 'crate'].includes(k), `Docks float ${k}`);
  for (const k of kindsIn(17, 20)) eq(k, 'stone');
  for (const p of w.platforms.filter((q) => q.pool)) eq(p.bob, ['log', 'pad', 'crate'].includes(p.kind), p.kind);
});

test('terrain: poolLayout never goes over its width cap', () => {
  const rng = mulberry32(8);
  for (let i = 0; i < 300; i++) {
    const hop = 180 + rng() * 140;
    const { w, floats } = poolLayout(rng, 0, ['pier', 'crate'], hop, 2.5 * hop);
    assert(w <= 2.5 * hop && floats.length >= 1, `width ${w} for hop ${hop}`);
  }
});

test('terrain: Pip standing on a bobbing log rides it up and down without falling through', () => {
  const w = createWorld(mulberry32(1));
  const log = { x: 1000, y: FLOAT_TOP, w: 80, h: 16, kind: 'log', bob: true, baseY: FLOAT_TOP, phase: 0 };
  w.platforms.push(log);
  w.gaps.push({ x: 900, w: 300, kind: 'water' });
  const body = createBody(0, FLOAT_TOP - PIP_H, PIP_W, PIP_H);
  const left = 1020;
  let lowest = Infinity; let highest = -Infinity;
  for (let clock = 0; clock < 400; clock++) {
    bobFloats(w, clock, body, left);
    stepBody(body, false, supportsAt(w, left, left + PIP_W));
    assert(body.onGround, `fell off at frame ${clock}`);
    eq(Math.round((body.y + body.h) * 1000), Math.round(log.y * 1000), `frame ${clock}`);
    lowest = Math.min(lowest, log.y); highest = Math.max(highest, log.y);
  }
  assert(highest - lowest > 2 * FLOAT_BOB - 0.5, 'the log really bobs +/-6 px');
});

test('terrain: falling into a pool costs a life and respawns Pip past it', () => {
  const r = headless();
  r.game.debug.jumpTo(13, 100);
  const st = r.st;
  const x = st.scrollX + st.pip.x + st.pip.w + 10;
  st.world.gaps.push({ x, w: 400, kind: 'water' });
  st.world.nextX = x + 3000;
  const lives = st.lives;
  step(r, 120);
  eq(st.lives, lives - 1);
  assert(st.scrollX + st.pip.x > x + 400, 'respawned past the pool');
  eq(st.pip.y + st.pip.h, GROUND_Y);
});

// Review focus 1: gates are flat, so a level change never happens over a pool or on a float.
test('terrain: no pool or float ever touches a level gate (so a level change never drops Pip)', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const w = leveled(seed, 21 * levelStartX(2));
    for (let n = 13; n <= 20; n++) {
      const m = (n - 1) * levelStartX(2);
      for (const o of [...w.gaps, ...w.platforms]) {
        assert(o.x + o.w <= m - GATE_PX / 2 || o.x >= m + GATE_PX / 2, `seed ${seed}: ${o.kind ?? 'platform'} at ${Math.round(o.x)} inside gate ${m}`);
      }
    }
  }
});
