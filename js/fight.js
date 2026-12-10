// Apple's attacks and Pip's shield. Pure state helpers on plain objects; game.js wires them up.
import { W, GROUND_Y } from './constants.js';
import { randInt } from './rng.js';

export const BLOB_SPEED = 7;
export const BLOB_W = 18;
export const BLOB_H = 14;

export function createAttacks(rng, cfg) {
  return { cd: randInt(rng, cfg.atk[0], cfg.atk[1]), queue: [], aiming: false };
}

// What Apple throws next. Each entry waits `wait` frames after the one before it.
export const BURST_GAP = 12;

export function planAttack(cfg, rng) {
  const kinds = cfg.mixed === 'burst' ? ['blob', 'burst'] : cfg.mixed ? ['blob', 'burst', 'bottle'] : ['blob'];
  const kind = kinds[randInt(rng, 0, kinds.length - 1)];
  if (kind === 'burst') return [{ kind: 'blob', wait: cfg.warn }, { kind: 'blob', wait: BURST_GAP }];
  return [{ kind, wait: cfg.warn }];
}

// One frame of Apple's attack timer: counts down, glows (aiming) for the warning, throws.
// Returns the kinds of shot to throw this frame.
export function attackStep(atk, cfg, rng) {
  const out = [];
  if (atk.queue.length) {
    if (--atk.queue[0].wait <= 0) out.push(atk.queue.shift().kind);
    if (!atk.queue.length) {
      atk.aiming = false;
      atk.cd = randInt(rng, cfg.atk[0], cfg.atk[1]);
    }
    return out;
  }
  if (--atk.cd <= 0) {
    atk.aiming = true;
    atk.queue = planAttack(cfg, rng);
  }
  return out;
}

// A poison blob leaves Apple's carpet and rolls left along the ground, low enough to jump.
export function createBlob(appleBox) {
  return { kind: 'blob', x: appleBox.x - BLOB_W, y: GROUND_Y - BLOB_H - 10, w: BLOB_W, h: BLOB_H };
}

// The bubble in front of and above Pip while he holds the shield.
export function shieldBox(pip) {
  return { x: pip.x - 6, y: pip.y - 14, w: pip.w + 30, h: pip.h + 20 };
}

export const BOTTLE_FRAMES = 50;
export const SPLASH_R = 40;
const LOB_HEIGHT = 150;

// A bottle lobbed from Apple's hand that lands, BOTTLE_FRAMES later, with its centre on targetX.
export function createBottle(appleBox, targetX) {
  const b = { kind: 'bottle', x0: appleBox.x - 10, y0: appleBox.y + 20, tx: targetX, t: 0, w: 14, h: 20 };
  b.x = b.x0;
  b.y = b.y0;
  return b;
}

export function stepBottle(b) {
  b.t++;
  const f = Math.min(1, b.t / BOTTLE_FRAMES);
  b.x = b.x0 + (b.tx - b.w / 2 - b.x0) * f;
  b.y = b.y0 + (GROUND_Y - b.h - b.y0) * f - LOB_HEIGHT * Math.sin(Math.PI * f);
  return b.t === BOTTLE_FRAMES;
}

export function splashBox(tx) {
  return { x: tx - SPLASH_R, y: GROUND_Y - SPLASH_R, w: 2 * SPLASH_R, h: SPLASH_R };
}

export const POWER_FRAMES = 360;
export const BOOST_EVERY = [420, 540];

// A power capsule floating in from the right at jump height.
export function createCapsule() {
  return { x: W + 10, y: GROUND_Y - 120, w: 26, h: 26 };
}
