// Crouch (spec §3): ↓ while standing on something; feet stay put, only the top comes down.
import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step } from './headless.js';
import { setSize } from '../js/physics.js';
import { GROUND_Y, PIP_H, CROUCH_H, WALL_W, WALL_H } from '../js/constants.js';

function setUp() {
  const r = headless(1);
  r.game.debug.jumpTo(4, 100);
  clearCourse(r.st);
  r.st.nextFightAt = Infinity;
  return { r, st: r.st };
}

test('crouch: setSize keeps the feet and the left edge where they are', () => {
  const b = { x: 10, y: GROUND_Y - 56, w: 36, h: 56 };
  setSize(b, 36, 34);
  eq([b.x, b.y + b.h, b.h], [10, GROUND_Y, 34]);
  setSize(b, 49, 76);
  eq([b.x, b.y + b.h, b.w, b.h], [10, GROUND_Y, 49, 76]);
});

test('crouch: holding ↓ on the ground crouches Pip to 34 px, feet down, still running', () => {
  const { r, st } = setUp();
  r.input.press('crouch');
  const x0 = st.scrollX;
  step(r, 3);
  eq([st.pip.h, st.pip.y + st.pip.h, st.crouching], [CROUCH_H, GROUND_Y, true]);
  assert(st.scrollX > x0, 'the world keeps scrolling');
  r.input.release('crouch');
  step(r);
  eq([st.pip.h, st.pip.y + st.pip.h, st.crouching], [PIP_H, GROUND_Y, false]);
});

test('crouch: ↓ in the air does nothing; landing with ↓ held crouches on that frame', () => {
  const { r, st } = setUp();
  r.input.press('jump'); step(r); r.input.release('jump');
  r.input.press('crouch');
  step(r, 5);
  eq(st.pip.h, PIP_H, 'standing height in the air');
  for (let i = 0; i < 80 && !st.pip.onGround; i++) step(r);
  eq([st.pip.onGround, st.pip.h, st.pip.y + st.pip.h], [true, CROUCH_H, GROUND_Y]);
});

test('crouch: jumping from a crouch stands Pip up and jumps on the same frame', () => {
  const { r, st } = setUp();
  r.input.press('crouch'); step(r, 2);
  r.input.press('jump'); step(r);
  assert(!st.pip.onGround && st.pip.vy < 0, 'in the air, rising');
  eq(st.pip.h, PIP_H);
});

test('crouch: a crouched Pip can still punch a wall', () => {
  const { r, st } = setUp();
  r.input.press('crouch'); step(r, 2);
  const wall = { type: 'wall', x: st.scrollX + st.pip.x + st.pip.w + 10, y: GROUND_Y - WALL_H, w: WALL_W, h: WALL_H, alive: true, hitPip: false, punchable: true };
  st.world.obstacles.push(wall);
  r.input.press('action'); step(r);
  eq(wall.alive, false);
});

test('crouch: works on a sky-stage cloud too', () => {
  const { r, st } = setUp();
  st.world.doors = [{ x: st.scrollX + st.pip.x + st.speed, y: 0, w: 48, h: 540, used: false }];
  step(r);
  assert(st.bonus, 'in the sky stage');
  r.input.press('crouch'); step(r, 2);
  eq(st.pip.h, CROUCH_H);
});

test('crouch: a crouched Pip keeps riding a bobbing log', () => {
  const { r, st } = setUp();
  const left = st.scrollX + st.pip.x;
  st.world.gaps.push({ x: left - 400, w: 1200, kind: 'water' });
  const log = { x: left - 300, y: 452, w: 2000, h: 16, kind: 'log', bob: true, baseY: 452, phase: 0 };
  st.world.platforms.push(log);
  st.pip.y = log.y - st.pip.h; st.pip.vy = 0; st.pip.onGround = true;
  r.input.press('crouch');
  for (let i = 0; i < 90; i++) {
    step(r);
    assert(st.pip.onGround && Math.abs(st.pip.y + st.pip.h - log.y) < 0.6, `frame ${i}: not riding the log`);
  }
  eq(st.pip.h, CROUCH_H);
});

test('crouch: a crouched Pip keeps riding a drifting sky cloud', () => {
  const { r, st } = setUp();
  st.world.doors = [{ x: st.scrollX + st.pip.x + st.speed, y: 0, w: 48, h: 540, used: false }];
  step(r);
  assert(st.bonus, 'in the sky stage');
  const b = st.bonus;
  const baseY = GROUND_Y - 130;
  const cloud = { x: b.x + st.pip.x - 100, y: baseY, w: 5000, h: 16, drift: true, baseY, phase: 0 };
  b.clouds.push(cloud);
  st.pip.y = cloud.y - st.pip.h; st.pip.vy = 0; st.pip.onGround = true;
  r.input.press('crouch');
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 60; i++) {
    step(r);
    lo = Math.min(lo, cloud.y); hi = Math.max(hi, cloud.y);
    assert(st.pip.onGround && st.pip.h === CROUCH_H, `frame ${i}: not crouched on the cloud`);
    assert(Math.abs(st.pip.y + st.pip.h - cloud.y) < 0.6, `frame ${i}: feet off the cloud`);
  }
  assert(hi - lo > 5, 'the cloud really drifted');
});
