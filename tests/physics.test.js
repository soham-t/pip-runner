import { test, assert, eq } from './harness.js';
import { aabb, createBody, startJump, stepBody, punchBox, jumpProfile, fallFrames } from '../js/physics.js';
import { mulberry32, randInt } from '../js/rng.js';
import { GROUND_Y, PIP_H, WALL_H, GRUMBLE_H, PLATFORM_Y, PUNCH_REACH } from '../js/constants.js';

test('rng: same seed repeats, randInt stays in range', () => {
  const a = mulberry32(5); const b = mulberry32(5);
  eq([a(), a(), a()], [b(), b(), b()]);
  const r = mulberry32(9);
  for (let i = 0; i < 1000; i++) { const n = randInt(r, 3, 6); assert(n >= 3 && n <= 6, `got ${n}`); }
});

test('physics: aabb overlap, and touching edges do not overlap', () => {
  assert(aabb({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }));
  assert(!aabb({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }));
});

test('physics: body rests on the ground', () => {
  const b = createBody(0, GROUND_Y - PIP_H, 36, PIP_H);
  stepBody(b, false, [GROUND_Y]);
  assert(b.onGround); eq(b.y, GROUND_Y - PIP_H); eq(b.vy, 0);
});

test('physics: body falls when there is no support', () => {
  const b = createBody(0, GROUND_Y - PIP_H, 36, PIP_H);
  for (let i = 0; i < 10; i++) stepBody(b, false, []);
  assert(!b.onGround && b.y > GROUND_Y - PIP_H);
});

test('physics: cannot jump in mid-air', () => {
  const b = createBody(0, GROUND_Y - PIP_H, 36, PIP_H);
  assert(startJump(b));
  stepBody(b, true, [GROUND_Y]);
  assert(!startJump(b));
});

test('physics: holding jump goes higher than tapping', () => {
  const full = jumpProfile(true); const short = jumpProfile(false);
  assert(full.maxHeight > 130 && full.maxHeight < 145, `full ${full.maxHeight}`);
  assert(short.maxHeight < 100, `short ${short.maxHeight}`);
  assert(full.airFrames >= 40 && full.airFrames <= 50, `air ${full.airFrames}`);
  eq(full.path.length, full.airFrames);
});

test('physics: walls and Grumbles are too tall to jump; platforms are reachable', () => {
  const { maxHeight } = jumpProfile(true);
  assert(maxHeight < WALL_H && maxHeight < GRUMBLE_H);
  assert(maxHeight > GROUND_Y - PLATFORM_Y + 10);
});

test('physics: platforms catch you from above but not from below', () => {
  const top = 300;
  const falling = createBody(0, top - PIP_H - 5, 36, PIP_H);
  for (let i = 0; i < 10; i++) stepBody(falling, false, [top]);
  assert(falling.onGround); eq(falling.y, top - PIP_H);
  const rising = createBody(0, top + 10, 36, PIP_H);
  rising.onGround = true; startJump(rising);
  stepBody(rising, true, [top]);
  assert(!rising.onGround && rising.y < top + 10);
});

test('physics: punch box sits just in front of the body', () => {
  const b = createBody(100, 200, 36, PIP_H);
  const p = punchBox(b);
  eq(p.x, 136); eq(p.w, PUNCH_REACH); assert(p.y > b.y && p.y + p.h < b.y + b.h);
});

test('physics: a surface that rises into falling feet by up to 1 px still catches them', () => {
  const b = createBody(0, 400 - PIP_H + 0.8, 36, PIP_H); // feet 0.8 px below the surface top
  b.vy = 2; b.onGround = false;
  stepBody(b, false, [400]);
  assert(b.onGround && b.y + b.h === 400, 'landed on top');
});

test('physics: a drop from rest takes 33 frames to fall 300 px and 45 to fall 460', () => {
  eq([fallFrames(0), fallFrames(300), fallFrames(460)], [0, 33, 45]);
});
