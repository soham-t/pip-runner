// The secret sky stage behind a sky door: clouds and coins, no obstacles, BONUS_FRAMES long.
import { W, GROUND_Y, PIP_X, PIP_H } from './constants.js';
import { randInt, randRange } from './rng.js';
import { maxGapWidth, FULL_JUMP } from './world.js';

export const BONUS_FRAMES = 720;
export const BONUS_HOP = 0.75; // cloud gaps are at most this share of a max jump
const CLOUD_H = 18;

export function createBonus(rng, speed) {
  const length = speed * BONUS_FRAMES + W + 400;
  const first = { x: 0, y: GROUND_Y - 80, w: PIP_X + 420, h: CLOUD_H };
  const clouds = [first];
  const coins = [];
  const hopMax = BONUS_HOP * maxGapWidth(speed);
  const air = speed * FULL_JUMP.airFrames;
  let x = first.w;
  let y = first.y;
  while (x < length) {
    const gap = hopMax * randRange(rng, 0.4, 1);
    const ny = Math.max(GROUND_Y - 150, Math.min(GROUND_Y - 50, y + randInt(rng, -60, 60)));
    const c = { x: x + gap, y: ny, w: randInt(rng, 180, 300), h: CLOUD_H };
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

export function bonusSupports(b, left, right) {
  return b.clouds.filter((c) => right > c.x && left < c.x + c.w).map((c) => c.y);
}

export function tickBonus(b, speed) {
  b.t++;
  b.x += speed;
  return b.t >= BONUS_FRAMES;
}
