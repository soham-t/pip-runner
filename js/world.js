import {
  GROUND_Y, PLATFORM_Y, PLATFORM_H, COIN_R, PIP_W, PIP_H, WALL_W, WALL_H, GRUMBLE_W, GRUMBLE_H,
  SPIKE_W, SPIKE_H, BARREL_R, BARREL_ROLL, REACT_FRAMES,
} from './constants.js';
import { jumpProfile } from './physics.js';
import { randRange, randInt } from './rng.js';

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

export function createWorld(rng) {
  return { rng, nextX: 700, gaps: [], obstacles: [], coins: [], platforms: [], spawnHazards: true };
}

export function generateUntil(world, untilX, speed) {
  while (world.nextX < untilX) addSegment(world, speed);
}

function addSegment(world, speed) {
  const roll = world.rng();
  if (!world.spawnHazards) {
    if (roll < 0.35) addGap(world, speed);
    else if (roll < 0.6) addPlatform(world, speed);
    else addCoinRun(world);
    return;
  }
  if (roll < 0.15) addCoinRun(world);
  else if (roll < 0.27) addPlatform(world, speed);
  else if (roll < 0.42) addGap(world, speed);
  else if (roll < 0.57) addObstacle(world, speed, 'spikes');
  else if (roll < 0.7) addObstacle(world, speed, 'barrel');
  else if (roll < 0.85) addObstacle(world, speed, 'wall');
  else addObstacle(world, speed, 'grumble');
}

function after(world, end, speed) {
  world.nextX = end + hazardSpacing(speed) + world.rng() * speed * 60;
}

function addCoinRun(world) {
  const n = randInt(world.rng, 4, 8);
  const x0 = world.nextX;
  for (let i = 0; i < n; i++) world.coins.push({ x: x0 + i * 40, y: GROUND_Y - 30, taken: false });
  world.nextX = x0 + n * 40 + 80;
}

function addPlatform(world, speed) {
  const x0 = world.nextX;
  const w = randInt(world.rng, 160, 260);
  world.platforms.push({ x: x0, y: PLATFORM_Y, w, h: PLATFORM_H });
  const n = Math.floor(w / 40);
  for (let i = 0; i < n; i++) world.coins.push({ x: x0 + 20 + i * 40, y: PLATFORM_Y - 24, taken: false });
  after(world, x0 + w, speed); // spacing after platforms stops Pip jumping a wall from a platform
}

function addGap(world, speed) {
  const x0 = world.nextX;
  const w = Math.max(60, Math.min(speed * randRange(world.rng, 14, 24), maxGapWidth(speed)));
  world.gaps.push({ x: x0, w });
  // Coin arc that traces a full jump centred on the gap.
  const air = speed * FULL_JUMP.airFrames;
  const takeoff = x0 + w / 2 - air / 2;
  for (let f = 4; f < FULL_JUMP.airFrames; f += 6) {
    world.coins.push({ x: takeoff + speed * f, y: GROUND_Y - FULL_JUMP.path[f - 1] - PIP_H / 2, taken: false });
  }
  after(world, x0 + w, speed);
}

function addObstacle(world, speed, type) {
  const pad = type === 'barrel' ? BARREL_PAD : 0;
  const [w, h] = SIZES[type];
  const x = world.nextX + pad;
  const o = { type, x, y: GROUND_Y - h, w, h, alive: true, hitPip: false, punchable: PUNCHABLE.has(type) };
  if (type === 'barrel') Object.assign(o, { vx: -BARREL_ROLL, rot: 0, active: false });
  world.obstacles.push(o);
  after(world, x + w + pad, speed);
}

export function clearHazardsBeyond(world, x) {
  world.obstacles = world.obstacles.filter((o) => o.x < x);
}

export function prune(world, minX) {
  world.obstacles = world.obstacles.filter((o) => o.x + o.w > minX);
  world.gaps = world.gaps.filter((g) => g.x + g.w > minX);
  world.platforms = world.platforms.filter((p) => p.x + p.w > minX);
  world.coins = world.coins.filter((c) => !c.taken && c.x + COIN_R > minX);
}

export function gapAt(world, x) {
  return world.gaps.find((g) => x >= g.x && x <= g.x + g.w) || null;
}

export function supportsAt(world, left, right) {
  const tops = [];
  if (!gapAt(world, (left + right) / 2)) tops.push(GROUND_Y);
  for (const p of world.platforms) if (right > p.x && left < p.x + p.w) tops.push(p.y);
  return tops;
}
