// Big Pip's stomp knocks the Grumble's cap off; it slides ahead to the next pool (spec §6.3).
import { test, assert, eq } from './harness.js';
import { headless, clearCourse } from './headless.js';
import { createCap, CAP_VX, CAP_RANGE } from '../js/grow.js';
import { createSeed } from '../js/grow.js';
import { supportsAt } from '../js/world.js';
import { makeFlyer } from '../js/flyers.js';
import { GROUND_Y, GRUMBLE_W, GRUMBLE_H, WALL_W, WALL_H, BARREL_R, POINTS } from '../js/constants.js';

function setUp(big = true) {
  const r = headless(1);
  r.game.debug.jumpTo(14, 100);
  clearCourse(r.st);
  r.st.nextFightAt = Infinity;
  r.st.lives = 3; r.st.invuln = 0;
  if (big) { r.st.seeds.push({ ...createSeed(r.st.scrollX + r.st.pip.x + 18, GROUND_Y - 30), vy: 0 }); r.game.update(); r.game.update(); }
  return { r, st: r.st };
}
const live = (r, frames) => { for (let i = 0; i < frames; i++) r.game.update(); };
const grumble = (x) => ({ type: 'grumble', x, y: GROUND_Y - GRUMBLE_H, w: GRUMBLE_W, h: GRUMBLE_H, alive: true, hitPip: false, punchable: true });

function stompOne(st, r) {
  const o = grumble(st.scrollX + st.speed + st.pip.x + st.pip.w / 2 - GRUMBLE_W / 2);
  st.world.obstacles.push(o);
  st.pip.y = o.y - st.pip.h - 4; st.pip.vy = 6; st.pip.onGround = false;
  r.game.update();
  return o;
}

test('cap: a big stomp knocks a cap off; a small stomp does not', () => {
  const big = setUp(true);
  const o = stompOne(big.st, big.r);
  eq([o.alive, big.st.caps.length], [false, 1]);
  const small = setUp(false);
  stompOne(small.st, small.r);
  eq(small.st.caps.length, 0);
});

test('cap: it slides ahead at 4 px a frame and knocks out Grumbles and barrels, scoring like punches', () => {
  const { r, st } = setUp();
  st.caps.push(createCap(grumble(st.scrollX + 900))); // far ahead: the cap gets there before Pip does
  const c = st.caps[0];
  const x0 = c.x;
  const sx0 = st.scrollX;
  live(r, 1);
  // The course scrolls, so the cap moves speed + CAP_VX in the world: 4 px a frame ahead of Pip on screen.
  assert(Math.abs(c.x - x0 - (st.speed + CAP_VX)) < 1e-6, "speed + CAP_VX along the world");
  assert(Math.abs((c.x - st.scrollX) - (x0 - sx0) - CAP_VX) < 1e-6, "4 px a frame ahead on screen");
  const g = grumble(c.x + 200);
  const b = { type: 'barrel', x: c.x + 500, y: GROUND_Y - 2 * BARREL_R, w: 2 * BARREL_R, h: 2 * BARREL_R, alive: true, hitPip: false, punchable: false, vx: 0, rot: 0, active: false };
  st.world.obstacles.push(g, b);
  const n = st.punched;
  live(r, 200);
  eq([g.alive, b.alive, st.punched - n], [false, false, 2]);
});

test('cap: a wall or spikes break it; a pit swallows it', () => {
  const { r, st } = setUp();
  st.caps.push(createCap(grumble(st.scrollX + 900)));
  const wall = { type: 'wall', x: st.caps[0].x + 100, y: GROUND_Y - WALL_H, w: WALL_W, h: WALL_H, alive: true, hitPip: false, punchable: true };
  st.world.obstacles.push(wall);
  live(r, 40);
  eq([st.caps.length, wall.alive], [0, true]);
  st.caps.push(createCap(grumble(st.scrollX + 900)));
  st.world.gaps.push({ x: st.caps[0].x + 80, w: 120, kind: 'pit' });
  live(r, 40);
  eq(st.caps.length, 0);
  assert(!st.world.platforms.some((p) => p.kind === 'cap'), 'no float in a pit');
});

test('cap: it slides through a flyer in its path and still knocks out the Grumble beyond', () => {
  const { r, st } = setUp();
  st.caps.push(createCap(grumble(st.scrollX + 900)));
  const cap = st.caps[0];
  const bat = makeFlyer('bat', cap.x + 60, st.speed, true); // hover: it stays where it is laid
  const g = grumble(cap.x + 200);
  st.world.obstacles.push(bat, g);
  assert(bat.y < cap.y + cap.h && bat.y + bat.h > cap.y, `the bat (${bat.y}-${bat.y + bat.h}) is in the cap's height (${cap.y}-${cap.y + cap.h})`);
  live(r, 60);
  eq([bat.alive, g.alive, st.caps.length], [true, false, 1], 'the bat is untouched, the Grumble is out, the cap slides on');
});

test('cap: at a pool it floats in the first stretch of water, as a stepping stone; a second cap sinks', () => {
  const { r, st } = setUp();
  const pool = { x: st.scrollX + 1300, w: 500, kind: 'water' };
  st.world.gaps.push(pool);
  st.world.platforms.push({ x: pool.x + 200, y: 452, w: 60, h: 16, kind: 'log', bob: true, baseY: 452, phase: 0, pool });
  st.caps.push(createCap(grumble(st.scrollX + 900)));
  for (let i = 0; i < 110 && !st.world.platforms.some((p) => p.kind === 'cap'); i++) r.game.update();
  const caps = st.world.platforms.filter((p) => p.kind === 'cap');
  eq(caps.length, 1);
  assert(caps[0].x >= pool.x && caps[0].x + caps[0].w <= pool.x + 200, 'between the bank and the first float');
  assert(supportsAt(st.world, caps[0].x + 10, caps[0].x + 30).includes(caps[0].y), 'Pip can stand on it');
  st.caps.push(createCap(grumble(pool.x + 40))); // straight into the same pool
  live(r, 2);
  eq([st.world.platforms.filter((p) => p.kind === 'cap').length, st.caps.length], [1, 0], 'the second one sinks');
});

test('cap: it fades after 1200 px', () => {
  const { r, st } = setUp();
  st.caps.push(createCap(grumble(st.scrollX + 900)));
  live(r, CAP_RANGE / CAP_VX - 2);
  eq(st.caps.length, 1);
  live(r, 3);
  eq(st.caps.length, 0);
});

test('cap: a sky door clears seeds and caps, and nothing breaks on the drop back', () => {
  const { r, st } = setUp();
  st.caps.push(createCap(grumble(st.scrollX + 300)));
  st.seeds.push(createSeed(st.scrollX + 500, 300));
  st.world.doors = [{ x: st.scrollX + st.pip.x + st.speed, y: 0, w: 48, h: 540, used: false }];
  live(r, 1);
  assert(st.bonus, 'in the sky stage');
  eq([st.caps.length, st.seeds.length], [0, 0]);
  for (let i = 0; i < 2000 && st.bonus; i++) r.game.update();
  live(r, 120);
  eq(r.game.phase, 'run');
});
