import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  POWERUP_FRAMES, MAX_LIVES, COMBO_IDLE, rollPowerup, createPowers, grantPowerup, tickPowers,
  createCombo, comboMult, comboAdd, comboTick, comboReset,
} from '../js/powerups.js';
import { createWorld, generateUntil } from '../js/world.js';
import { GATE_PX, levelStartX, levelAtX } from '../js/levels.js';
import { GROUND_Y, POINTS, WALL_W, WALL_H, PX_PER_M } from '../js/constants.js';
import { headless, step } from './headless.js';

test('powerups: chances are 30 / 30 / 20 / 20', () => {
  const rng = mulberry32(1);
  const n = { magnet: 0, double: 0, star: 0, heart: 0 };
  for (let i = 0; i < 20000; i++) n[rollPowerup(rng)]++;
  const near = (k, p) => assert(Math.abs(n[k] / 20000 - p) < 0.02, `${k}: ${n[k] / 200}%`);
  near('magnet', 0.3); near('double', 0.3); near('star', 0.2); near('heart', 0.2);
});

test('powerups: timers, refresh, and the heart capped at 5 lives', () => {
  eq(POWERUP_FRAMES, { magnet: 600, double: 600, star: 300 });
  const p = createPowers();
  grantPowerup(p, 'star', 3);
  eq(p.star, 300);
  for (let i = 0; i < 100; i++) tickPowers(p);
  eq(p.star, 200);
  grantPowerup(p, 'star', 3);
  eq(p.star, 300, 'grabbing it again refreshes the timer');
  eq(grantPowerup(p, 'heart', 3), { lives: 4, coins: 0 });
  eq(grantPowerup(p, 'heart', MAX_LIVES), { lives: 5, coins: 10 }, 'at 5 lives a heart is a 10-coin bundle');
});

