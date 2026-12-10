// Apple's attacks and Pip's shield. Pure state helpers on plain objects; game.js wires them up.
import { GROUND_Y } from './constants.js';
import { randInt } from './rng.js';

export const BLOB_SPEED = 7;
export const BLOB_W = 18;
export const BLOB_H = 14;

export function createAttacks(rng, cfg) {
  return { cd: randInt(rng, cfg.atk[0], cfg.atk[1]), queue: [], aiming: false };
}

// What Apple throws next. Each entry waits `wait` frames after the one before it.
export function planAttack(cfg, rng) {
  return [{ kind: 'blob', wait: cfg.warn }];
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
