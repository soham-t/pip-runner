import {
  GROUND_Y, PLATFORM_Y, PLATFORM_H, COIN_R, PIP_W, PIP_H, WALL_W, WALL_H, GRUMBLE_W, GRUMBLE_H,
  SPIKE_W, SPIKE_H, BARREL_R, BARREL_ROLL, REACT_FRAMES, PX_PER_M, PUNCH_ACTIVE_MS, FRAME_MS, H, STOMP_BOUNCE, MAX_JUMP_HOLD_FRAMES,
} from './constants.js';
import { jumpProfile, createBody, stepBody, aabb, stomps, fallFrames } from './physics.js';
import { randRange, randInt } from './rng.js';
import { stepBlocks, poolLayout, FLOAT_TOP, BOBBING } from './terrain.js';
import { levelSpec, levelAtX, levelStartX, LEVEL_COUNT, GATE_PX, DOOR_AT_M, BRICK_AT_M } from './levels.js';
import { isFlyer, flyerKinds, makeFlyer, FLYER_SIZE, DUCK } from './flyers.js';
import { rollPowerup, nextItemM } from './powerups.js';

export const FULL_JUMP = jumpProfile(true);
export const PUNCHABLE = new Set(['wall', 'grumble']);
const BARREL_PAD = 240; // barrels roll toward Pip, so they get extra room on both sides
const SIZES = {
  spikes: [SPIKE_W, SPIKE_H],
  wall: [WALL_W, WALL_H],
  grumble: [GRUMBLE_W, GRUMBLE_H],
  barrel: [BARREL_R * 2, BARREL_R * 2],
};

export function hazardSpacing(speed) {
  return speed * (FULL_JUMP.airFrames + REACT_FRAMES);
}

export function maxGapWidth(speed) {
  return speed * FULL_JUMP.airFrames * 0.8 - PIP_W;
}

// The clear run after a segment in a leveled world (spec §3.1): a full jump plus `react` frames.
export function segmentGap(speed, react) {
  return speed * (FULL_JUMP.airFrames + react);
}

// Hazard chains (spec §3.2): 2 to chainMax hazards back to back, each with just enough room.
export const CHAIN_PIT = 0.85; // chain pits are at most this share of a max jump
export const PUNCH_FRAMES = Math.round(PUNCH_ACTIVE_MS / FRAME_MS); // 15
export const chainReact = (react) => Math.max(8, react - 10);
const isJump = (type) => type === 'pit' || type === 'spikes' || type === 'barrel' || type === 'bat';

// Pip's centre (world x) where a full jump centred on [x, x + w] leaves the ground and lands.
export const jumpTakeoff = (x, w, speed) => x + w / 2 - (speed * FULL_JUMP.airFrames) / 2;
export const jumpLanding = (x, w, speed) => x + w / 2 + (speed * FULL_JUMP.airFrames) / 2;

// The first x where the next chain piece (type, width w) may start after `prev` ({ type, x, w }).
// After a jump hazard Pip is free at the landing point; after a punch or duck hazard, once past its
// far face. A jump hazard then needs `cr` frames of ground before its centred take-off; a duck hazard
// (a bird or swooper, spec §5.2) needs `cr` frames before Pip's front reaches it; a punch hazard
// needs `cr` frames plus the punch's active frames.
export function chainNextX(prev, type, w, speed, cr) {
  const free = isJump(prev.type) ? jumpLanding(prev.x, prev.w, speed) : prev.x + prev.w + PIP_W / 2;
  if (isJump(type)) return free + speed * cr - jumpTakeoff(0, w, speed);
  if (DUCK.has(type)) return free + speed * cr + PIP_W / 2;
  return free + speed * (cr + PUNCH_FRAMES) + PIP_W / 2;
}

// Fight arenas keep today's pacing, so the course tuning never moves fight balance (plan ruling R3).
const arenaSpacing = (n) => +Math.max(1, 1.6 - 0.04 * (n - 1)).toFixed(2);

const GATE_HALF = GATE_PX / 2;
const LEVEL_PX = levelStartX(2); // one level in px
const EASE_PX = 2000; // just after a level mark Pip is still speeding up, so widths use the slower speed
const ARENA_GAP = 0.6; // arena pits are at most this share of a max jump
const MIN_ROOM = 600; // no segment starts unless this much room is left before the next gate
export const BRICK_W = 48; // the power brick row (spec §6.1): three bricks, the middle one glowing
export const BRICK_H = 32;
export const BRICK_Y = GROUND_Y - 150 - BRICK_H; // 278: the row's bottom is 150 px up, at y 310

