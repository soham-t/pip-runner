import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { W, H, GROUND_Y, PX_PER_M, PIP_X } from '../js/constants.js';
import { BONUS_FRAMES, BONUS_HOP, createBonus, bonusSupports } from '../js/bonus.js';
import { createWorld, generateUntil, maxGapWidth, clearRange } from '../js/world.js';
import { levelAtX, levelStartX, levelSpec, GATE_PX, LEVEL_COUNT, LEVEL_M } from '../js/levels.js';
import { headless, step } from './headless.js';

test('bonus: the cloud course lasts the whole stage and every hop is easy', () => {
  for (const speed of [4.3, 7, 9.7]) {
    const b = createBonus(mulberry32(2), speed);
    const end = b.clouds[b.clouds.length - 1];
    assert(end.x + end.w >= speed * BONUS_FRAMES + W, `course too short at speed ${speed}`);
    assert(bonusSupports(b, 180, 216).length > 0, 'Pip starts on a cloud');
    for (let i = 1; i < b.clouds.length; i++) {
      const prev = b.clouds[i - 1]; const c = b.clouds[i];
      assert(c.x - (prev.x + prev.w) <= BONUS_HOP * maxGapWidth(speed) + 1e-6, 'hop too long');
      assert(prev.y - c.y <= 60, 'climb too high');
    }
    assert(b.coins.length > 40, 'plenty of coins');
  }
});

test('bonus: one sky door per level from level 2, 75-250 m in', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 21 * levelStartX(2));
    const levels = w.doors.map((d) => levelAtX(d.x));
    eq(levels, Array.from({ length: 19 }, (_, i) => i + 2), `seed ${seed}`);
    for (const d of w.doors) {
      const m = (d.x - levelStartX(levelAtX(d.x))) / PX_PER_M;
      assert(m >= 75 && m <= 250, `seed ${seed}: door ${Math.round(m)} m into the level`);
    }
  }
});

test('bonus: clearRange removes everything in a stretch', () => {
  const w = createWorld(mulberry32(1), { leveled: true });
  generateUntil(w, 8 * 50000);
  clearRange(w, 300000, 302000);
  for (const k of ['gaps', 'steps', 'obstacles', 'platforms', 'items', 'doors', 'coins']) {
    assert(w[k].every((o) => o.x + (o.w ?? 0) <= 300000 || o.x >= 302000), `${k} left in the stretch`);
  }
});

function enterDoor(r) {
  r.game.debug.jumpTo(3, 200);
  const st = r.st;
  st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
  step(r);
}

test('bonus: the sky door opens a 12 s bonus; distance keeps counting; Pip comes back safely', () => {
  const r = headless();
  enterDoor(r);
  const st = r.st;
  assert(st.bonus, 'bonus started');
  const x0 = st.scrollX;
  const lives = st.lives;
  step(r, 50);
  eq(Math.round(st.scrollX - x0), Math.round(50 * st.speed), 'distance keeps counting at the level speed');
  for (let i = 0; i < BONUS_FRAMES && st.bonus; i++) step(r); // ends on time or when Pip drops off a cloud
  eq(st.bonus, null, 'bonus over');
  step(r, 60);
  assert(st.pip.onGround && st.pip.y + st.pip.h === GROUND_Y, 'landed on flat ground');
  eq(st.lives, lives);
});

test('bonus: the stage lasts exactly 720 frames', () => {
  const r = headless();
  enterDoor(r);
  const b = r.st.bonus;
  b.clouds = [{ x: 0, y: b.clouds[0].y, w: 1e7, h: 18 }]; // one endless cloud, so only time can end it
  step(r, BONUS_FRAMES - 2);
  assert(r.st.bonus, 'still in the bonus');
  step(r, 2);
  eq(r.st.bonus, null);
});

test('bonus: falling off a cloud ends it early with no life lost', () => {
  const r = headless();
  enterDoor(r);
  const lives = r.st.lives;
  r.st.pip.y = H + 1;
  step(r);
  eq(r.st.bonus, null);
  eq(r.st.lives, lives);
});

test('bonus: a fight that falls due during the bonus waits until it ends', () => {
  const r = headless();
  enterDoor(r);
  const st = r.st;
  st.nextFightAt = 0;
  step(r, 60);
  eq(st.fight, 'none');
  st.pip.y = H + 1; // end the bonus
  step(r, 3);
  eq(st.fight, 'warn');
});

