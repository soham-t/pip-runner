// Ground that isn't flat: raised steps (and, from Task 4, water and lava pools crossed on floats).
// Pure geometry and generation helpers; world.js decides where things go.
import { GROUND_Y } from './constants.js';
import { randRange } from './rng.js';

export const STEP_MAX_TOTAL = 150; // the ground is never higher than GROUND_Y − 150

export function groundTopAt(world, x) {
  for (const q of world.steps) if (x >= q.x && x < q.x + q.w) return GROUND_Y - q.h;
  return GROUND_Y;
}

// World x of the step face Pip is running into, or null. bottom = y of Pip's feet.
// Only a face that is higher than his feet counts, so dropping down a step is always safe.
export function faceHit(world, left, right, bottom) {
  for (const q of world.steps) {
    if (GROUND_Y - q.h < bottom - 0.5 && right > q.x && left < q.x) return q.x;
  }
  return null;
}

// One formation: a single tier, or up / higher / back down. Each tier is at least minLen long.
export function stepBlocks(rng, x0, cap, minLen) {
  const len = () => minLen * (1 + 0.5 * rng());
  const h1 = Math.max(20, Math.round(cap * randRange(rng, 0.6, 1)));
  const blocks = [{ x: x0, w: len(), h: h1 }];
  if (rng() < 0.45) {
    const rise = Math.min(cap, STEP_MAX_TOTAL - h1);
    if (rise >= 20) {
      const h2 = h1 + Math.floor(rise * randRange(rng, 0.6, 1));
      const top = { x: x0 + blocks[0].w, w: len(), h: h2 };
      blocks.push(top, { x: top.x + top.w, w: len(), h: h1 });
    }
  }
  return blocks;
}
