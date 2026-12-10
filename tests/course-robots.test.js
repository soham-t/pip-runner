// Course-only robot players (spec §7.1): fights off, sky doors removed, 3 lives, hearts taken when
// touched. A skilled robot must clear all 20 levels without losing a life; a relaxed one must run
// out of lives in levels 6-10. COURSE_TUNE in js/levels.js is tuned until both hold.
import { test, assert } from './harness.js';
import { headless, clearCourse } from './headless.js';
import { createInput } from '../js/input.js';
import { mulberry32, randInt } from '../js/rng.js';
import { createBody, startJump, stepBody, aabb, setSize, ledgeContact } from '../js/physics.js';
import { stepFlyer, makeFlyer, DUCK, FLYER_VX } from '../js/flyers.js';
import { supportsAt, PUNCH_FRAMES } from '../js/world.js';
import { faceHit, bobFloats } from '../js/terrain.js';
import { W, H, PUNCH_REACH, PX_PER_M, PIP_MIN_X, PIP_WALK, PIP_H, CROUCH_H, HEAD_TOP, PUNCH_COOLDOWN_MS, FRAME_MS } from '../js/constants.js';
import { LEVEL_COUNT, LEVEL_M } from '../js/levels.js';

export const SKILLED = { react: 8, jitter: 0 };
export const RELAXED = { react: 20, jitter: 4 };
const END_M = LEVEL_COUNT * LEVEL_M - 20; // stop just short of the boss arena at 10 km
const LOOK = 60; // frames ahead the robot checks before deciding it must jump
const QUIET = 20; // after a clear look, frames before the next look
const MAX_WAIT = 45; // latest jump moment the planner tries, in frames from now
const HOLDS = [14, 6, 1]; // full jump first, then shorter hops
const REPLAN = 8; // an uncommitted plan is thought through again at least this often (frames)
const ROOM = [6, 2, 0]; // frames on top of its reaction time it would like on the ground after a landing, most first
const CROUCH_LEAD = 4; // frames before a head-band flyer reaches Pip's front that the robot crouches
const BACK = { now: -1, air: -1, land: -1 }; // walk back the whole time: how it dodges a falling rock (only then)
const SPEED_EASE = 180; // frames js/game.js takes to ramp the scroll up to a new level's speed
const PUNCH_CD = Math.round(PUNCH_COOLDOWN_MS / FRAME_MS) + 1; // frames from one punch press to the next the robot can make
const shrink = (b, n) => ({ x: b.x + n, y: b.y + n, w: b.w - 2 * n, h: b.h - 2 * n });

// Steering, chosen with the jump: while it waits to jump (now), in the air, and once landed, the
// robot runs on (0) or holds back by walking left (-1) to stretch its time on a small float. The
// landing part is planned, not a new reaction, so it starts on the frame after touchdown.
// Least steering first.
const STEERS = [[0, 0, 0], [0, 0, -1], [0, -1, 0], [0, -1, -1], [-1, 0, 0], [-1, 0, -1], [-1, -1, 0], [-1, -1, -1]]
  .map(([now, air, land]) => ({ now, air, land }));
const RUN = STEERS[0];
const HOME_X = 300; // the robot's spot: forward enough to hold back on floats, back enough to see ahead
const HOME = { now: 1, air: 1, land: 1 }; // walk right, back to that spot

// A bird or a low swooper is over, or about to be over, Pip's box at world x `left`.
function headThreat(flyers, left, w, speed) {
  return flyers.some((o) => o.alive && DUCK.has(o.type) && o.y + o.h > HEAD_TOP
    && o.x < left + w + (speed + FLYER_VX) * CROUCH_LEAD && o.x + o.w > left - 4);
}

// Pip's x after one frame of steering, as the game walks him; walking right stops at the robot's spot.
function walkTo(x, dir) {
  if (dir < 0) return Math.max(PIP_MIN_X, x - PIP_WALK);
  if (dir > 0 && x + PIP_WALK <= HOME_X) return x + PIP_WALK;
  return x;
}

// What a player can see of the obstacles: those whose front is on screen, less any rock whose
// shadow has not appeared yet (the game draws neither rock nor shadow until then).
function inView(st) {
  const edge = st.scrollX + W;
  return st.world.obstacles.filter((o) => o.x < edge && !(o.type === 'rock' && o.t === null));
}