export function createWorld(rng, { leveled = false, startLevel = 1 } = {}) {
  const base = leveled ? levelStartX(startLevel) : 0;
  return {
    rng, leveled, clock: 0, chainId: 0, nextX: base + 700,
    gaps: [], steps: [], obstacles: [], coins: [], platforms: [], items: [], doors: [],
    spawnHazards: true,
    calm: false, // set once the boss is beaten: only flat ground and coins from then on
    nextItemX: leveled ? base + nextItemM(rng) * PX_PER_M : Infinity,
    nextDoorX: leveled ? levelStartX(Math.max(2, startLevel)) + randInt(rng, DOOR_AT_M[0], DOOR_AT_M[1]) * PX_PER_M : Infinity,
    extrasAt: -Infinity, // where the last power-up or sky door went (a brick row keeps clear of it)
    nextBrickX: leveled ? base + randInt(rng, BRICK_AT_M[0], BRICK_AT_M[1]) * PX_PER_M : Infinity,
  };
}

export function nextGateX(x) {
  return x < levelStartX(LEVEL_COUNT + 1) ? levelStartX(levelAtX(x) + 1) : Infinity;
}

export function widthSpeedAt(x) {
  const n = levelAtX(x);
  return n > 1 && x - levelStartX(n) < EASE_PX ? levelSpec(n - 1).speed : levelSpec(n).speed;
}

// speed is only used by worlds that are not level-aware (the original endless mode and its tests).
export function generateUntil(world, untilX, speed) {
  while (world.nextX < untilX) {
    if (!world.leveled) { addSegment(world, { speed, widthSpeed: speed, room: Infinity, lv: null }); continue; }
    const lastGate = Math.floor(world.nextX / LEVEL_PX) * LEVEL_PX;
    if (lastGate > 0 && lastGate <= levelStartX(LEVEL_COUNT + 1) && world.nextX < lastGate + GATE_HALF) {
      world.nextX = lastGate + GATE_HALF; // never start a segment inside the gate just behind us
      continue;
    }
    const gate = nextGateX(world.nextX);
    const room = gate - GATE_HALF - world.nextX;
    if (room < MIN_ROOM) { world.nextX = gate + GATE_HALF; continue; }
    const lv = levelSpec(levelAtX(world.nextX));
    addSegment(world, { speed: lv.speed, widthSpeed: widthSpeedAt(world.nextX), room, lv });
  }
}

function addSegment(world, g) {
  if (world.calm) { addCoinRun(world); return; }
  const roll = world.rng();
  if (!world.spawnHazards) {
    if (roll < 0.35) addGap(world, g, ARENA_GAP);
    else if (roll < 0.6) addPlatform(world, g);
    else addCoinRun(world);
    return;
  }
  if (!g.lv) { // the original endless mix: keep exactly as it is (world.test.js pins it)
    if (roll < 0.15) addCoinRun(world);
    else if (roll < 0.27) addPlatform(world, g);
    else if (roll < 0.42) addGap(world, g);
    else if (roll < 0.57) addObstacle(world, g, 'spikes');
    else if (roll < 0.7) addObstacle(world, g, 'barrel');
    else if (roll < 0.85) addObstacle(world, g, 'wall');
    else addObstacle(world, g, 'grumble');
    return;
  }
  if (world.nextX >= world.nextBrickX) { // about one power brick a level (spec §6.1)
    const n = levelAtX(world.nextX);
    const here = n === levelAtX(world.nextBrickX);
    const placed = here && addBrickRow(world, g);
    const wait = here && !placed && world.nextX - levelStartX(n) < 220 * PX_PER_M && world.nextX - world.extrasAt < segmentGap(g.speed, g.lv.course.react) + 50; // a door or power-up is just behind: try the next stretch
    if (!wait) world.nextBrickX = n < LEVEL_COUNT ? levelStartX(n + 1) + randInt(world.rng, BRICK_AT_M[0], BRICK_AT_M[1]) * PX_PER_M : Infinity;
    if (placed) return;
  }
  const f = world.rng(); // leveled worlds roll once more for the world's own features
  if (g.lv.pool && f < 0.15 && addPool(world, g)) return;
  if (g.lv.stepCap && f >= 0.15 && f < 0.35 && addSteps(world, g)) return;
  if (g.lv.platformBoost && f >= 0.35 && f < 0.45) { addPlatform(world, g); return; }
  const c = g.lv.course;
  if (roll >= c.hazardShare) { // a breather: coins or a plain platform, in today's 55 : 45 ratio
    if (world.rng() < 0.55) addCoinRun(world); else addPlatform(world, g);
    return;
  }
  if (c.chain > 0 && world.rng() < c.chain && addChain(world, g)) return;
  addHazard(world, g, pickHazard(world.rng, c, g.lv.n));
}

