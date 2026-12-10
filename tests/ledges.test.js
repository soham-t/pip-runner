// Solid brick ledges (spec §5.1): bonk from below, a front-face hit costs a life, top and under are safe.
import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step } from './headless.js';
import { ledgeContact } from '../js/physics.js';
import { createWorld, generateUntil } from '../js/world.js';
import { mulberry32 } from '../js/rng.js';
import { GROUND_Y, PLATFORM_Y, PLATFORM_H, PIP_W, PIP_H, PX_PER_M } from '../js/constants.js';

const L = { x: 1000, y: PLATFORM_Y, w: 200, h: PLATFORM_H, solid: true }; // bottom at 366
const box = (x, y, h = PIP_H) => ({ x, y, w: PIP_W, h });

test('ledges: ledgeContact sees a bonk from below, a face hit, and nothing on top or underneath', () => {
  eq(ledgeContact([L], box(1050, 370), box(1050, 362)).bonk, L, 'head came up through the bottom');
  eq(ledgeContact([L], box(1050, 370), box(1050, 362)).face, null);
  eq(ledgeContact([L], box(960, 320), box(970, 322)).face, L, 'front pushed into the front face');
  const top = ledgeContact([L], box(1050, PLATFORM_Y - PIP_H - 3), box(1050, PLATFORM_Y - PIP_H));
  eq([top.bonk, top.face], [null, null], 'standing on top');
  const under = ledgeContact([L], box(990, GROUND_Y - PIP_H), box(1000, GROUND_Y - PIP_H));
  eq([under.bonk, under.face], [null, null], 'running under it');
  const corner = ledgeContact([L], box(962, 368), box(968, 360));
  eq([corner.bonk, corner.face], [L, null], 'a corner entry from below is a bonk, not a face hit');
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
const ledgeAt = (st, dx, w = 200) => {
  const q = { x: st.scrollX + st.pip.x + dx, y: PLATFORM_Y, w, h: PLATFORM_H, solid: true };
  st.world.platforms.push(q);
  return q;
};

test('ledges: jumping up under a ledge bonks Pip back down at no cost', () => {
  const { r, st } = setUp();
  ledgeAt(st, -100, 2000);
  r.input.press('jump');
  let top = Infinity;
  for (let i = 0; i < 80; i++) { r.game.update(); top = Math.min(top, st.pip.y); }
  eq(top, PLATFORM_Y + PLATFORM_H, 'his head stops at the ledge bottom');
  eq(st.lives, 3);
  assert(st.pip.onGround, 'back on the ground');
});

test('ledges: jumping into a ledge\'s front face costs a life and pushes Pip back', () => {
  const { r, st } = setUp();
  const q = ledgeAt(st, PIP_W + st.speed * 8); // his front reaches the face about 9 frames into the jump, body level with it
  r.input.press('jump');
  let hitAt = -1;
  for (let i = 0; i < 80 && hitAt < 0; i++) { r.game.update(); if (st.lives < 3) hitAt = i; }
  assert(hitAt >= 0, 'he ran into it');
  eq(st.lives, 2);
  assert(st.scrollX + st.pip.x + st.pip.w <= q.x + 1e-6, 'pushed back to the face');
  live(r, 80);
  eq(st.lives, 2, 'one hit only');
});

test('ledges: running under a ledge is safe, and landing on top still works', () => {
  const { r, st } = setUp();
  ledgeAt(st, 40);
  live(r, 90);
  eq(st.lives, 3, 'ran under it');
  const q = ledgeAt(st, -20);
  st.pip.y = q.y - PIP_H - 30; st.pip.vy = 2; st.pip.onGround = false;
  live(r, 20);
  eq([st.pip.onGround, st.pip.y + st.pip.h], [true, q.y], 'standing on it');
});

test('ledges: the course\'s floating platforms are solid; floats are not', () => {
  const w = createWorld(mulberry32(3), { leveled: true });
  generateUntil(w, 20 * 500 * PX_PER_M);
  const plain = w.platforms.filter((p) => !p.kind);
  assert(plain.length > 20 && plain.every((p) => p.solid), 'every brick ledge is solid');
  assert(w.platforms.filter((p) => p.kind).every((p) => !p.solid), 'floats stay one-way');
});
