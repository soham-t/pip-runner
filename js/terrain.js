// Ground that isn't flat: raised steps (and, from Task 4, water and lava pools crossed on floats).
// Pure geometry and generation helpers; world.js decides where things go.
import { GROUND_Y } from './constants.js';
import { randInt, randRange } from './rng.js';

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

export const FLOAT_TOP = GROUND_Y - 8; // floats sit just above the water line
export const FLOAT_BOB = 6;
const FLOAT_SIZE = { log: [70, 90], pad: [50, 60], pier: [100, 130], crate: [48, 56], stone: [50, 60] };
export const BOBBING = new Set(['log', 'pad', 'crate']);

// Footholds across a pool: bank, float, ..., bank. Every hop is at most 0.85 x hopMax.
export function poolLayout(rng, x0, floatKinds, hopMax, maxWidth) {
  const hop = () => hopMax * randRange(rng, 0.5, 0.85);
  const target = maxWidth * randRange(rng, 0.65, 1);
  const floats = [];
  const ends = [x0];
  do {
    const kind = floatKinds[randInt(rng, 0, floatKinds.length - 1)];
    const [lo, hi] = FLOAT_SIZE[kind];
    const fx = ends[ends.length - 1] + hop();
    const fw = randInt(rng, lo, hi);
    floats.push({ x: fx, w: fw, kind });
    ends.push(fx + fw);
  } while (ends[ends.length - 1] - x0 + hopMax < target);
  let w;
  for (;;) {
    w = ends[ends.length - 1] - x0 + hop();
    if (w <= maxWidth || floats.length === 1) break;
    floats.pop();
    ends.pop();
  }
  return { w, floats };
}

// Logs, pads and crates bob +/- FLOAT_BOB. A body standing on one moves with it.
export function bobFloats(world, clock, body, bodyLeft) {
  for (const f of world.platforms) {
    if (!f.bob) continue;
    const ny = f.baseY + FLOAT_BOB * Math.sin(clock * 0.05 + f.phase);
    const riding = body && body.onGround && Math.abs(body.y + body.h - f.y) < 0.5
      && bodyLeft + body.w > f.x && bodyLeft < f.x + f.w;
    if (riding) body.y += ny - f.y;
    f.y = ny;
  }
}