// One hazard type for a leveled segment (spec §3.1, §5.2): a flyer at the level's flyer share, else
// pits a fifth of the time, then walls and Grumbles at the level's punch share, then spikes or a
// barrel in today's 54 : 46 ratio. noBarrel: chains never put a barrel after another piece (plan
// ruling R2). inChain: no rocks in chains. Level 1 (flyerShare 0) rolls exactly as before.
function pickHazard(rng, c, n, noBarrel = false, inChain = false) {
  if (c.flyerShare && rng() < c.flyerShare) {
    const kinds = flyerKinds(n, inChain);
    return kinds[randInt(rng, 0, kinds.length - 1)];
  }
  if (rng() < 0.2) return 'pit';
  if (rng() < c.punchShare) return rng() < 0.5 ? 'wall' : 'grumble';
  if (noBarrel) return 'spikes';
  return rng() < 0.54 ? 'spikes' : 'barrel';
}

function addHazard(world, g, type) {
  if (type === 'pit') addGap(world, g);
  else if (isFlyer(type)) addFlyer(world, g, type);
  else addObstacle(world, g, type);
}

// Birds and bats fly at Pip like barrels roll, so they get the same room on both sides.
function addFlyer(world, g, type) {
  const pad = type === 'bird' || type === 'bat' ? BARREL_PAD : 0;
  const o = makeFlyer(type, world.nextX + pad, g.speed);
  world.obstacles.push(o);
  after(world, o.x + o.w + pad, g);
}

function after(world, end, g) {
  if (!g.lv) { world.nextX = end + hazardSpacing(g.speed) + world.rng() * g.speed * 60; return; }
  if (!world.spawnHazards) world.nextX = end + hazardSpacing(g.speed) * arenaSpacing(g.lv.n) + world.rng() * g.speed * 60;
  else world.nextX = end + segmentGap(g.speed, g.lv.course.react) + world.rng() * g.speed * 30;
  placeExtras(world, end, world.nextX);
}

export const inGate = (x, margin) => Math.abs(x - Math.round(x / LEVEL_PX) * LEVEL_PX) < GATE_HALF + margin;

// Power-ups and sky doors go in the clear run between two segments.
export function placeExtras(world, a, b) {
  if (!world.spawnHazards) return;
  const mid = (a + b) / 2;
  if (a >= world.nextItemX && !inGate(mid, 40)) {
    world.extrasAt = mid;
    world.items.push({ x: mid - 15, y: GROUND_Y - 130, w: 30, h: 30, kind: rollPowerup(world.rng, levelSpec(levelAtX(mid)).course.heartShare), taken: false });
    world.nextItemX = a + nextItemM(world.rng) * PX_PER_M;
  }
  if (a >= world.nextDoorX) {
    const n = levelAtX(world.nextDoorX);
    const m = levelAtX(mid);
    if (m === n && !inGate(mid, 40)) world.extrasAt = mid;
    if (m === n && !inGate(mid, 40)) world.doors.push({ x: mid - 24, y: PLATFORM_Y - 70, w: 48, h: 64, used: false });
    if (m >= n && (m > n || !inGate(mid, 40))) {
      const next = m === n ? n + 1 : m; // ran past this level's slot (after a bonus stage): schedule the level we are in
      world.nextDoorX = next <= LEVEL_COUNT ? levelStartX(next) + randInt(world.rng, DOOR_AT_M[0], DOOR_AT_M[1]) * PX_PER_M : Infinity;
    }
  }
}

function addCoinRun(world) {
  const n = randInt(world.rng, 4, 8);
  const x0 = world.nextX;
  for (let i = 0; i < n; i++) world.coins.push({ x: x0 + i * 40, y: GROUND_Y - 30, taken: false });
  world.nextX = x0 + n * 40 + 80;
}

