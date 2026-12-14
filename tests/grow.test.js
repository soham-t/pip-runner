// The power brick, the grow seed and Big Pip (spec §6.1, §6.2).
import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step, fightAt } from './headless.js';
import { mulberry32 } from '../js/rng.js';
import { jumpProfile, stomps } from '../js/physics.js';
import { createWorld, generateUntil, segmentGap, BRICK_W, BRICK_H, BRICK_Y, FULL_JUMP } from '../js/world.js';
import { createSeed, stepSeed } from '../js/grow.js';
import { levelSpec, levelAtX, levelStartX } from '../js/levels.js';
import {
  GROUND_Y, PIP_W, PIP_H, BIG_W, BIG_H, BIG_CROUCH_H, BIG_JUMP_V, WALL_H, GRUMBLE_W, GRUMBLE_H, PLATFORM_Y, PLATFORM_H, PX_PER_M, POINTS, H,
} from '../js/constants.js';

test('grow: one power brick row per level, 100-300 m in, on a calm stretch', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    const rows = w.platforms.filter((p) => p.brick);
    const per = Array(21).fill(0);
    for (const q of rows) {
      const n = levelAtX(q.x);
      per[n]++;
      const m = (q.x - levelStartX(n)) / PX_PER_M;
      assert(m >= 100 && m <= 300, // 200 m + a long segment (steps, pool) that overshoots the mark, + a possible one-stretch wait
         `seed ${seed}: brick ${m.toFixed(0)} m into level ${n}`);
      eq([q.y + q.h, q.w, q.solid, q.glow.x, q.glow.w], [BRICK_Y + BRICK_H, 3 * BRICK_W, true, q.x + BRICK_W, BRICK_W]);
      const L = levelSpec(n);
      const room = segmentGap(L.speed, L.course.react);
      for (const o of [...w.obstacles, ...w.gaps]) {
        assert(o.x + o.w <= q.x - room + 1e-6 || o.x >= q.x + q.w + room - 1e-6, `seed ${seed} level ${n}: hazard near the brick`);
      }
      for (const e of [...w.doors, ...w.items]) {
        assert(e.x + e.w <= q.x - room + 1e-6 || e.x >= q.x + q.w, `seed ${seed} level ${n}: a door or power-up in the stretch into the brick`);
      }
    }
    assert(per.slice(1).every((c) => c <= 1), `seed ${seed}: two bricks in a level`);
    assert(per.slice(1).filter((c) => c === 1).length >= 18, `seed ${seed}: bricks in only ${per.filter((c) => c === 1).length} levels`);
  }
});

test('grow: the row\'s bottom is at y 310: a small jump reaches it, small and big Pip run under it', () => {
  eq(BRICK_Y + BRICK_H, 310);
  assert(GROUND_Y - PIP_H - FULL_JUMP.maxHeight < 310, 'a jump\'s head gets there');
  assert(GROUND_Y - BIG_H > 310, 'big Pip fits under it');
});

test('grow: a seed pops onto the row, slides off at +1.5 px a frame and lands on the ground', () => {
  const brick = { x: 1000, y: BRICK_Y, w: 3 * BRICK_W, h: BRICK_H };
  const sd = createSeed(brick.x + 72, brick.y);
  const sup = () => [GROUND_Y, ...(sd.x + sd.w > brick.x && sd.x < brick.x + brick.w ? [brick.y] : [])];
  let onRow = false;
  for (let i = 0; i < 200; i++) { stepSeed(sd, sup()); if (sd.onGround && sd.y + sd.h === brick.y) onRow = true; }
  assert(onRow, 'it lands on the row first');
  eq([sd.onGround, sd.y + sd.h], [true, GROUND_Y], 'then on the ground');
  eq(sd.x, brick.x + 72 - 12 + 1.5 * 200);
  const lost = createSeed(500, 400);
  for (let i = 0; i < 100; i++) stepSeed(lost, []);
  assert(lost.lost, 'with nothing under it, it falls away');
});

test('grow: big Pip jumps about 205 px, enough for walls and Grumbles', () => {
  const big = jumpProfile(true, BIG_JUMP_V).maxHeight;
  assert(big >= 200 && big <= 215, `apex ${big.toFixed(1)}`);
  assert(big > WALL_H + 20 && big > GRUMBLE_H + 20);
  assert(stomps(GROUND_Y - GRUMBLE_H - 2, { x: 10, y: GROUND_Y - GRUMBLE_H + 3 - BIG_H, w: BIG_W, h: BIG_H, vy: 6 }, { x: 0, y: GROUND_Y - GRUMBLE_H, w: GRUMBLE_W, h: GRUMBLE_H }), 'big Pip stomps');
});

