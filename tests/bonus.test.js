import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { W, H, GROUND_Y, PX_PER_M, PIP_X, GRUMBLE_W, PIP_W } from '../js/constants.js';
import { BONUS_FRAMES, BONUS_HOP, createBonus, bonusSupports, hopReach, DRIFT } from '../js/bonus.js';
import { createWorld, generateUntil, maxGapWidth, clearRange, layLanding, landingStats, simulateDrop, LANDING_CLEAR, chainReact, CHAIN_PIT, FULL_JUMP } from '../js/world.js';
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

const landingOf = (w) => ({
  grumbles: w.obstacles.filter((o) => o.landing && o.type === 'grumble').sort((a, b) => a.x - b.x),
  trailer: [...w.obstacles.filter((o) => o.landing && o.type !== 'grumble'), ...w.gaps.filter((g) => g.landing)],
});

test('bonus: the drop back starts with Pip\'s feet at the top of the screen', () => {
  const r = headless();
  enterDoor(r);
  r.st.pip.y = H + 1; // fall off a cloud: the bonus ends
  step(r);
  eq(r.st.bonus, null);
  eq([r.st.pip.y + r.st.pip.h, r.st.pip.vy, r.st.pip.onGround], [0, 0, false]);
});

test('bonus: landing sets by level: flat, then 1, 2 and 3 Grumbles, then a pit or spikes', () => {
  const want = (n) => (n <= 3 ? 0 : n <= 7 ? 1 : n <= 12 ? 2 : 3);
  for (let n = 2; n <= 20; n++) {
    for (let seed = 1; seed <= 8; seed++) {
      const w = createWorld(mulberry32(seed), { leveled: true });
      const speed = levelSpec(n).speed;
      const left0 = 100000;
      const end = layLanding(w, left0, n, speed);
      const { grumbles, trailer } = landingOf(w);
      const tag = `level ${n} seed ${seed}`;
      eq(grumbles.length, want(n), tag);
      for (let i = 1; i < grumbles.length; i++) {
        const gap = grumbles[i].x - (grumbles[i - 1].x + GRUMBLE_W);
        assert(gap === 0 || gap >= PIP_W + 24, `${tag}: ${gap.toFixed(1)} px between Grumbles`);
      }
      eq(trailer.length, n >= 13 ? 1 : 0, `${tag}: trailer`);
      if (n >= 13) {
        const t = trailer[0];
        const last = grumbles[2];
        assert(t.x >= last.x + GRUMBLE_W + speed * chainReact(levelSpec(n).course.react) - 1e-6, `${tag}: trailer too close`);
        if (!t.type) assert(t.w <= CHAIN_PIT * maxGapWidth(speed) + 1e-6, `${tag}: trailer pit too wide`);
        eq(end, t.x + t.w, `${tag}: the set ends with the trailer`);
      }
      assert(end > left0, `${tag}: the set ends ahead of the drop`);
    }
  }
});

test('bonus: an unsteered drop gets through every landing set without losing a life (real game)', () => {
  for (let n = 2; n <= 20; n++) {
    for (const seed of [1, 2, 3]) {
      const tag = `level ${n} seed ${seed}`;
      const r = headless(seed);
      r.game.debug.jumpTo(n, 120);
      const st = r.st;
      st.nextFightAt = Infinity;
      st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
      step(r);
      assert(st.bonus, `${tag}: bonus started`);
      st.pip.y = H + 1; // drop off the first cloud: the bonus ends and the drop begins
      step(r);
      const w = st.world;
      const { grumbles, trailer } = landingOf(w);
      w.obstacles = w.obstacles.filter((o) => o.landing); // nothing else to trip over
      w.gaps = w.gaps.filter((g) => g.landing);
      w.steps = []; w.platforms = []; w.nextX = 1e12;
      st.lives = 3; st.invuln = 0;
      const punched = st.punched;
      let jumped = false;
      let hold = 0;
      for (let i = 0; i < 240; i++) {
        const t = trailer[0];
        const centre = st.scrollX + st.pip.x + st.pip.w / 2;
        const takeoff = t ? t.x + t.w / 2 - (st.speed * FULL_JUMP.airFrames) / 2 : Infinity;
        if (t && !jumped && st.pip.onGround && centre + st.speed >= takeoff) { r.input.press('jump'); jumped = true; hold = 14; }
        r.game.update();
        if (hold > 0 && --hold === 0) r.input.release('jump');
      }
      eq(st.lives, 3, `${tag}: lost a life on the landing`);
      if (grumbles.length) assert(st.punched > punched, `${tag}: no stomp`);
    }
  }
});

test('bonus: nothing but the landing set lies between the drop and the end of the clear ground (real game)', () => {
  for (const n of [13, 16, 20]) {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const tag = `level ${n} seed ${seed}`;
      const r = headless(seed);
      r.game.debug.jumpTo(n, 120);
      const st = r.st;
      st.nextFightAt = Infinity;
      st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
      step(r);
      st.pip.y = H + 1;
      step(r);
      const w = st.world;
      const left0 = st.scrollX + st.pip.x;
      const ls = [...w.obstacles, ...w.gaps].filter((o) => o.landing);
      const end = Math.max(...ls.map((o) => o.x + (o.w ?? 0)));
      for (const o of [...w.obstacles, ...w.gaps, ...w.steps, ...w.platforms]) {
        if (o.x + (o.w ?? 0) > left0 && o.x < end + LANDING_CLEAR) assert(o.landing, `${tag}: foreign piece at ${o.x}`);
      }
    }
  }
});

