// Course-only robot players (spec §7.1): fights off, sky doors removed, 3 lives, hearts taken when
// touched. A skilled robot must clear all 20 levels without losing a life; a relaxed one must run
// out of lives in levels 6-10. COURSE_TUNE in js/levels.js is tuned until both hold.
import { test, assert } from './harness.js';
import { headless } from './headless.js';
import { mulberry32, randInt } from '../js/rng.js';
import { createBody, startJump, stepBody, aabb } from '../js/physics.js';
import { supportsAt } from '../js/world.js';
import { faceHit, bobFloats } from '../js/terrain.js';
import { W, H, PUNCH_REACH, PX_PER_M, PIP_MIN_X, PIP_MAX_X, PIP_WALK } from '../js/constants.js';
import { LEVEL_COUNT, LEVEL_M } from '../js/levels.js';

export const SKILLED = { react: 8, jitter: 0 };
export const RELAXED = { react: 20, jitter: 4 };
const END_M = LEVEL_COUNT * LEVEL_M - 20; // stop just short of the boss arena at 10 km
const LOOK = 60; // frames ahead the robot checks before deciding it must jump
const QUIET = 20; // after a clear look, frames before the next look (a new danger is still 40+ frames off)
const MAX_WAIT = 45; // latest jump moment the planner tries, in frames from now
const HOLDS = [14, 6, 1]; // full jump first, then shorter hops
const ROOM = [6, 2, 0]; // frames on top of its reaction time it would like on the ground after a landing, most first
const shrink = (b, n) => ({ x: b.x + n, y: b.y + n, w: b.w - 2 * n, h: b.h - 2 * n });

// Steering, chosen with the jump: while it waits to jump (now), in the air, and once landed, the
// robot runs on (0) or holds back by walking left (-1) to stretch its time on a small float. The
// landing part is planned, not a new reaction, so it starts on the frame after touchdown.
// Least steering first.
const STEERS = [[0, 0, 0], [0, 0, -1], [0, -1, 0], [0, -1, -1], [-1, 0, 0], [-1, 0, -1], [-1, -1, 0], [-1, -1, -1]]
  .map(([now, air, land]) => ({ now, air, land }));
const RUN = STEERS[0];
const HOME_X = PIP_MAX_X; // the robot runs as far forward as Pip may go, so it has room to hold back
const HOME = { now: 1, air: 1, land: 1 }; // walk right, back to that spot

// Pip's x after one frame of steering, as the game walks him; walking right stops at the robot's spot.
function walkTo(x, dir) {
  if (dir < 0) return Math.max(PIP_MIN_X, x - PIP_WALK);
  if (dir > 0 && x + PIP_WALK <= HOME_X) return x + PIP_WALK;
  return x;
}

// Plays Pip's body forward from this frame against the real world without changing it.
// wait: the update (0 = the coming one) on which jump is pressed, Infinity for never; hold: frames
// it is held. With mustPass >= 0, the run ends when that jump lands, and counts as safe only if it
// lands after frame mustPass (past the danger); with `after` > 0 Pip must then also still be on the
// ground, untouched, that many frames after landing (time to react before the next jump). steer:
// how Pip walks before the jump, in the air and after landing (see STEERS). Floats bob as in the
// game. Walls and Grumbles are left out: the robot punches them. Returns the frame on which Pip
// leaves the ground he falls from, runs into a step face, touches a hazard or has no ground to
// jump from, else Infinity.
export function simulate(st, wait, hold, frames, mustPass = -1, after = 0, steer = RUN) {
  const w = { ...st.world, platforms: st.world.platforms.map((p) => (p.bob ? { ...p } : p)) };
  const b = createBody(0, st.pip.y, st.pip.w, st.pip.h);
  Object.assign(b, { vy: st.pip.vy, onGround: st.pip.onGround, holdFrames: st.pip.holdFrames });
  const still = w.obstacles.filter((o) => o.alive && !o.punchable && o.type !== 'barrel');
  const barrels = w.obstacles.filter((o) => o.alive && o.type === 'barrel').map((o) => ({ o, x: o.x, active: o.active }));
  let scroll = st.scrollX;
  let px = st.pip.x;
  let phase = 'now';
  let landed = Infinity; // the frame the jump landed past the danger
  let airFrom = b.onGround ? Infinity : 0; // the frame Pip last left the ground
  for (let f = 0; f < frames; f++) {
    scroll += st.speed;
    if (f === wait && startJump(b)) phase = 'air';
    px = walkTo(px, steer[phase]);
    const left = scroll + px;
    if (faceHit(w, left, left + b.w, b.y + b.h) !== null) return f;
    bobFloats(w, st.clock + f + 1, b, left);
    stepBody(b, f >= wait && f < wait + hold, supportsAt(w, left, left + b.w));
    if (b.onGround) airFrom = Infinity;
    else if (airFrom === Infinity) airFrom = f;
    if (b.y > H) return airFrom;
    const me = shrink({ x: left, y: b.y, w: b.w, h: b.h }, 4);
    for (const o of still) if (aabb(me, shrink(o, 4))) return f;
    for (const q of barrels) { // barrels roll toward Pip once they are on screen, as in the game
      if (q.x - scroll < W + 20) q.active = true;
      if (q.active) q.x += q.o.vx;
      if (aabb(me, shrink({ x: q.x, y: q.o.y, w: q.o.w, h: q.o.h }, 4))) return f;
    }
    if (landed < Infinity && f >= landed + after) return b.onGround ? Infinity : f;
    if (phase === 'air' && b.onGround) {
      phase = 'land';
      if (mustPass >= 0) {
        if (f <= mustPass) return f;
        if (!after) return Infinity;
        landed = f;
      }
    }
  }
  return Infinity;
}

