// The secret sky stage behind a sky door: clouds and coins, no obstacles, BONUS_FRAMES long.
// The course gets harder by level (spec §5.3): longer hops, narrower clouds, bigger climbs and,
// from level 12, every other cloud drifting up and down.
import { W, GROUND_Y, PIP_X, PIP_H, PIP_W } from './constants.js';
import { randInt, randRange } from './rng.js';
import { maxGapWidth, FULL_JUMP } from './world.js';
import { bonusTune } from './levels.js';

export const BONUS_FRAMES = 720;
export const BONUS_HOP = 0.75; // level 2's hop cap: share of a max jump
export const DRIFT = 30; // drifting clouds move this many px up and down...
export const DRIFT_FRAMES = 180; // ...over this many frames (3 s)
const CLOUD_H = 18;

// How far Pip can hop onto a cloud `climb` px higher (negative = lower): the last frame of a full
// jump still at least that high, as distance, plus his width (his box only has to reach the cloud's
// edge), less an 8 px margin.
export function hopReach(speed, climb) {
  let last = FULL_JUMP.airFrames;
  if (climb > 0) {
    last = 0;
    for (let f = 1; f <= FULL_JUMP.path.length; f++) if (FULL_JUMP.path[f - 1] >= climb) last = f;
  }
  return speed * last + PIP_W - 8;
}

export function createBonus(rng, speed, tune = bonusTune(2)) {
  const length = speed * BONUS_FRAMES + W + 400;
  const first = { x: 0, y: GROUND_Y - 80, w: PIP_X + 420, h: CLOUD_H };
  const clouds = [first];
  const coins = [];
  const hopMax = tune.hop * maxGapWidth(speed);
  const air = speed * FULL_JUMP.airFrames;
  let x = first.w;
  let y = first.y;
  while (x < length) {
    const share = randRange(rng, tune.gapMin, 1);
    const ny = Math.max(GROUND_Y - 150, Math.min(GROUND_Y - 50, y + randInt(rng, -tune.climb, tune.climb)));
    const drift = tune.drift && clouds.length % 2 === 1; // every other cloud, never the first
    const prevDrift = !!clouds[clouds.length - 1].drift;
    const worst = y - ny + (drift || prevDrift ? DRIFT : 0); // the climb with the drift at its worst point
    const gap = Math.min(hopMax * share, hopReach(speed, worst));
    const c = { x: x + gap, y: ny, w: randInt(rng, tune.wMin, tune.wMax), h: CLOUD_H };
    if (drift) Object.assign(c, { drift: true, baseY: ny, phase: rng() * Math.PI * 2 });
    clouds.push(c);
    const takeoff = x + gap / 2 - air / 2;
    for (let f = 4; f < FULL_JUMP.airFrames; f += 5) {
      coins.push({ x: takeoff + speed * f, y: Math.min(y, ny) - FULL_JUMP.path[f - 1] - PIP_H / 2, taken: false });
    }
    for (let i = 0; i < Math.floor(c.w / 40); i++) coins.push({ x: c.x + 20 + i * 40, y: ny - 24, taken: false });
    x = c.x + c.w;
    y = ny;
  }
  return { t: 0, x: 0, clouds, coins };
}

// Moves drifting clouds to this frame's height, carrying Pip if he stands on one.
// left: Pip's left edge in course x.
export function driftClouds(b, body, left) {
  for (const c of b.clouds) {
    if (!c.drift) continue;
    const ny = c.baseY + DRIFT * Math.sin((b.t * 2 * Math.PI) / DRIFT_FRAMES + c.phase);
    const riding = body.onGround && Math.abs(body.y + body.h - c.y) < 0.5 && left + body.w > c.x && left < c.x + c.w;
    if (riding) body.y += ny - c.y;
    c.y = ny;
  }
}

export function bonusSupports(b, left, right) {
  return b.clouds.filter((c) => right > c.x && left < c.x + c.w).map((c) => c.y);
}

export function tickBonus(b, speed) {
  b.t++;
  b.x += speed;
  return b.t >= BONUS_FRAMES;
}
