import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  nextFightTarget, createApple, appleUpdate, appleHit, appleBox, appleScreenX, creepSpeed,
} from '../js/apple.js';
import { APPLE_START_GAP, APPLE_PUSHBACK, PIP_X, PIP_W, GROUND_Y, APPLE_H, W } from '../js/constants.js';

function landed(seed = 1) {
  const rng = mulberry32(seed);
  const a = createApple(rng);
  let ev = [];
  for (let i = 0; i < 200 && a.state === 'enter'; i++) ev = ev.concat(appleUpdate(a, rng, false));
  return { a, rng, ev };
}

test('apple: fight targets follow the spec ranges', () => {
  const rng = mulberry32(3);
  for (let i = 0; i < 500; i++) {
    const first = nextFightTarget(rng, true, 0); assert(first >= 25 && first <= 40, `first ${first}`);
    const later = nextFightTarget(rng, false, 0); assert(later >= 30 && later <= 60, `later ${later}`);
    const fast = nextFightTarget(rng, false, 20); assert(fast >= 21 && fast <= 42, `fast ${fast}`);
  }
});

test('apple: drops in, lands, and starts at the start distance', () => {
  const { a, ev } = landed();
  eq(a.state, 'fight'); assert(ev.includes('landed'));
  eq(a.gap, APPLE_START_GAP); eq(a.lift, 0);
  assert(a.duration >= 20 * 60 && a.duration <= 35 * 60, `duration ${a.duration}`);
  eq(appleScreenX(a), PIP_X + PIP_W + APPLE_START_GAP);
  assert(appleScreenX(a) + 44 < W, 'fully on screen');
  eq(appleBox(a).y, GROUND_Y - APPLE_H);
});

test('apple: if Pip never fires, Apple reaches him in roughly 5–11 seconds', () => {
  const { a, rng } = landed();
  let frames = 0; let ev = [];
  while (!ev.includes('reached') && frames < 2000) { ev = appleUpdate(a, rng, false); frames++; }
  assert(ev.includes('reached'), 'should reach');
  assert(frames >= 300 && frames <= 650, `took ${frames} frames`);
});

test('apple: steady hits keep Apple away until he flees, then he leaves', () => {
  const { a, rng } = landed(2);
  let ev = []; let f = 0; const seen = new Set();
  while (a.state !== 'gone' && f < 4000) {
    if (f % 11 === 0) appleHit(a);
    ev = appleUpdate(a, rng, false); ev.forEach((e) => seen.add(e)); f++;
  }
  assert(!seen.has('reached'), 'never reached');
  assert(seen.has('flee') && seen.has('gone'), [...seen].join());
});

test('apple: a hit pushes back 40px, capped at the start distance', () => {
  const { a } = landed();
  a.gap = 100; assert(appleHit(a)); eq(a.gap, 100 + APPLE_PUSHBACK);
  a.gap = APPLE_START_GAP - 10; appleHit(a); eq(a.gap, APPLE_START_GAP);
  eq(a.hits, 2);
});

test('apple: hits do nothing while entering or fleeing', () => {
  const rng = mulberry32(1);
  const a = createApple(rng);
  a.gap = 100; assert(!appleHit(a)); eq(a.gap, 100);
  a.state = 'flee'; assert(!appleHit(a));
});

test('apple: hops on a timer and immediately over a gap, then lands', () => {
  const { a, rng } = landed();
  const ev = appleUpdate(a, rng, true);
  assert(ev.includes('hop'));
  let maxLift = 0; let f = 0;
  do { appleUpdate(a, rng, false); maxLift = Math.max(maxLift, a.lift); f++; } while (a.lift > 0 && f < 200);
  assert(maxLift > 60 && maxLift < 120, `lift ${maxLift}`);
  const { a: b, rng: r2 } = landed(4);
  let hopped = false;
  for (let i = 0; i < 200; i++) if (appleUpdate(b, r2, false).includes('hop')) hopped = true;
  assert(hopped, 'timer hop within 200 frames');
});

test('apple: creep speeds up during the fight', () => {
  assert(creepSpeed(0) < creepSpeed(60 * 20));
  assert(creepSpeed(60 * 35) < 40 / 11, 'max tap rate can always out-push creep');
});