function setUp() {
  const r = headless(1);
  r.game.debug.jumpTo(4, 100);
  clearCourse(r.st);
  r.st.nextFightAt = Infinity;
  r.st.lives = 3; r.st.invuln = 0;
  return { r, st: r.st };
}
const live = (r, frames) => { for (let i = 0; i < frames; i++) r.game.update(); };
const brickOver = (st, dx) => {
  const q = { x: st.scrollX + st.pip.x + dx, y: BRICK_Y, w: 3 * BRICK_W, h: BRICK_H, solid: true, brick: true };
  q.glow = { x: q.x + BRICK_W, w: BRICK_W };
  st.world.platforms.push(q);
  return q;
};
const grow = (st) => st.seeds.push({ ...createSeed(st.scrollX + st.pip.x + st.pip.w / 2, GROUND_Y - 30), vy: 0 });

test('grow: bonking the glowing brick cracks it and frees one seed, and bonks cost nothing', () => {
  const { r, st } = setUp();
  const q = brickOver(st, -BRICK_W - 6 + st.speed * 12); // under the glowing brick as his head reaches y 310, ~11 frames up
  r.input.press('jump'); // held: a tapped hop peaks short of the row
  for (let i = 0; i < 60 && st.seeds.length === 0; i++) r.game.update();
  assert(!st.world.platforms.includes(q), 'the whole row was replaced by its pieces');
  eq(st.seeds.length, 1);
  eq(st.lives, 3, 'bonks cost nothing');
});

test('grow: bonking the left or right brick of the row still shatters the glowing one', () => {
  for (const side of ['left', 'right']) {
    const { r, st } = setUp();
    // brickOver(st, dx) puts the row's left edge dx px right of Pip's left edge (in world x),
    // offset by the distance the row scrolls in the ~12 frames his head takes to reach y 310.
    const dx = side === 'left' ? -6 + st.speed * 12 : -2 * BRICK_W - 6 + st.speed * 12;
    const q = brickOver(st, dx);
    r.input.press('jump');
    for (let i = 0; i < 60 && st.seeds.length === 0; i++) r.game.update();
    eq(st.seeds.length, 1, `${side}: a seed fell out`);
    const rows = st.world.platforms.filter((p) => p.brick);
    eq(rows.length, 2, `${side}: the row split in two`);
    eq(rows.map((p) => [p.x - q.x, p.w, p.glow]), [[0, BRICK_W, null], [2 * BRICK_W, BRICK_W, null]]);
    eq(st.lives, 3, `${side}: bonks cost nothing`);
  }
});

test('grow: a bonk on a row with no glowing brick does nothing more', () => {
  const { r, st } = setUp();
  const q = brickOver(st, -6 + st.speed * 12);
  q.glow = null;
  r.input.press('jump');
  live(r, 60);
  eq([st.seeds.length, st.world.platforms.filter((p) => p.brick).length], [0, 1]);
});

const rowBrick = (x, w) => ({ x, y: BRICK_Y, w, h: BRICK_H, solid: true, brick: true, glow: null });

test("grow: the shattered row's hole is open", () => {
  // Small Pip, jump held, his head centred under the hole as it arrives (the row scrolls ~12 frames first).
  // A solid row stops his head at its bottom (y 310); the hole lets it rise above that. Lives are not asserted:
  // a brick face at the hole's edge is a hit under the existing rule.
  const headTop = (shattered) => {
    const { r, st } = setUp();
    const x = st.scrollX + st.pip.x + 2; // dx 2: the hole is centred over his head when it reaches y 310
    st.world.platforms.push(...(shattered ? [rowBrick(x, BRICK_W), rowBrick(x + 2 * BRICK_W, BRICK_W)] : [rowBrick(x, 3 * BRICK_W)]));
    r.input.press('jump');
    let min = Infinity;
    for (let i = 0; i < 90; i++) { r.game.update(); min = Math.min(min, st.pip.y); }
    return min;
  };
  const solid = headTop(false), hole = headTop(true);
  assert(solid >= BRICK_Y + BRICK_H, `an unshattered row stops his head at its bottom (top ${solid})`);
  assert(hole < BRICK_Y + BRICK_H, `his head rises above y 310 through the hole (top ${hole})`);
});

