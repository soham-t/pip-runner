import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  nextFightTarget, createApple, appleUpdate, appleHit, appleBox, appleScreenX, creepSpeed,
} from '../js/apple.js';
import {
  APPLE_START_GAP, APPLE_PUSHBACK, APPLE_CARPET_LIFT, PIP_X, PIP_W, PIP_H, GUN_Y_OFFSET, GROUND_Y, APPLE_H, W,
  APPLE_LIFE_MIN, APPLE_LIFE_MAX, APPLE_LIFE_STEP, APPLE_LIFE_CAP,
} from '../js/constants.js';

function landed(seed = 1) {
  const rng = mulberry32(seed);
  const a = createApple(rng);
  let ev = [];
  for (let i = 0; i < 200 && a.state === 'enter'; i++) ev = ev.concat(appleUpdate(a));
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
  eq(a.gap, APPLE_START_GAP); eq(a.lift, APPLE_CARPET_LIFT);
  assert(a.life >= APPLE_LIFE_MIN && a.life <= APPLE_LIFE_MAX, `life ${a.life}`);
  eq(a.maxLife, a.life, 'starts with a full life bar');
  eq(appleScreenX(a), PIP_X + PIP_W + APPLE_START_GAP);
  assert(appleScreenX(a) + 44 < W, 'fully on screen');
  eq(appleBox(a).y, GROUND_Y - APPLE_H - APPLE_CARPET_LIFT);
});

test('apple: if Pip never fires, Apple reaches him in roughly 5–11 seconds', () => {
  const { a, rng } = landed();
  let frames = 0; let ev = [];
  while (!ev.includes('reached') && frames < 2000) { ev = appleUpdate(a); frames++; }
  assert(ev.includes('reached'), 'should reach');
  assert(frames >= 300 && frames <= 650, `took ${frames} frames`);
});

test('apple: steady hits keep Apple away until he flees, then he leaves', () => {
  const { a, rng } = landed(2);
  let ev = []; let f = 0; const seen = new Set();
  while (a.state !== 'gone' && f < 4000) {
    if (f % 11 === 0) appleHit(a);
    ev = appleUpdate(a); ev.forEach((e) => seen.add(e)); f++;
  }
  assert(!seen.has('reached'), 'never reached');
  assert(seen.has('flee') && seen.has('gone'), [...seen].join());
});

test('apple: first fight needs 30-45 hits; each later fight adds 8, capped at 90', () => {
  eq([APPLE_LIFE_MIN, APPLE_LIFE_MAX, APPLE_LIFE_STEP, APPLE_LIFE_CAP], [30, 45, 8, 90]);
  const rng = mulberry32(4);
  for (let i = 0; i < 200; i++) {
    const third = createApple(rng, 2).life;
    assert(third >= 30 + 16 && third <= 45 + 16, `third fight life ${third}`);
    eq(createApple(rng, 20).life, APPLE_LIFE_CAP);
  }
});

test('apple: each hit drains one life; an empty bar makes him flee straight away', () => {
  const { a } = landed();
  a.life = 2; a.maxLife = 40;
  appleHit(a); eq(a.life, 1);
  eq(appleUpdate(a), [], 'still fighting with 1 life left');
  appleHit(a); eq(a.life, 0);
  eq(appleUpdate(a), ['flee']);
  eq(a.state, 'flee');
  assert(!appleHit(a), 'no more hits once he is fleeing'); eq(a.life, 0);
});

test('apple: he no longer leaves on a timer while his life lasts', () => {
  const { a } = landed();
  let ev = [];
  for (let f = 0; f < 60 * 60 && !ev.includes('flee'); f++) {
    a.gap = APPLE_START_GAP; // keep him away without hurting him
    ev = appleUpdate(a);
  }
  eq(a.state, 'fight', 'a whole minute without hits and he is still fighting');
});

test('apple: his position is measured from wherever Pip stands', () => {
  const { a } = landed();
  eq(appleScreenX(a, 300), 300 + PIP_W + a.gap);
  eq(appleBox(a, 300).x, 300 + PIP_W + a.gap);
  eq(appleScreenX(a), PIP_X + PIP_W + a.gap, 'defaults to the usual spot');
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

test('apple: rides a magic carpet and never hops, even over gaps', () => {
  const { a } = landed();
  for (let i = 0; i < 1200 && a.state === 'fight'; i++) {
    const ev = appleUpdate(a);
    assert(!ev.includes('hop'), `hopped at frame ${i}`);
    assert(Math.abs(a.lift - APPLE_CARPET_LIFT) <= 4, `lift ${a.lift} at frame ${i}`);
    a.gap = APPLE_START_GAP;
  }
});

test('apple: shots fired by Pip standing on the ground always line up with Apple', () => {
  const { a } = landed();
  const bulletTop = GROUND_Y - PIP_H + GUN_Y_OFFSET;
  for (let i = 0; i < 600; i++) {
    appleUpdate(a);
    a.gap = APPLE_START_GAP;
    const b = appleBox(a);
    assert(b.y < bulletTop && b.y + b.h > bulletTop + 5, `miss at frame ${i}: apple ${b.y}..${b.y + b.h}`);
  }
});

test('apple: creep speeds up during the fight', () => {
  assert(creepSpeed(0) < creepSpeed(60 * 20));
  assert(creepSpeed(60 * 35) < 40 / 11, 'max tap rate can always out-push creep');
});