// What a player sees: the course up to the screen's right edge. Gaps, steps and floats are cut at
// the edge (floats copied, as they bob); an obstacle counts once its front is on screen (see
// inView); anything that starts past the edge is left out.
function onScreen(st) {
  const edge = st.scrollX + W;
  const cut = (list) => list.filter((o) => o.x < edge).map((o) => ({ ...o, w: Math.min(o.w, edge - o.x) }));
  const obstacles = inView(st);
  return {
    gaps: cut(st.world.gaps), steps: cut(st.world.steps), platforms: cut(st.world.platforms), obstacles,
    flyers: obstacles.filter((o) => o.flyer).map((o) => ({ ...o })),
  };
}

// A fingerprint of what is on screen ahead of Pip: how many starts and far ends of gaps, steps,
// floats and obstacles are in view. It changes when something new comes on screen.
function sight(st) {
  const edge = st.scrollX + W;
  const ahead = st.scrollX + st.pip.x;
  let n = 0;
  const w = st.world;
  for (const o of [...w.gaps, ...w.steps, ...w.platforms, ...inView(st)]) {
    if (o.x + o.w > ahead && o.x < edge) n += o.x + o.w <= edge ? 2 : 1;
  }
  return n;
}

// Plays Pip's body forward from this frame against the real world without changing it.
// wait: the update (0 = the coming one) on which jump is pressed, Infinity for never; hold: frames
// it is held. With mustPass >= 0, the run ends when that jump lands, and counts as safe only if it
// lands after frame mustPass (past the danger); with `after` > 0 Pip must then also still be on the
// ground, untouched, that many frames after landing (time to react before the next jump). steer:
// how Pip walks before the jump, in the air and after landing (see STEERS). duck: the robot crouches
// under birds and swoopers while on the ground, from frame duck.from on and duck.react frames after
// any landing (duck.crouching: it is down already). duck.punch: the first frame it may punch (its
// reaction time and the punch cooldown). It punches walls and Grumbles as it does in play, only when
// free to act (react frames after a landing, punch or crouch), so landing too close to one is a hit.
// Floats bob, flyers move and the scroll speeds up as in the game; brick ledges are solid. Only
// what is on screen now counts (see onScreen): past the right edge the robot assumes flat, empty
// ground. Returns the frame on which Pip leaves the ground he falls from, runs into a step or ledge
// face, touches a hazard or has no ground to jump from, else Infinity.
export function simulate(st, wait, hold, frames, mustPass = -1, after = 0, steer = RUN, duck = { from: 0, react: 0 }) {
  const w = onScreen(st);
  const b = createBody(0, st.pip.y, st.pip.w, st.pip.h);
  Object.assign(b, { vy: st.pip.vy, onGround: st.pip.onGround, holdFrames: st.pip.holdFrames });
  const still = w.obstacles.filter((o) => o.alive && !o.punchable && !o.flyer && o.type !== 'barrel');
  const barrels = w.obstacles.filter((o) => o.alive && o.type === 'barrel').map((o) => ({ o, x: o.x, active: o.active }));
  const ledges = w.platforms.filter((q) => q.solid);
  const punchable = w.obstacles.filter((o) => o.alive && o.punchable && !o.flyer).map((o) => ({ ...o }));
  let scroll = st.scrollX;
  let speed = st.speed;
  let speedT = st.speedT;
  let px = st.pip.x;
  let phase = 'now';
  let landed = Infinity; // the frame the jump landed past the danger
  let airFrom = b.onGround ? Infinity : 0; // the frame Pip last left the ground
  let duckFrom = duck.from;
  let punchFrom = duck.punch ?? 0;
  let fist = 0; // frames the punch has left
  let crouched = !!duck.crouching;
  for (let f = 0; f < frames; f++) {
    const front = scroll + px + b.w; // what the robot sees before this frame, as in courseRobot
    if (f >= punchFrom && punchable.some((o) => o.alive && o.x - front <= PUNCH_REACH + speed * 2 && o.x + o.w > front)) {
      fist = PUNCH_FRAMES;
      punchFrom = f + Math.max(duck.react, PUNCH_CD);
      duckFrom = Math.max(duckFrom, f + duck.react);
    }
    if (speedT < SPEED_EASE) speed = st.speedFrom + (st.speedTo - st.speedFrom) * (++speedT / SPEED_EASE); // as the game eases it
    else speed = st.speedTo;
    scroll += speed;
    if (f === wait && startJump(b)) phase = 'air';
    px = walkTo(px, steer[phase]);
    const left = scroll + px;
    if (faceHit(w, left, left + b.w, b.y + b.h) !== null) return f;
    bobFloats(w, st.clock + f + 1, b, left);
    const prev = { x: left - speed, y: b.y, w: b.w, h: b.h };
    const wasGround = b.onGround;
    stepBody(b, f >= wait && f < wait + hold, supportsAt(w, left, left + b.w));
    if (b.onGround && !wasGround) {
      duckFrom = Math.max(duckFrom, f + duck.react);
      punchFrom = Math.max(punchFrom, f + duck.react);
    }
    for (const o of w.flyers) if (o.alive) stepFlyer(o, scroll, left + b.w / 2, speed);
    const threat = b.onGround && headThreat(w.flyers, left, b.w, speed);
    if (threat && !crouched && f >= duckFrom) { // a crouch is a reaction too: nothing else for react frames
      crouched = true;
      duckFrom = f + duck.react;
      punchFrom = Math.max(punchFrom, f + duck.react);
    } else if (!threat) crouched = false;
    const h = crouched ? CROUCH_H : PIP_H;
    if (b.h !== h) setSize(b, b.w, h);
    const { bonk, face } = ledgeContact(ledges, prev, { x: left, y: b.y, w: b.w, h: b.h });
    if (face) return f;
    if (bonk) { b.y = bonk.y + bonk.h; b.vy = 0; b.holdFrames = 99; }
    if (b.onGround) airFrom = Infinity;
    else if (airFrom === Infinity) airFrom = f;
    if (b.y > H) return airFrom;
    const me = shrink({ x: left, y: b.y, w: b.w, h: b.h }, 4);
    for (const o of still) if (aabb(me, shrink(o, 4))) return f;
    for (const o of w.flyers) if (o.alive && aabb(me, shrink(o, 4))) return f;
    if (fist > 0) {
      fist--;
      const box = { x: left + b.w, y: b.y + 8, w: PUNCH_REACH, h: b.h - 16 };
      for (const o of punchable) if (o.alive && aabb(box, o)) o.alive = false;
    }
    for (const o of punchable) if (o.alive && aabb(me, shrink(o, 4))) return f;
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
function planJump(st, react, duck) {
  const steers = walkTo(st.pip.x, 1) > st.pip.x ? [HOME, ...STEERS] : STEERS;
  const dangers = new Map();
  for (const { now } of steers) {
    if (!dangers.has(now)) dangers.set(now, simulate(st, Infinity, 0, 2 * LOOK, -1, 0, { now, air: now, land: now }, duck));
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
          const ok = simulate(st, k, hold, k + 90 + after, danger, after, steer, duck) === Infinity;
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
  let crouching = false;
  let seen = null; // what was on screen when it jumped, while it walks home in the air
  let noticed = Infinity; // when something new came on screen during that jump
  let frame = 0;
  return () => {
    frame++;
    const p = st.pip;
    if (p.onGround && !wasGround) { // just landed: needs a moment, and plans afresh after it
      busy = who.react;
      quiet = 0;
      plan = null;
      if (phase === 'air') phase = 'land';
    }
    wasGround = p.onGround;
    if (busy > 0) busy--;
    if (quiet > 0) quiet--;
    r.input.release('action');
    const front = st.scrollX + p.x + p.w;
    if (busy === 0 && st.punchCd === 0 && st.world.obstacles.some((o) => o.alive && o.punchable && !o.flyer
      && o.x - front <= PUNCH_REACH + st.speed * 2 && o.x + o.w > front)) {
      r.input.press('action');
      busy = who.react;
      plan = null; // a punch takes its reaction time too: plan the jump again after it
    }
    const duck = { from: crouching ? 0 : busy, react: who.react, punch: Math.max(busy, st.punchCd), crouching };
    const threat = p.onGround && headThreat(st.world.obstacles.filter((o) => o.flyer), st.scrollX + p.x, p.w, st.speed);
    // A crouch is a reaction like a punch: it needs busy 0, takes the reaction time, and drops an
    // uncommitted jump plan. Never mid-jump or with a jump committed (the jump would come too soon).
    if (threat && !crouching && busy === 0 && hold === 0 && !(plan && plan.fixed)) {
      r.input.press('crouch'); crouching = true; busy = who.react; plan = null;
    } else if (!threat && crouching) { r.input.release('crouch'); crouching = false; }
    // Until it commits, the robot thinks again when more comes on screen, and every REPLAN frames.
    if (plan && !plan.fixed && (sight(st) !== plan.sight || ++plan.age >= REPLAN)) plan = null;
    if (!plan && hold === 0 && busy === 0 && quiet === 0 && p.onGround) {
      phase = 'now';
      const home = walkTo(p.x, 1) > p.x;
      if (home && simulate(st, Infinity, 0, LOOK, -1, 0, HOME, duck) === Infinity) { steer = HOME; quiet = QUIET; }
      else if (simulate(st, Infinity, 0, LOOK, -1, 0, RUN, duck) === Infinity) { steer = RUN; quiet = QUIET; }
      // Walking back only puts most dangers off; a sensible player does it for a falling rock alone.
      else if (inView(st).some((o) => o.type === 'rock' && o.alive) && simulate(st, Infinity, 0, LOOK, -1, 0, BACK, duck) === Infinity) { steer = BACK; quiet = QUIET; }
      else {
        plan = { ...planJump(st, who.react, duck), sight: sight(st), fixed: false, age: 0 };
        steer = plan.steer;
      }
    }
    if (plan && !plan.fixed && plan.wait <= who.jitter) { // commits now; a jittery robot may then be early or late
      plan.fixed = true;
      if (who.jitter) plan.wait = Math.max(0, plan.wait + randInt(rng, -who.jitter, who.jitter));
    }
    if (plan && plan.fixed && plan.wait <= 0) {
      r.input.release('jump');
      r.input.press('jump');
      if (crouching) { r.input.release('crouch'); crouching = false; }
      hold = plan.hold;
      plan = null;
      phase = 'air';
      seen = steer.air > 0 || steer.land > 0 ? new Set(inView(st)) : null;
      noticed = Infinity;
    } else if (plan) plan.wait--;
    // Walking home through a jump lands it further on, which eats the room a chain leaves after a
    // centred jump (chainNextX). Seeing a new hazard come on screen in the meantime, it stops walking
    // once its reaction time has passed, if that is safe.
    if (seen && phase !== 'now') {
      if (noticed === Infinity && inView(st).some((o) => o.alive && !seen.has(o))) noticed = frame;
      if (frame - noticed >= who.react) {
        if (simulate(st, Infinity, 0, LOOK, -1, 0, RUN, duck) === Infinity) steer = RUN;
        seen = null;
      }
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
    st.seeds = []; // course robots never take the seed (spec §7)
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

// Spec §5.2: a rock aims where an unsteered Pip would be, and its 60-frame shadow is more than any
// level's react, so the robot must step aside. Laid alone on a cleared course at the robot's spot.
test('course robots: a skilled player steps aside from a falling rock without losing a life', () => {
  for (const n of [13, 16, 20]) {
    const r = headless(1);
    const st = r.st;
    r.game.debug.jumpTo(n, 100);
    st.nextFightAt = Infinity;
    st.world.nextDoorX = Infinity;
    st.world.doors = [];
    clearCourse(st);
    const tick = courseRobot(r, SKILLED, 1);
    for (let i = 0; i < 120; i++) { tick(); r.game.update(); } // walks to its spot
    st.invuln = 0;
    st.lives = 3;
    const rock = makeFlyer('rock', st.scrollX + st.pip.x + 600, st.speed);
    st.world.obstacles.push(rock);
    let stepped = false;
    let shadowAt = null;
    for (let i = 0; i < 240; i++) {
      tick();
      if (rock.t !== null && r.input.isHeld('left')) stepped = true;
      r.game.update();
      if (shadowAt === null && rock.t !== null) shadowAt = st.pip.x;
    }
    assert(shadowAt !== null && !rock.alive, `level ${n}: the rock never fell`);
    assert(stepped, `level ${n}: the robot never stepped aside`);
    assert(st.lives === 3, `level ${n}: lost a life to the rock`);
  }
});

// The world as a twin robot sees it: the real one plus a wall of junk that starts past the screen's
// right edge (pits, steps, floats, spikes, walls, barrels, flyers). A robot that only uses what is on
// screen must decide exactly as it does on the real world.
function withJunkPastEdge(world, st) {
  const edge = st.scrollX + W;
  const gaps = [...world.gaps];
  const steps = [...world.steps];
  const platforms = [...world.platforms];
  const obstacles = [...world.obstacles];
  for (let x = edge + 1; x < edge + 3000; x += 300) {
    gaps.push({ x, w: 120, kind: 'pit' });
    steps.push({ x: x + 130, w: 60, h: 120 });
    platforms.push({ x: x + 200, y: 452, w: 50, h: 16, kind: 'log', bob: true, baseY: 452, phase: 1 });
    obstacles.push({ type: 'spikes', x: x + 60, y: 430, w: 60, h: 30, alive: true, punchable: false });
    obstacles.push({ type: 'barrel', x: x + 250, y: 416, w: 44, h: 44, alive: true, punchable: false, vx: -1.5, active: true });
    obstacles.push({ type: 'wall', x: x + 280, y: 290, w: 64, h: 170, alive: true, punchable: true });
    obstacles.push(makeFlyer('bird', x + 150, 8), makeFlyer('rock', x + 220, 8));
  }
  return { ...world, gaps, steps, platforms, obstacles };
}

// The real world plus a rock 300 px ahead of Pip whose shadow has not appeared: the game draws
// nothing for it yet, so a robot that only uses what a player sees must decide as it does without it.
function withHiddenRock(world, st) {
  return { ...world, obstacles: [...world.obstacles, makeFlyer('rock', st.scrollX + st.pip.x + 300, st.speed)] };
}

const TWINS = [['junk past the screen edge', withJunkPastEdge], ['a rock with no shadow yet', withHiddenRock]];

// Plays a course run with `who` and one twin robot per TWINS world, which adds only things a player
// cannot see. Returns the reaction-rule breaches (a jump, punch or crouch press fewer than react - 1
// frames after a landing, punch or crouch) and, per twin, the first frame where its input differed
// (it used something unseen), else -1.
function auditRun(seed, who, maxM) {
  const r = headless(seed);
  const st = r.st;
  st.lives = 3;
  st.nextFightAt = Infinity;
  st.world.nextDoorX = Infinity;
  st.world.doors = [];
  const tick = courseRobot(r, who, seed);
  const twins = TWINS.map(([, view]) => {
    const input = createInput();
    const twinSt = new Proxy(st, { get: (t, k) => (k === 'world' ? view(t.world, t) : t[k]) });
    return { input, tick: courseRobot({ st: twinSt, input }, who, seed) };
  });
  const breaches = [];
  let frame = 0;
  let wasGround = st.pip.onGround;
  let lastEvent = -Infinity; // the latest landing or punch
  const press = r.input.press;
  r.input.press = (a) => {
    if (a === 'jump' || a === 'action' || a === 'crouch') {
      if (frame - lastEvent < who.react - 1) breaches.push(`${a} at frame ${frame}, ${frame - lastEvent} after a landing, punch or crouch`);
      if (a === 'action' || a === 'crouch') lastEvent = frame;
    }
    press(a);
  };
  const differs = twins.map(() => -1);
  while (r.game.phase === 'run' && st.scrollX / PX_PER_M < maxM) {
    if (st.pip.onGround && !wasGround) lastEvent = frame;
    wasGround = st.pip.onGround;
    st.seeds = [];
    for (const t of twins) t.tick();
    tick();
    twins.forEach((t, i) => {
      if (differs[i] < 0 && ['jump', 'action', 'left', 'right', 'crouch'].some((a) => r.input.isHeld(a) !== t.input.isHeld(a))) differs[i] = frame;
    });
    r.game.update();
    frame++;
  }
  return { breaches, differs };
}

test('course robots: they react (jump, punch, crouch) no faster than their reaction time, and only use what a player sees', () => {
  for (const [who, seed] of [[SKILLED, 1], [RELAXED, 1], [RELAXED, 3]]) {
    const { breaches, differs } = auditRun(seed, who, END_M);
    const tag = `react ${who.react} seed ${seed}`;
    assert(breaches.length === 0, `${tag}: ${breaches.length} early presses, first ${breaches[0]}`);
    TWINS.forEach(([what], i) => assert(differs[i] < 0, `${tag}: ${what} changed its input at frame ${differs[i]}`));
  }
});