// The power brick row on a calm stretch: the segment before it already left a full segment gap, and
// another follows it, and no power-up or sky door lies just behind (spec §6.1: the row waits a segment).
function addBrickRow(world, g) {
  const w = 3 * BRICK_W;
  const gap = segmentGap(g.speed, g.lv.course.react);
  if (w + gap > g.room) return false;
  if (world.nextX - world.extrasAt < gap + 50) return false; // a power-up or sky door lies just behind
  const x0 = world.nextX;
  world.platforms.push({ x: x0, y: BRICK_Y, w, h: BRICK_H, solid: true, brick: true, glow: { x: x0 + BRICK_W, w: BRICK_W } });
  world.nextX = x0 + w + gap;
  return true;
}

function addPlatform(world, g) {
  const x0 = world.nextX;
  const w = randInt(world.rng, 160, 260);
  world.platforms.push({ x: x0, y: PLATFORM_Y, w, h: PLATFORM_H, solid: world.spawnHazards }); // arena ledges stay one-way, so a fight's warning can end
  const n = Math.floor(w / 40);
  for (let i = 0; i < n; i++) world.coins.push({ x: x0 + 20 + i * 40, y: PLATFORM_Y - 24, taken: false });
  after(world, x0 + w, g); // spacing after platforms stops Pip jumping a wall from a platform
}

// Raised ground: run-up and landing room come from the spacing before and after every segment.
function addSteps(world, g) {
  const blocks = stepBlocks(world.rng, world.nextX, g.lv.stepCap, hazardSpacing(g.speed));
  const end = blocks[blocks.length - 1].x + blocks[blocks.length - 1].w;
  if (end - world.nextX > g.room) return false;
  world.steps.push(...blocks);
  for (const q of blocks) {
    for (let i = 0; i < 4; i++) world.coins.push({ x: q.x + q.w / 2 - 60 + i * 40, y: GROUND_Y - q.h - 30, taken: false });
  }
  after(world, end, g);
  return true;
}

// A pool wider than a jump, crossed on floats; falling in works like a pit.
function addPool(world, g) {
  const hopMax = maxGapWidth(g.widthSpeed);
  const { w, floats } = poolLayout(world.rng, world.nextX, g.lv.floatKinds, hopMax, 2.5 * hopMax);
  if (w > g.room) return false;
  const pool = { x: world.nextX, w, kind: g.lv.pool };
  world.gaps.push(pool);
  for (const f of floats) {
    world.platforms.push({
      x: f.x, y: FLOAT_TOP, w: f.w, h: PLATFORM_H, kind: f.kind,
      bob: BOBBING.has(f.kind), baseY: FLOAT_TOP, phase: world.rng() * Math.PI * 2, pool,
    });
    world.coins.push({ x: f.x + f.w / 2, y: FLOAT_TOP - 30, taken: false });
  }
  after(world, pool.x + w, g);
  return true;
}

// Coin arc that traces a full jump centred on a pit.
function pitCoins(world, x0, w, speed) {
  const takeoff = jumpTakeoff(x0, w, speed);
  for (let f = 4; f < FULL_JUMP.airFrames; f += 6) {
    world.coins.push({ x: takeoff + speed * f, y: GROUND_Y - FULL_JUMP.path[f - 1] - PIP_H / 2, taken: false });
  }
}

function addGap(world, g, share = 1) {
  const x0 = world.nextX;
  const w = Math.max(60, Math.min(g.widthSpeed * randRange(world.rng, 14, 24), share * maxGapWidth(g.widthSpeed)));
  world.gaps.push({ x: x0, w, kind: 'pit' });
  pitCoins(world, x0, w, g.widthSpeed);
  after(world, x0 + w, g);
}

function makeObstacle(type, x, g) {
  const [w, h] = SIZES[type];
  const o = { type, x, y: GROUND_Y - h, w, h, alive: true, hitPip: false, punchable: PUNCHABLE.has(type) };
  if (type === 'barrel') Object.assign(o, { vx: -BARREL_ROLL, rot: 0, active: false, skin: g.lv ? g.lv.barrelSkin : 'barrel' });
  return o;
}

function addObstacle(world, g, type) {
  const pad = type === 'barrel' ? BARREL_PAD : 0;
  const o = makeObstacle(type, world.nextX + pad, g);
  world.obstacles.push(o);
  after(world, o.x + o.w + pad, g);
}