// When to jump for the danger ahead: the middle of the first run of safe moments, trying a full
// jump first. A skilled reader also looks past the landing: it first wants a moment that leaves
// its reaction time plus ROOM frames of ground after it, with the least steering that gets it
// (walking back to its spot if it can), and only then settles for any safe landing. With nothing
// safe, jump now and hope.
function planJump(st, react) {
  const steers = walkTo(st.pip.x, 1) > st.pip.x ? [HOME, ...STEERS] : STEERS;
  const dangers = new Map();
  for (const { now } of steers) {
    if (!dangers.has(now)) dangers.set(now, simulate(st, Infinity, 0, 2 * LOOK, -1, 0, { now, air: now, land: now }));
  }
  for (const after of [...ROOM.map((n) => react + n), 0]) {
    for (const steer of steers) {
      const danger = dangers.get(steer.now);
      if (danger === Infinity || (!after && steer.land)) continue;
      const last = Math.min(MAX_WAIT, danger);
      for (const hold of HOLDS) {
        let first = -1;
        let end = -1;
        for (let k = 0; k <= last; k++) {
          const ok = simulate(st, k, hold, k + 90 + after, danger, after, steer) === Infinity;
          if (ok) { if (first < 0) first = k; end = k; } else if (first >= 0) break;
        }
        if (first >= 0) return { wait: Math.floor((first + end) / 2), hold, steer };
      }
    }
  }
  return { wait: 0, hold: HOLDS[0], steer: RUN };
}

// A course player. who.react: frames it needs after landing or punching before it acts again;
// who.jitter: up to this many frames off the planned jump moment, either way (seeded).
export function courseRobot(r, who, seed) {
  const st = r.st;
  const rng = mulberry32(seed * 7919 + who.react);
  let busy = 0;
  let quiet = 0;
  let plan = null;
  let hold = 0;
  let steer = RUN;
  let phase = 'now';
  let wasGround = st.pip.onGround;
  return () => {
    const p = st.pip;
    if (p.onGround && !wasGround) { // just landed: needs a moment
      busy = who.react;
      quiet = 0;
      if (phase === 'air') phase = 'land';
    }
    wasGround = p.onGround;
    if (busy > 0) busy--;
    if (quiet > 0) quiet--;
    r.input.release('action');
    const front = st.scrollX + p.x + p.w;
    if (busy === 0 && st.punchCd === 0 && st.world.obstacles.some((o) => o.alive && o.punchable
      && o.x - front <= PUNCH_REACH + st.speed * 2 && o.x + o.w > front)) {
      r.input.press('action');
      busy = who.react;
    }
    if (!plan && hold === 0 && busy === 0 && quiet === 0 && p.onGround) {
      phase = 'now';
      const home = walkTo(p.x, 1) > p.x;
      if (home && simulate(st, Infinity, 0, LOOK, -1, 0, HOME) === Infinity) { steer = HOME; quiet = QUIET; }
      else if (simulate(st, Infinity, 0, LOOK) === Infinity) { steer = RUN; quiet = QUIET; }
      else {
        plan = planJump(st, who.react);
        steer = plan.steer;
        if (who.jitter) plan.wait = Math.max(0, plan.wait + randInt(rng, -who.jitter, who.jitter));
      }
    }
    if (plan && plan.wait-- <= 0) {
      r.input.release('jump');
      r.input.press('jump');
      hold = plan.hold;
      plan = null;
      phase = 'air';
    }
    if (hold > 0) hold--;
    else r.input.release('jump');
    const dir = steer[phase];
    r.input.release('left');
    r.input.release('right');
    if (dir < 0) r.input.press('left');
    else if (dir > 0 && walkTo(p.x, 1) > p.x) r.input.press('right');
  };
}

// One course-only run of the whole chase. hits: every life lost (level and distance);
// diedAt: the level where the last life went, or null if the robot reached the boss arena.
export function playCourse(seed, who) {
  const r = headless(seed);
  const st = r.st;
  st.lives = 3;
  st.nextFightAt = Infinity;
  st.world.nextDoorX = Infinity;
  st.world.doors = [];
  const tick = courseRobot(r, who, seed);
  const hits = [];
  let lives = st.lives;
  while (r.game.phase === 'run' && st.scrollX / PX_PER_M < END_M) {
    tick();
    r.game.update();
    if (st.lives < lives) hits.push({ level: st.level, m: Math.round(st.scrollX / PX_PER_M) });
    lives = st.lives;
  }
  return { hits, diedAt: r.game.phase === 'run' ? null : st.level };
}

test('course robots: a skilled player (8-frame reactions) clears all 20 levels without losing a life', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const res = playCourse(seed, SKILLED);
    assert(res.hits.length === 0 && res.diedAt === null, `seed ${seed}: lost lives at ${JSON.stringify(res.hits)}`);
  }
});

test('course robots: a relaxed player (20-frame reactions, ±4 frames off) runs out of lives in levels 6-10, never in 1-3', () => {
  const died = [];
  for (let seed = 1; seed <= 10; seed++) died.push(playCourse(seed, RELAXED).diedAt);
  assert(died.every((n) => n === null || n > 3), `died in levels 1-3: ${died.join(' ')}`);
  const inBand = died.filter((n) => n !== null && n >= 6 && n <= 10).length;
  assert(inBand >= 7, `only ${inBand}/10 died in levels 6-10: ${died.map((n) => n ?? '-').join(' ')}`);
});