test('grow: Pip dropped onto a remaining brick stands on it', () => {
  const { r, st } = setUp();
  const piece = rowBrick(st.scrollX + st.pip.x - 6, BRICK_W);
  st.world.platforms.push(piece);
  st.pip.y = BRICK_Y - st.pip.h - 10; st.pip.vy = 0; st.pip.onGround = false;
  let n = 0;
  for (; n < 20 && !st.pip.onGround; n++) r.game.update();
  assert(st.pip.onGround, 'landed');
  eq(st.pip.y, BRICK_Y - st.pip.h, 'feet on the brick top');
  for (let i = 0; i < 6 && piece.x + piece.w - st.scrollX > st.pip.x + 4; i++) {
    r.game.update();
    eq([st.pip.onGround, st.pip.y], [true, BRICK_Y - st.pip.h], `still standing, frame ${i}`);
  }
  eq(st.lives, 3, 'no life lost');
});

test('grow: Big Pip bonking the edge brick loses nothing and does not bonk-loop', () => {
  const { r, st } = setUp();
  // make him big the way the game does: walk into a seed (as tests/cap.test.js setUp does)
  st.seeds.push({ ...createSeed(st.scrollX + st.pip.x + 18, GROUND_Y - 30), vy: 0 });
  r.game.update(); r.game.update();
  eq(st.big, true);
  st.invuln = 0;
  const q = brickOver(st, -6 + st.speed * 10); // Big Pip jumps higher: his head reaches the row sooner
  r.input.press('jump');
  let bonkCx = null;
  for (let i = 0; i < 80 && st.seeds.length === 0; i++) { r.game.update(); bonkCx = st.scrollX + st.pip.x + st.pip.w / 2; }
  assert(bonkCx - q.x >= 0 && bonkCx - q.x < BRICK_W, `bonk came under the left brick (centre ${bonkCx - q.x})`);
  eq([st.seeds.length, st.lives, st.big], [1, 3, true]);
  r.input.release('jump');
  live(r, 120);
  eq(st.lives, 3, 'no bonk loop, no life lost');
});

test('grow: Pip standing on a split piece stays on it', () => {
  // Only Pip bonks, so the game cannot shatter a row he already stands on; check a split piece holds him.
  const { r, st } = setUp();
  const q = brickOver(st, -6 + st.speed * 12);
  r.input.press('jump');
  for (let i = 0; i < 60 && st.seeds.length === 0; i++) r.game.update();
  r.input.release('jump');
  const piece = st.world.platforms.find((p) => p.brick && p.x < q.x + 1);
  piece.x = st.scrollX + st.pip.x - 10; piece.y = GROUND_Y - 160; // a lone piece under his feet
  st.world.platforms = [piece];
  st.pip.y = piece.y - st.pip.h; st.pip.vy = 0; st.pip.onGround = true;
  for (let i = 0; i < 60; i++) { piece.x = st.scrollX + st.pip.x - 10; r.game.update(); }
  eq([st.lives, st.pip.y], [3, piece.y - st.pip.h], 'still standing on the piece');
});

test('grow: end to end, a bonked seed can be walked into and makes Pip big (level 1 and level 12)', () => {
  for (const lvl of [1, 12]) {
    const { r, st } = setUp();
    r.game.debug.jumpTo(lvl, 100);
    clearCourse(st);
    st.nextFightAt = Infinity; st.lives = 3; st.invuln = 0;
    const q = brickOver(st, -BRICK_W - 6 + st.speed * 12);
    r.input.press('jump');
    for (let i = 0; i < 60 && st.seeds.length === 0; i++) r.game.update();
    eq(st.seeds.length, 1, `level ${lvl}: cracked`);
    r.input.release('jump');
    r.input.press('right');
    let n = 0;
    for (; n < 600 && !st.big; n++) {
      if (st.pip.onGround && n % 40 === 0) r.input.press('jump'); else r.input.release('jump');
      r.game.update();
    }
    assert(st.big, `level ${lvl}: Pip never grew`);
    assert(n < 400, `level ${lvl}: took ${n} frames`);
  }
});