// Lays a chain at world.nextX. Returns false (laying nothing) if it would not fit before the gate.
function addChain(world, g) {
  const c = g.lv.course;
  const cr = chainReact(c.react);
  const count = randInt(world.rng, 2, c.chainMax);
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const type = pickHazard(world.rng, c, g.lv.n, i > 0, true);
    const w = type === 'pit'
      ? Math.max(60, Math.min(g.widthSpeed * randRange(world.rng, 14, 24), CHAIN_PIT * maxGapWidth(g.widthSpeed)))
      : isFlyer(type) ? FLYER_SIZE[type][0] : SIZES[type][0];
    let x;
    if (i === 0) x = world.nextX + (type === 'barrel' ? BARREL_PAD : 0);
    else {
      const prev = pieces[i - 1];
      x = chainNextX(prev, type, w, g.speed, cr);
      if (prev.type === 'pit' && type === 'pit') x = Math.max(x, prev.x + prev.w + PIP_W + g.speed * cr);
      x += world.rng() * g.speed * 6;
    }
    pieces.push({ type, x, w });
  }
  const last = pieces[pieces.length - 1];
  if (last.x + last.w - world.nextX > g.room) return false;
  const id = ++world.chainId;
  for (const q of pieces) {
    if (q.type === 'pit') {
      world.gaps.push({ x: q.x, w: q.w, kind: 'pit', chain: id });
      pitCoins(world, q.x, q.w, g.widthSpeed);
    } else if (isFlyer(q.type)) world.obstacles.push({ ...makeFlyer(q.type, q.x, g.speed, true), chain: id });
    else world.obstacles.push({ ...makeObstacle(q.type, q.x, g), chain: id });
  }
  after(world, last.x + last.w, g);
  return true;
}

// Makes room for a fight arena: everything dangerous that starts at or past x goes. Plain pits stay
// (they are fair); chain pits and pools go, and a pool Pip has already reached keeps all its floats.
export function clearHazardsBeyond(world, x) {
  const liquid = (g) => g.kind === 'water' || g.kind === 'lava';
  world.obstacles = world.obstacles.filter((o) => o.x < x);
  world.steps = world.steps.filter((q) => q.x < x);
  world.gaps = world.gaps.filter((g) => !((liquid(g) || g.chain !== undefined) && g.x >= x));
  world.platforms = world.platforms.filter((p) => !p.pool || world.gaps.includes(p.pool));
  world.items = world.items.filter((it) => it.x < x);
  world.doors = world.doors.filter((d) => d.x < x);
}

// Empties a stretch of the course (used where Pip comes back from a bonus stage).
export function clearRange(world, a, b, keep = () => false) {
  const outside = (o) => keep(o) || o.x + (o.w ?? 0) <= a || o.x >= b;
  for (const k of ['gaps', 'steps', 'obstacles', 'platforms', 'items', 'doors', 'coins']) world[k] = world[k].filter(outside);
}

export function prune(world, minX) {
  world.obstacles = world.obstacles.filter((o) => o.x + o.w > minX);
  world.gaps = world.gaps.filter((g) => g.x + g.w > minX);
  world.steps = world.steps.filter((q) => q.x + q.w > minX);
  world.platforms = world.platforms.filter((p) => p.x + p.w > minX);
  world.coins = world.coins.filter((c) => !c.taken && c.x + COIN_R > minX);
  world.items = world.items.filter((it) => !it.taken && it.x + 40 > minX);
  world.doors = world.doors.filter((d) => !d.used && d.x + d.w > minX);
}

export function gapAt(world, x) {
  return world.gaps.find((g) => x >= g.x && x <= g.x + g.w) || null;
}

export function supportsAt(world, left, right) {
  const tops = [];
  if (!gapAt(world, (left + right) / 2)) tops.push(GROUND_Y);
  for (const q of world.steps) if (right > q.x && left < q.x + q.w) tops.push(GROUND_Y - q.h);
  for (const p of world.platforms) if (right > p.x && left < p.x + p.w) tops.push(p.y);
  return tops;
}

// ---------- the drop back from a sky stage (spec §5.2) ----------
export const landingStats = { fallbacks: 0 }; // test signal: times layLanding found no fair set
export const LANDING_CLEAR = 400; // clear ground after a landing set
const shrink4 = (b) => ({ x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - 8 });