test('bonus: accepted landing sets pass at four speeds and the fallback never fires', () => {
  const before = landingStats.fallbacks;
  for (let n = 4; n <= 20; n++) {
    for (let seed = 1; seed <= 8; seed++) {
      const w = createWorld(mulberry32(seed), { leveled: true });
      const speed = levelSpec(n).speed;
      layLanding(w, 100000, n, speed);
      const obs = w.obstacles.filter((o) => o.landing && o.type === 'grumble');
      for (const d of [0, 0.1, 0.2, 0.3]) {
        assert(simulateDrop(obs, [], 100000, speed + d).ok, `level ${n} seed ${seed} +${d}`);
      }
    }
  }
  eq(landingStats.fallbacks, before);
});

test('bonus: cloud courses follow the level (spec §5.3): hop cap, gap range, widths, climbs, drift', () => {
  for (const n of [2, 10, 12, 20]) {
    const tune = levelSpec(n).bonus;
    const speed = levelSpec(n).speed;
    const hopMax = tune.hop * maxGapWidth(speed);
    for (let seed = 1; seed <= 20; seed++) {
      const b = createBonus(mulberry32(seed), speed, tune);
      for (let i = 1; i < b.clouds.length; i++) {
        const p = b.clouds[i - 1];
        const c = b.clouds[i];
        const base = (q) => q.baseY ?? q.y;
        const gap = c.x - (p.x + p.w);
        const worst = base(p) - base(c) + (p.drift || c.drift ? DRIFT : 0);
        const tag = `level ${n} seed ${seed} cloud ${i}`;
        assert(gap <= hopMax + 1e-6, `${tag}: hop ${gap.toFixed(1)} over the cap`);
        assert(gap <= hopReach(speed, worst) + 1e-6, `${tag}: hop out of reach with a ${worst} px climb`);
        assert(gap >= Math.min(tune.gapMin * hopMax, hopReach(speed, worst)) - 1e-6, `${tag}: hop ${gap.toFixed(1)} under the range`);
        assert(c.w >= tune.wMin && c.w <= tune.wMax, `${tag}: width ${c.w}`);
        assert(base(p) - base(c) <= tune.climb, `${tag}: climb too high`);
        eq(!!c.drift, n >= 12 && i % 2 === 1, `${tag}: drift`);
      }
    }
  }
  eq([2, 10, 20].map((n) => levelSpec(n).bonus.hop), [0.75, 0.85, 0.95]);
  eq([2, 10, 20].map((n) => [levelSpec(n).bonus.wMin, levelSpec(n).bonus.wMax]), [[180, 300], [130, 220], [90, 150]]);
  eq([2, 10, 20].map((n) => levelSpec(n).bonus.climb), [60, 75, 90]);
  eq([11, 12].map((n) => levelSpec(n).bonus.drift), [false, true]);
});

test('bonus: hopReach shrinks as the climb grows and never exceeds a full jump', () => {
  const s = 7;
  assert(hopReach(s, 0) > hopReach(s, 60) && hopReach(s, 60) > hopReach(s, 120), 'higher clouds are harder to reach');
  eq(hopReach(s, -40), s * FULL_JUMP.airFrames + PIP_W - 8, 'a drop down uses the whole jump');
});

test('bonus: the sky door opens the level\'s own cloud course', () => {
  const r = headless();
  r.game.debug.jumpTo(20, 120);
  const st = r.st;
  st.nextFightAt = Infinity;
  st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
  step(r);
  assert(st.bonus, 'bonus started');
  assert(st.bonus.clouds.slice(1).every((c) => c.w >= 90 && c.w <= 150), 'level-20 cloud widths');
});

test('bonus: Pip rides a drifting cloud up and down without sinking through', () => {
  const r = headless();
  r.game.debug.jumpTo(14, 120);
  const st = r.st;
  st.nextFightAt = Infinity;
  st.world.doors.push({ x: st.scrollX + st.pip.x, y: st.pip.y, w: 48, h: 64, used: false });
  step(r);
  const b = st.bonus;
  assert(b, 'bonus started');
  const y0 = b.clouds[0].y;
  b.clouds = [{ x: 0, y: y0, w: 1e7, h: 18, drift: true, baseY: y0, phase: 0 }];
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 300; i++) {
    step(r);
    assert(st.bonus, `fell off at frame ${i}`);
    assert(st.pip.onGround && Math.abs(st.pip.y + st.pip.h - b.clouds[0].y) < 1, `frame ${i}: not standing on the cloud`);
    lo = Math.min(lo, st.pip.y);
    hi = Math.max(hi, st.pip.y);
  }
  assert(hi - lo > 50, `Pip only moved ${(hi - lo).toFixed(1)} px: the cloud is not drifting`);
});
