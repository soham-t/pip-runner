// The grow seed (spec §6.1) and, from Task 8, the sliding cap. Plain objects in world x.
import { H } from './constants.js';
import { createBody, stepBody } from './physics.js';

export const SEED_W = 24;
export const SEED_H = 24;
export const SEED_VX = 1.5; // it slides forward along the world at this speed
const SEED_POP = -5; // the little hop as it pops out of the brick

// A seed popping out of the top of a brick, centred on world x cx.
export function createSeed(cx, brickTop) {
  const b = createBody(cx - SEED_W / 2, brickTop - SEED_H, SEED_W, SEED_H);
  b.vy = SEED_POP;
  b.onGround = false;
  return { ...b, lost: false };
}

// One frame: slides forward and falls onto whatever surface is under it (supports: their tops).
// speed is the course's scroll speed: SEED_VX is its drift relative to the screen, so it creeps ahead of Pip.
export function stepSeed(seed, supports, speed = 0) {
  seed.x += speed + SEED_VX;
  stepBody(seed, false, supports);
  if (seed.y > H) seed.lost = true;
}