// Plays an unsteered drop (feet at y = 0, vy = 0) with the game's body physics, contact boxes and
// stomp rule. left0: Pip's left edge (world x) as the drop starts. Returns { ok, landX }: ok is false
// if he touches a hazard or falls; landX is his centre's world x when he first stands on the ground.
export function simulateDrop(obstacles, gaps, left0, speed) {
  const body = createBody(0, -PIP_H, PIP_W, PIP_H);
  body.onGround = false;
  const alive = obstacles.map(() => true);
  let left = left0;
  for (let f = 0; f < 300; f++) {
    left += speed;
    const prevFeet = body.y + body.h;
    const mid = left + PIP_W / 2;
    const overGap = gaps.some((g) => mid >= g.x && mid <= g.x + g.w);
    stepBody(body, false, overGap ? [] : [GROUND_Y]);
    if (body.y > H) return { ok: false, landX: mid };
    const stompBox = { x: left, y: body.y, w: PIP_W, h: PIP_H, vy: body.vy };
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (alive[i] && o.type === 'grumble' && stomps(prevFeet, stompBox, o)) {
        alive[i] = false;
        body.y = o.y - body.h;
        body.vy = STOMP_BOUNCE;
        body.holdFrames = MAX_JUMP_HOLD_FRAMES; // same as the game: a held jump never stretches the bounce
        body.onGround = false;
      }
    }
    const box = { x: left, y: body.y, w: PIP_W, h: PIP_H }; // after any stomp
    for (let i = 0; i < obstacles.length; i++) {
      if (alive[i] && aabb(shrink4(box), shrink4(obstacles[i]))) return { ok: false, landX: mid };
    }
    if (body.onGround) return { ok: true, landX: mid };
  }
  return { ok: false, landX: left };
}

// One candidate landing set, or null if an unsteered drop would not get through it at this speed
// and at speed + 0.1, + 0.2 and + 0.3 (a level-up easing in mid-fall; plan ruling R5). easiest: touching Grumbles only.
function landingSet(rng, left0, count, speed, cr, easiest) {
  const cx = left0 + speed * fallFrames(GROUND_Y - GRUMBLE_H) + PIP_W / 2; // Pip's centre as his feet reach a Grumble's top
  const obstacles = [];
  let x = cx - GRUMBLE_W / 2;
  for (let i = 0; i < count; i++) {
    if (i > 0) x += GRUMBLE_W + (easiest || rng() < 0.5 ? 0 : PIP_W + 24 + rng() * 40);
    obstacles.push({ ...makeObstacle('grumble', x, { lv: null }), landing: true });
  }
  const runs = [0, 0.1, 0.2, 0.3].map((d) => speed + d).map((s) => simulateDrop(obstacles, [], left0, s));
  if (!runs.every((run) => run.ok)) return null;
  const landX = Math.max(...runs.map((run) => run.landX));
  const last = obstacles[obstacles.length - 1];
  const gaps = [];
  let end = Math.max(landX, last ? last.x + last.w : 0);
  if (count === 3) { // then a pit or spikes, with landing-plus-reaction room before it (plan ruling R4)
    const pit = rng() < 0.5;
    const w = pit ? Math.max(60, CHAIN_PIT * maxGapWidth(speed) * randRange(rng, 0.5, 1)) : SPIKE_W;
    const free = Math.max(landX, last.x + last.w + PIP_W / 2);
    const hx = free + speed * cr - jumpTakeoff(0, w, speed);
    if (pit) gaps.push({ x: hx, w, kind: 'pit', landing: true });
    else obstacles.push({ ...makeObstacle('spikes', hx, { lv: null }), landing: true });
    end = hx + w;
  }
  return { obstacles, gaps, end };
}

// Lays the stretch an unsteered drop from a sky stage meets (spec §5.2): flat to level 3, then one,
// two or three Grumbles, then (level 13+) a pit or spikes. left0: Pip's left edge (world x) as the
// drop starts. A set that fails the drop check is re-rolled; the last try is touching Grumbles,
// which an unsteered drop always clears (stomp the first, bounce over the rest).
// Returns the world x where the set ends.
export function layLanding(world, left0, level, speed) {
  const count = level <= 3 ? 0 : level <= 7 ? 1 : level <= 12 ? 2 : 3;
  const cr = chainReact(levelSpec(level).course.react);
  for (let t = 0; t <= 8; t++) {
    const set = landingSet(world.rng, left0, count, speed, cr, t === 8);
    if (!set) continue;
    world.obstacles.push(...set.obstacles);
    world.gaps.push(...set.gaps);
    return set.end;
  }
  // Never expected (touching Grumbles always pass). Flat, clear ground is always a way through.
  landingStats.fallbacks++;
  return left0 + speed * fallFrames(GROUND_Y) + PIP_W;
}