test('grow: a hit while big and invulnerable costs nothing: no size, life or gun tier', () => {
  const { r, st } = setUp();
  st.invuln = 120; // e.g. just after a hit
  grow(st); live(r, 2);
  eq(st.big, true);
  st.world.obstacles.push({ type: 'spikes', x: st.scrollX + st.pip.x + 20, y: GROUND_Y - 30, w: 60, h: 30, alive: true, hitPip: false, punchable: false });
  live(r, 2);
  eq([st.big, st.lives], [true, 3]);
  const r2 = headless(1);
  const a = fightAt(r2, 6);
  const s2 = r2.st;
  s2.lives = 3; s2.invuln = 0; a.atk.cd = 1e9;
  grow(s2); live(r2, 2);
  s2.gun = 2; s2.invuln = 120;
  s2.shots.push({ kind: 'blob', x: s2.pip.x + 10, y: GROUND_Y - 24, w: 18, h: 14, vx: 0 });
  live(r2, 1);
  eq([s2.big, s2.lives, s2.gun], [true, 3, 2]);
});

test('grow: touching the seed makes Pip big (49 x 76, feet planted); crouched big Pip is 40 tall', () => {
  const { r, st } = setUp();
  grow(st);
  live(r, 2);
  eq([st.big, st.pip.w, st.pip.h, st.pip.y + st.pip.h], [true, BIG_W, BIG_H, GROUND_Y]);
  r.input.press('crouch'); live(r, 2);
  eq(st.pip.h, BIG_CROUCH_H);
});

test('grow: a hit shrinks big Pip back with no life lost; the next hit costs a life', () => {
  const { r, st } = setUp();
  grow(st); live(r, 2);
  const spike = () => st.world.obstacles.push({ type: 'spikes', x: st.scrollX + st.pip.x + 20, y: GROUND_Y - 30, w: 60, h: 30, alive: true, hitPip: false, punchable: false });
  spike(); live(r, 2);
  eq([st.big, st.lives, st.pip.h], [false, 3, PIP_H]);
  assert(st.invuln > 0, 'invulnerable after shrinking');
  spike(); live(r, 2);
  eq(st.lives, 3, 'still invulnerable');
  st.invuln = 0; spike(); live(r, 2);
  eq(st.lives, 2);
});

test('grow: a fall costs a life and makes big Pip small', () => {
  const { r, st } = setUp();
  grow(st); live(r, 2);
  st.pip.y = H + 10;
  live(r, 1);
  eq([st.lives, st.big, st.pip.h], [2, false, PIP_H]);
});

test('grow: Apple\'s hit shrinks big Pip and drops a gun tier; a seed while big is 1000 points', () => {
  const r = headless(1);
  const a = fightAt(r, 6);
  const st = r.st;
  st.lives = 3; st.invuln = 0; a.atk.cd = 1e9;
  grow(st); live(r, 2);
  st.gun = 2;
  st.shots.push({ kind: 'blob', x: st.pip.x + 10, y: GROUND_Y - 24, w: 18, h: 14, vx: 0 });
  live(r, 1);
  eq([st.big, st.lives, st.gun], [false, 3, 1]);
  st.shots.push({ kind: 'blob', x: st.pip.x + 10, y: GROUND_Y - 24, w: 18, h: 14, vx: 0 });
  live(r, 1);
  eq([st.lives, st.gun], [3, 1], 'invulnerable: no hit lands, no tier lost');
  grow(st); live(r, 2);
  const pts = st.points;
  grow(st); live(r, 2);
  eq([st.big, st.points - pts], [true, POINTS.seed]);
});

test('grow: big Pip stays big when jumped to a later level and through its fight', () => {
  const { r, st } = setUp();
  grow(st); live(r, 2);
  r.game.debug.jumpTo(5, 300);
  clearCourse(st); // no pits on the way: a fall would cost the size
  st.nextFightAt = 4 * 500 + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) step(r);
  eq([st.big, st.pip.h], [true, BIG_H]);
});

test('grow: growing under a ledge is safe (no bonk, face hit or life lost)', () => {
  const { r, st } = setUp();
  st.world.platforms.push({ x: st.scrollX - 200, y: PLATFORM_Y, w: 3000, h: PLATFORM_H, solid: true });
  grow(st); live(r, 30);
  eq([st.big, st.lives, st.pip.y + st.pip.h], [true, 3, GROUND_Y]);
});