test('bonus: returning over a pit, spikes and a step still lands Pip safely on clear ground', () => {
  const r = headless();
  enterDoor(r);
  const st = r.st;
  const b = st.bonus;
  b.clouds = [{ x: 0, y: b.clouds[0].y, w: 1e7, h: 18 }];
  step(r, BONUS_FRAMES - 2);
  const x = st.scrollX + st.pip.x; // hazards exactly where Pip will come back down
  st.world.gaps.push({ x: x - 20, w: 120, kind: 'pit' });
  st.world.obstacles.push({ type: 'spikes', x: x + 150, y: GROUND_Y - 20, w: 40, h: 20, alive: true, hitPip: false, punchable: false });
  st.world.steps.push({ x: x + 300, w: 200, h: 40 });
  step(r, 2);
  eq(st.bonus, null);
  const a = st.scrollX - 200; const z = st.scrollX + 960 + 200;
  const inRange = (o) => o.x + (o.w ?? 0) > a && o.x < z;
  for (const k of ['gaps', 'steps', 'obstacles']) eq(st.world[k].filter(inRange).length, 0, `${k} cleared`);
  const lives = st.lives;
  step(r, 60);
  assert(st.pip.onGround && st.pip.y + st.pip.h === GROUND_Y, 'landed on flat ground');
  eq(st.lives, lives);
});

test('bonus: even the latest door plus a full bonus and return ends before the next level gate', () => {
  for (let n = 2; n < LEVEL_COUNT; n++) {
    const doorX = levelStartX(n) + 250 * PX_PER_M; // the latest a door can sit (see the test above)
    const end = doorX + BONUS_FRAMES * levelSpec(n).speed + W + 200; // bonus distance plus the cleared return stretch
    assert(end < levelStartX(n + 1) - GATE_PX / 2, `level ${n}: bonus could reach the gate`);
  }
});

test('bonus: a level mark and a due fight crossed during a bonus wait; Pip returns safely, then both happen', () => {
  const r = headless();
  const n = 3;
  r.game.debug.jumpTo(n, LEVEL_M - 15);
  const st = r.st;
  st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
  step(r);
  assert(st.bonus, 'bonus started');
  const mark = levelStartX(n + 1);
  const b = st.bonus;
  b.clouds = [{ x: 0, y: b.clouds[0].y, w: 1e7, h: 18 }];
  st.nextFightAt = 0;
  const lives = st.lives;
  let crossed = false;
  for (let i = 0; i < BONUS_FRAMES + 2 && st.bonus; i++) {
    if (st.bonus.t === BONUS_FRAMES - 1) { // hazards right where Pip will come back down
      const x = st.scrollX + st.pip.x;
      st.world.gaps.push({ x: x + 40, w: 100, kind: 'pit' });
      st.world.obstacles.push({ type: 'spikes', x: x + 400, y: GROUND_Y - 20, w: 40, h: 20, alive: true, hitPip: false, punchable: false });
      st.world.steps.push({ x: x + 600, w: 200, h: 40 });
      st.world.platforms.push({ x: x + 300, y: 380, w: 100, h: 18 });
    }
    step(r);
    if (st.scrollX > mark) crossed = true;
    if (st.bonus) { eq(st.level, n, 'level waits during the bonus'); eq(st.fight, 'none', 'fight waits during the bonus'); }
  }
  assert(crossed, 'the bonus really crossed the level mark');
  eq(st.bonus, null);
  // the range endBonus clears: [scrollX - 200, scrollX + W + 200]
  const lo = st.scrollX - 200; const hi = st.scrollX + W + 200;
  for (const k of ['gaps', 'steps', 'obstacles', 'platforms']) {
    assert(st.world[k].every((o) => o.x + (o.w ?? 0) <= lo || o.x >= hi), `${k} left in the cleared return stretch`);
  }
  assert(mark < st.scrollX + PIP_X, 'the level mark is already behind Pip, so the change happens over cleared ground');
  step(r, 5);
  eq(st.level, n + 1, 'level change after the return');
  eq(st.fight, 'warn', 'fight starts after the return');
  step(r, 60);
  assert(st.pip.onGround && st.pip.y + st.pip.h === GROUND_Y, 'landed on flat ground');
  eq(st.lives, lives);
});
