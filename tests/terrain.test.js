import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { GROUND_Y, PIP_X, PIP_W } from '../js/constants.js';
import { levelSpec, levelAtX } from '../js/levels.js';
import { createWorld, generateUntil, hazardSpacing, supportsAt, FULL_JUMP } from '../js/world.js';
import { groundTopAt, faceHit, stepBlocks, STEP_MAX_TOTAL } from '../js/terrain.js';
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
    const w = leveled(seed, 4 * 50000);
    assert(w.steps.every((q) => q.x >= 50000), `seed ${seed}: a step in level 1`);
    assert(w.steps.length > 0, `seed ${seed}: no steps in levels 2-4`);
  }
});

test('terrain: every step face is within its level cap; tops never above GROUND_Y − 150', () => {
  for (let seed = 1; seed <= 5; seed++) {
    for (const f of formations(leveled(seed, 21 * 50000).steps)) {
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
    const w = leveled(seed, 21 * 50000);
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
  r.game.debug.jumpTo(2, 999.5);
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
