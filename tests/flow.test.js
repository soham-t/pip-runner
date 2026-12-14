import { test, assert, eq } from './harness.js';
import { levelSpec, levelStartX, LEVEL_M, FIGHT_AT_M } from '../js/levels.js';
import { createGame } from '../js/game.js';
import { createInput } from '../js/input.js';
import { LIVES } from '../js/constants.js';
import { headless, step } from './headless.js';

// World and fight of seed 11 at level 1. Recorded before Task 3 (start level 1 unchanged); re-recorded
// in Task 4, when level 1's speed rose from 4 to 4.6 and gaps came out wider (it was
// [269,30750,8050,15050,[["spikes",2444],["spikes",2919]],[[1955,80]]]), and in Task 8, when level 1's
// course row took the spec's REACT 30 (was 40) and HAZARD_SHARE 0.8 (was 0.73). REACT alone moves
// it: the clear run after each segment is a full jump plus REACT frames, so hazards come sooner (it was
// [269,30750,8050,15050,[["spikes",2649],["spikes",3186]],[[2086,92]]]).
const FINGERPRINT_SEED_11 = '[269,30750,8050,15050,[["spikes",2511],["spikes",3002]],[[1994,92]]]';

test('flow: crossing a level mark raises the level and celebrates; Pip never stops', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 10);
  let prev = r.st.scrollX;
  for (let i = 0; i < 240; i++) {
    step(r);
    assert(r.st.scrollX > prev, `Pip stopped at frame ${i}`);
    eq(r.game.phase, 'run');
    prev = r.st.scrollX;
  }
  eq(r.st.level, 2);
  assert(r.st.levelPop && r.st.levelPop.n === 2 && r.st.levelPop.name === 'Sunny Meadow', 'pop-up shows');
  step(r, 150);
  eq(r.st.levelPop, null, 'pop-up fades after 150 frames');
});

test('flow: speed eases up to the new level over 180 frames, never dropping', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 1);
  let last = r.st.speed;
  for (let i = 0; i < 260; i++) { step(r); assert(r.st.speed >= last - 1e-9, 'speed never drops'); last = r.st.speed; }
  eq(+r.st.speed.toFixed(6), levelSpec(2).speed);
});

test('flow: the backdrop crossfades only when the world changes', () => {
  const a = headless();
  a.game.debug.jumpTo(1, LEVEL_M - 1); step(a, 30);
  eq([a.st.theme, a.st.themeFrom], [0, null], 'level 1 → 2 keeps the Sunny Meadow');
  const b = headless();
  b.game.debug.jumpTo(2, LEVEL_M - 1); step(b, 30);
  eq([b.st.theme, b.st.themeFrom], [1, 0], 'level 2 → 3 fades into Sunset Hills');
  step(b, 120);
  eq(b.st.themeFrom, null, 'fade done after 120 frames');
});

test('flow: the level change waits while a fight is on', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 1);
  r.st.fight = 'hold'; // anything but 'none'
  step(r, 60);
  eq(r.st.level, 1);
  r.st.fight = 'none';
  step(r);
  eq(r.st.level, 2);
});

test('flow: a run started at level N begins there — no intro, its speed, world and fight booked', () => {
  for (const n of [1, 6, 14]) {
    const levels = [];
    const g = createGame(null, createInput(), { onGameOver() {}, onLevel: (k) => levels.push(k) });
    g.start('Bot', 7, n);
    const st = g.debug.state;
    eq([st.level, st.scrollX, st.speed, st.theme], [n, levelStartX(n), levelSpec(n).speed, levelSpec(n).world]);
    eq(st.phase, n === 1 ? 'intro' : 'run');
    assert(st.nextFightAt >= (n - 1) * LEVEL_M + FIGHT_AT_M[0] && st.nextFightAt <= (n - 1) * LEVEL_M + FIGHT_AT_M[1], `level ${n}: fight booked at ${st.nextFightAt}`);
    eq(levels, [n]);
    assert(st.world.nextX > st.scrollX, 'the world is generated ahead of Pip');
    eq([st.lives, st.gun, st.big, st.coins], [LIVES, 0, false, 0]);
  }
});

test('flow: a level-1 start makes the same world as before for the same seed', () => {
  const g = createGame(null, createInput(), { onGameOver() {} });
  g.start('Bot', 11, 1);
  g.skipIntro();
  for (let i = 0; i < 600; i++) g.update();
  const st = g.debug.state;
  const print = JSON.stringify([st.nextFightAt, st.world.nextDoorX, st.world.nextBrickX, st.world.nextItemX,
    st.world.obstacles.slice(0, 12).map((o) => [o.type, Math.round(o.x)]), st.world.gaps.slice(0, 8).map((q) => [Math.round(q.x), Math.round(q.w)])]);
  eq(print, FINGERPRINT_SEED_11);
});

test('flow: a run that starts at level N plays on into N+1 and reports it', () => {
  const levels = [];
  const g = createGame(null, createInput(), { onGameOver() {}, onLevel: (k) => levels.push(k) });
  g.start('Bot', 3, 4);
  const st = g.debug.state;
  st.lives = 99; st.nextFightAt = Infinity;
  for (let i = 0; i < 20000 && st.level < 5; i++) { st.invuln = 999; g.update(); }
  eq(levels, [4, 5]);
});

test('flow: the game-over run records the level it started at', () => {
  let got = null;
  const g = createGame(null, createInput(), { onGameOver: (run) => { got = run; } });
  g.start('Bot', 5, 3);
  const st = g.debug.state;
  st.lives = 1; st.invuln = 0;
  for (let i = 0; i < 20000 && !got; i++) { g.update(); if (g.phase === 'run' && st.lives > 0 && i === 5) st.lives = 0; }
  eq([got?.startLevel, got?.level], [3, 3]);
});

test('flow: a run started at level 5 scores from 0, and its distance stays absolute', () => {
  let got = null;
  const g = createGame(null, createInput(), { onGameOver: (run) => { got = run; } });
  g.start('Bot', 5, 5);
  const st = g.debug.state;
  st.lives = 99; st.nextFightAt = Infinity;
  for (let i = 0; i < 30; i++) { st.invuln = 999; g.update(); }
  assert(st.points < 50 && st.coins < 5, 'no points yet');
  assert(g.debug.score() < 50, `score ${g.debug.score()} starts near 0`);
  st.lives = 0; st.phase = 'dying'; st.t = 1e9; st.cause = 'fall'; g.update();
  assert(got && got.score < 50, `game-over score ${got?.score} is from 0`);
  assert(got.distanceM >= (5 - 1) * LEVEL_M, 'distanceM stays absolute');
  const g1 = createGame(null, createInput(), { onGameOver() {} });
  g1.start('Bot', 5, 1); g1.skipIntro();
  for (let i = 0; i < 30; i++) { g1.debug.state.invuln = 999; g1.update(); }
  eq(g1.debug.score(), Math.floor(g1.debug.state.scrollX / 50) + g1.debug.state.points);
});

test('flow: the drawn wind eases toward the weather wind a little each frame, and a run opens on its own look', () => {
  const r = headless();
  r.game.debug.jumpTo(2, 0);
  r.st.lookWind = 0;
  let prev = 0, maxStep = 0;
  for (let i = 0; i < 30; i++) { step(r); maxStep = Math.max(maxStep, Math.abs(r.st.lookWind - prev)); prev = r.st.lookWind; }
  assert(maxStep <= 0.0201, `wind eased by ${maxStep} in a frame`);
  eq([r.st.look, r.st.lookFrom], [2, null]);
});