test('powerups: combo multiplier steps at 10, 25, 45 and 70', () => {
  eq([0, 9, 10, 24, 25, 44, 45, 69, 70, 500].map(comboMult), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  const c = createCombo();
  const ups = [];
  for (let i = 1; i <= 70; i++) if (comboAdd(c)) ups.push(i);
  eq(ups, [10, 25, 45, 70]);
});

test('powerups: the combo resets after 300 idle frames or on comboReset', () => {
  const c = createCombo();
  comboAdd(c); comboAdd(c);
  for (let i = 0; i < COMBO_IDLE - 1; i++) comboTick(c);
  eq(c.chain, 2);
  comboTick(c);
  eq(c.chain, 0);
  comboAdd(c); comboReset(c);
  eq(c.chain, 0);
});

test('powerups: items every 250-350 m, never in a gate or a fight arena', () => {
  const w = createWorld(mulberry32(4), { leveled: true });
  generateUntil(w, 6 * 50000);
  const xs = w.items.map((it) => it.x).sort((a, b) => a - b);
  assert(xs.length >= 12, `only ${xs.length} power-ups in 6 km`);
  // Spacing is counted from the start of the clear run an item sits in, so allow 20 m for where in it.
  for (let i = 1; i < xs.length; i++) assert(xs[i] - xs[i - 1] >= 230 * 50, `items ${Math.round((xs[i] - xs[i - 1]) / 50)} m apart`);
  for (const it of w.items) {
    const m = Math.round(it.x / levelStartX(2)) * levelStartX(2);
    assert(Math.abs(it.x - m) >= GATE_PX / 2, `item in the gate at ${m}`);
    assert(it.y + it.h < GROUND_Y - 56 && it.y > GROUND_Y - 56 - 139, 'only reachable with a jump');
  }
  const arena = createWorld(mulberry32(4), { leveled: true });
  arena.spawnHazards = false;
  generateUntil(arena, 3 * 50000);
  eq(arena.items.length, 0, 'no power-ups in an arena');
});

function itemOnPip(r, kind) {
  const st = r.st;
  st.world.items.push({ x: st.scrollX + st.pip.x + 20, y: st.pip.y, w: 30, h: 30, kind, taken: false });
  step(r);
}

test('powerups: the magnet pulls coins in; double coins count twice', () => {
  const r = headless();
  r.game.debug.jumpTo(2, 100);
  itemOnPip(r, 'magnet');
  const st = r.st;
  st.world.coins.push({ x: st.scrollX + st.pip.x + 150, y: GROUND_Y - 140, taken: false });
  const coins = st.coins;
  step(r, 30);
  eq(st.coins, coins + 1, 'a coin out of reach flew to Pip');
  itemOnPip(r, 'double');
  st.world.coins.push({ x: st.scrollX + st.pip.x + 10, y: st.pip.y + 20, taken: false });
  step(r);
  eq(st.coins, coins + 3);
});

test('powerups: the star smashes obstacles for +25 and counts as a punch', () => {
  const r = headless();
  r.game.debug.jumpTo(2, 100);
  itemOnPip(r, 'star');
  const st = r.st;
  st.world.obstacles.push({ type: 'wall', x: st.scrollX + st.pip.x + st.pip.w + 20, y: GROUND_Y - WALL_H, w: WALL_W, h: WALL_H, alive: true, hitPip: false, punchable: true });
  const before = { punched: st.punched, points: st.points, lives: st.lives };
  step(r, 20);
  eq(st.punched, before.punched + 1);
  eq(st.points, before.points + POINTS.punch);
  eq(st.lives, before.lives);
});

test('powerups: a heart adds a life, up to 5', () => {
  const r = headless();
  r.game.debug.jumpTo(2, 100);
  r.st.lives = 4;
  itemOnPip(r, 'heart');
  eq(r.st.lives, 5);
  const coins = r.st.coins;
  itemOnPip(r, 'heart');
  eq([r.st.lives, r.st.coins], [5, coins + 10]);
});

test('powerups: the combo multiplies coin points and resets when Pip is hit', () => {
  const r = headless();
  r.game.debug.jumpTo(2, 100);
  const st = r.st;
  for (let i = 0; i < 10; i++) { st.world.coins.push({ x: st.scrollX + st.pip.x + 10, y: st.pip.y + 20, taken: false }); step(r); }
  eq(st.combo.chain, 10);
  eq(st.points, 9 * POINTS.coin + 2 * POINTS.coin, 'the 10th coin is worth ×2');
  st.invuln = 0;
  st.world.obstacles.push({ type: 'spikes', x: st.scrollX + st.pip.x, y: GROUND_Y - 30, w: 60, h: 30, alive: true, hitPip: false, punchable: false });
  r.game.update();
  eq(st.combo.chain, 0);
});

test('powerups: hearts follow heartShare; the rest of their share goes to the star', () => {
  const count = (share) => {
    const rng = mulberry32(2);
    const n = { magnet: 0, double: 0, star: 0, heart: 0 };
    for (let i = 0; i < 20000; i++) n[rollPowerup(rng, share)]++;
    return n;
  };
  const late = count(0.05);
  const near = (n, k, p) => assert(Math.abs(n[k] / 20000 - p) < 0.02, `${k}: ${n[k] / 200}%`);
  near(late, 'heart', 0.05); near(late, 'star', 0.35); near(late, 'magnet', 0.3); near(late, 'double', 0.3);
  eq(count(0.2), count(undefined), 'the default is today\'s 20 %');
});

test('powerups: the course uses each level\'s heart share (hearts are rare late)', () => {
  const early = { hearts: 0, all: 0 };
  const late = { hearts: 0, all: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    for (const it of w.items) {
      const n = levelAtX(it.x);
      const bin = n <= 3 ? early : n >= 15 ? late : null;
      if (!bin) continue;
      bin.all++;
      if (it.kind === 'heart') bin.hearts++;
    }
  }
  assert(early.hearts / early.all > 0.1, `levels 1-3: ${early.hearts}/${early.all} hearts`);
  assert(late.hearts / late.all < 0.12, `levels 15-20: ${late.hearts}/${late.all} hearts`);
});
