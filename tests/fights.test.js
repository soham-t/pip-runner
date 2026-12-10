import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { levelSpec, fightAtM } from '../js/levels.js';
import { createWorld, generateUntil, clearHazardsBeyond, maxGapWidth, widthSpeedAt } from '../js/world.js';
import { GROUND_Y } from '../js/constants.js';
import { headless, step, fightAt } from './headless.js';

test('fights: Apple comes better prepared level by level', () => {
  const A = (n) => levelSpec(n).apple;
  eq([4, 5].map((n) => A(n).shoots), [false, true]);
  eq([2, 3].map((n) => A(n).boosters), [false, true]);
  eq([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((n) => A(n).armour), [0, 16, 0, 17, 0, 18, 0, 19, 0, 20, 21, 21, 22]);
  eq([12, 13].map((n) => A(n).mixed), [false, true]);
  eq([16, 17].map((n) => A(n).warn), [30, 22]);
  eq([A(1).creep, A(20).creep], [2.4, 2.8]);
  eq([A(1).lifeBonus, A(11).lifeBonus, A(1).lifeCap], [0, 15, 50]);
});

test('fights: each level has one fight 450-600 m into it', () => {
  const rng = mulberry32(3);
  for (let i = 0; i < 500; i++) {
    const n = 1 + (i % 20);
    const m = fightAtM(rng, n);
    assert(m >= (n - 1) * 1000 + 450 && m <= (n - 1) * 1000 + 600, `level ${n}: ${m} m`);
  }
});

test('fights: a run starts with the level 1 fight booked; finishing a fight books the next level', () => {
  const r = headless(4);
  assert(r.st.nextFightAt >= 450 && r.st.nextFightAt <= 600, `first fight at ${r.st.nextFightAt} m`);
  const a = fightAt(r, 4);
  eq(r.st.fightLevel, 4);
  eq(a.creep, levelSpec(4).apple.creep);
  assert(a.life >= 25 + 5 && a.life <= 35 + 5, `level 4 Apple has ${a.life} life`);
  a.life = 0;
  for (let i = 0; i < 400 && r.st.fight !== 'none'; i++) step(r);
  eq(r.st.fight, 'none');
  assert(r.st.nextFightAt >= 4450 && r.st.nextFightAt <= 4600, `next fight at ${r.st.nextFightAt} m`);
});

test('fights: the fight starts as soon as Pip passes the booked distance', () => {
  const r = headless();
  r.game.debug.jumpTo(6, 440);
  r.st.nextFightAt = 5000 + 441;
  step(r, Math.ceil((1 * 50) / r.st.speed) - 1);
  eq(r.st.fight, 'none');
  step(r, 2);
  eq(r.st.fight, 'warn');
});

test('fights: arenas have only small pits, platforms and coins', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 12 * 50000 + 2000);
    const from = w.nextX;
    w.spawnHazards = false;
    generateUntil(w, from + 30000);
    const after = (o) => o.x >= from;
    assert(!w.steps.some(after) && !w.obstacles.some(after) && !w.items.some(after) && !w.doors.some(after), `seed ${seed}: hazards in the arena`);
    for (const g of w.gaps.filter(after)) {
      assert(!g.kind || g.kind === 'pit', `seed ${seed}: a ${g.kind} pool in the arena`);
      assert(g.w <= 0.6 * maxGapWidth(widthSpeedAt(g.x)) || g.w === 60, `seed ${seed}: arena pit ${Math.round(g.w)} wide`);
    }
  }
});

test('fights: clearing for an arena removes steps, pools and pick-ups ahead, but keeps a started pool whole', () => {
  const w = createWorld(mulberry32(1), { leveled: true });
  const started = { x: 900, w: 400, kind: 'water' };
  const ahead = { x: 2000, w: 400, kind: 'lava' };
  w.gaps.push(started, ahead, { x: 3000, w: 80, kind: 'pit' });
  w.platforms.push({ x: 1150, y: 450, w: 60, h: 16, kind: 'log', pool: started }, { x: 2150, y: 450, w: 60, h: 16, kind: 'stone', pool: ahead });
  w.steps.push({ x: 500, w: 400, h: 40 }, { x: 1500, w: 400, h: 40 });
  w.items.push({ x: 1700, y: 300, w: 30, h: 30, kind: 'star', taken: false });
  w.doors.push({ x: 1800, y: 280, w: 48, h: 64, used: false });
  clearHazardsBeyond(w, 1000);
  eq(w.gaps.map((g) => g.x), [900, 3000], 'started pool and plain pits stay');
  eq(w.platforms.map((p) => p.x), [1150], 'the started pool keeps its log');
  eq(w.steps.map((q) => q.x), [500]);
  eq([w.items.length, w.doors.length], [0, 0]);
});

test('fights: the warning waits until steps on screen have passed Pip', () => {
  const r = headless();
  r.game.debug.jumpTo(3, 300);
  const st = r.st;
  st.world.steps.push({ x: st.scrollX, w: 900, h: 40 }); // Pip is standing on it
  st.pip.y = GROUND_Y - 40 - st.pip.h;
  st.nextFightAt = 2000 + 300.1;
  step(r, 130);
  eq(st.fight, 'warn', 'still warning while the step is ahead');
  for (let i = 0; i < 400 && st.fight === 'warn'; i++) step(r);
  eq(st.fight, 'fight');
});
