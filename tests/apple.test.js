import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  createApple, appleUpdate, appleHit, appleBox, appleScreenX, creepSpeed,
} from '../js/apple.js';
import {
  APPLE_START_GAP, APPLE_PUSHBACK, APPLE_CARPET_LIFT, PIP_X, PIP_W, PIP_H, GUN_Y_OFFSET, GROUND_Y, APPLE_H, W,
  APPLE_LIFE_MIN, APPLE_LIFE_MAX, APPLE_LIFE_CAP, APPLE_CREEP_BASE,
} from '../js/constants.js';
import { levelSpec } from '../js/levels.js';

function landed(seed = 1) {
  const rng = mulberry32(seed);
  const a = createApple(rng);
  let ev = [];
  for (let i = 0; i < 200 && a.state === 'enter'; i++) ev = ev.concat(appleUpdate(a));
  return { a, rng, ev };
}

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

test('apple: if Pip never fires, Apple reaches him in about 4 seconds', () => {
  const { a, rng } = landed();
  let frames = 0; let ev = [];
  while (!ev.includes('reached') && frames < 2000) { ev = appleUpdate(a); frames++; }
  assert(ev.includes('reached'), 'should reach');
  assert(frames >= 210 && frames <= 300, `took ${frames} frames`);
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

test('apple: a level needs 25-35 hits plus its tuned bonus (level 1 adds 4)', () => {
  eq([APPLE_LIFE_MIN, APPLE_LIFE_MAX, APPLE_LIFE_CAP], [25, 35, 50]);
  const rng = mulberry32(4);
  for (let i = 0; i < 200; i++) {
    const one = createApple(rng, levelSpec(1).apple).life;
    const bonus1 = levelSpec(1).apple.lifeBonus;
    assert(one >= 25 + bonus1 && one <= 35 + bonus1, `level 1 life ${one}`);
    const five = createApple(rng, levelSpec(5).apple).life;
    const bonus = levelSpec(5).apple.lifeBonus;
    assert(five >= 25 + bonus && five <= 35 + bonus, `level 5 life ${five}`);
  }
});

test('apple: his creep speed comes from the level', () => {
  const a = createApple(mulberry32(1), levelSpec(20).apple);
  eq(a.creep, levelSpec(20).apple.creep);
  assert(creepSpeed(0, a.creep) > creepSpeed(0, levelSpec(1).apple.creep), 'faster than level 1');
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

test('apple: creep speeds up only gently during the fight', () => {
  assert(creepSpeed(0) < creepSpeed(60 * 20));
  assert(creepSpeed(60 * 20) - creepSpeed(0) <= 0.25, 'no more than 0.25 px/frame faster after 20 s');
});

// Fire as fast as the gun allows (one hit every 11 frames) or slower, and track Apple.
function duel(life, every) {
  const { a } = landed(6);
  a.life = life; a.maxLife = life;
  let f = 0; let ev = []; let at3s = null; let closest = a.gap;
  while (a.state === 'fight' && f < 4000) {
    if (every && f % every === 0) appleHit(a);
    ev = appleUpdate(a); f++;
    if (f === 180) at3s = a.gap;
    closest = Math.min(closest, a.gap);
    if (ev.includes('reached')) break;
  }
  return { reached: ev.includes('reached'), fled: a.state === 'flee', at3s, closest };
}

test('apple: he keeps coming even while every shot hits, but full fire still wins', () => {
  eq([APPLE_CREEP_BASE, APPLE_PUSHBACK], [2.4, 18]);
  const first = duel(30, 11);
  assert(first.at3s <= APPLE_START_GAP - 120, `only ${Math.round(APPLE_START_GAP - first.at3s)} px closer after 3 s`);
  assert(first.fled && !first.reached, 'full fire drives him off');
  const hardest = duel(APPLE_LIFE_CAP, 11);
  assert(hardest.fled && hardest.closest > 100, `hardest fight is winnable with full fire (closest ${Math.round(hardest.closest)} px)`);
});

test('apple: firing only half the time lets him reach Pip', () => {
  const half = duel(30, 22);
  assert(half.reached, 'half-rate fire loses');
});

test('apple: armour takes the hits first and halves the pushback', () => {
  const { a } = landed(3);
  a.armour = 3; a.maxArmour = 3; a.gap = 100;
  const life = a.life;
  eq(appleHit(a), 'armour');
  eq([a.armour, a.life, a.gap], [2, life, 100 + APPLE_PUSHBACK / 2]);
  eq(appleHit(a, 2), 'armourBroken', 'a 2-damage shot takes 2 plates');
  eq(a.armour, 0);
  a.gap = 100;
  eq(appleHit(a), 'hit');
  eq([a.life, a.gap], [life - 1, 100 + APPLE_PUSHBACK]);
  a.gap = 100;
  appleHit(a, 2, 1.5);
  eq([a.life, a.gap], [life - 3, 100 + APPLE_PUSHBACK * 1.5]);
});
