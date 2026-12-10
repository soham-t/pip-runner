// Apple's attacks and Pip's shield. Pure state helpers on plain objects; game.js wires them up.
import { W, GROUND_Y, GUN_Y_OFFSET, PIP_H, SHOT_COOLDOWN_MS, FRAME_MS, SHIELD_MAX, SHIELD_DRAIN, SHIELD_RECHARGE, SHIELD_RELOCK, LOW_TOP } from './constants.js';
import { randInt } from './rng.js';

export const BLOB_SPEED = 7;
export const BLOB_W = 18;
export const BLOB_H = 14;

export function createAttacks(rng, cfg) {
  return { cd: randInt(rng, cfg.atk[0], cfg.atk[1]), queue: [], aiming: false };
}

// What Apple throws next. Each entry waits `wait` frames after the one before it.
export const BURST_GAP = 12;
export const BOTTLE2_AHEAD = 60; // a double bottle attack also lands this far ahead of Pip

// Rockets (spec §4.3): a 40-frame warning at the rocket's height, then it flies left at 11 px a
// frame. High ones fly at head height (crouch), low ones at shin height (jump).
export const ROCKET_W = 44;
export const ROCKET_H = 18;
export const ROCKET_SPEED = 11;
export const ROCKET_WARN = 40;
export const ROCKET_PAIR_GAP = 45; // a high + low pair (level 15+) comes at least this far apart
export const ROCKET_Y = { high: 396, low: LOW_TOP };

export function createRocket(appleBox, band) {
  return { kind: 'rocket', band, x: appleBox.x - ROCKET_W, y: ROCKET_Y[band], w: ROCKET_W, h: ROCKET_H, vx: ROCKET_SPEED };
}

// cfg.burst: blobs in a burst (default 2). cfg.bottles2: chance a bottle attack throws two (default 0).
// cfg.rocket: chance an attack is a rocket (default 0); cfg.rocketPairs: rockets may come as a high + low pair.
export function planAttack(cfg, rng) {
  if (cfg.rocket && rng() < cfg.rocket) { // only levels with rockets spend this roll
    const first = rng() < 0.5 ? 'rocketHigh' : 'rocketLow';
    if (cfg.rocketPairs && rng() < 0.5) {
      return [{ kind: first, wait: ROCKET_WARN }, { kind: first === 'rocketHigh' ? 'rocketLow' : 'rocketHigh', wait: ROCKET_PAIR_GAP }];
    }
    return [{ kind: first, wait: ROCKET_WARN }];
  }
  const kinds = cfg.mixed === 'burst' ? ['blob', 'burst'] : cfg.mixed ? ['blob', 'burst', 'bottle'] : ['blob'];
  const kind = kinds[randInt(rng, 0, kinds.length - 1)];
  if (kind === 'burst') {
    const plan = [{ kind: 'blob', wait: cfg.warn }];
    for (let i = 1; i < (cfg.burst ?? 2); i++) plan.push({ kind: 'blob', wait: BURST_GAP });
    return plan;
  }
  if (kind === 'bottle' && cfg.bottles2 && rng() < cfg.bottles2) return [{ kind: 'bottle2', wait: cfg.warn }];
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

// A poison blob leaves Apple's carpet and rolls left along the ground at `speed`, low enough to jump.
export function createBlob(appleBox, speed = BLOB_SPEED) {
  return { kind: 'blob', x: appleBox.x - BLOB_W, y: GROUND_Y - BLOB_H - 10, w: BLOB_W, h: BLOB_H, vx: speed };
}

// The bubble in front of and above Pip while he holds the shield.
export function shieldBox(pip) {
  return { x: pip.x - 6, y: pip.y - 14, w: pip.w + 30, h: pip.h + 20 };
}

// Pip's shield energy (spec §4.2).
export function createEnergy() {
  return { e: SHIELD_MAX, locked: false };
}

// One frame of shield energy. wantUp: C held where the shield works. Returns whether the shield is
// up this frame. Emptying it keeps it up for that last frame, then locks it out until SHIELD_RELOCK.
export function tickEnergy(en, wantUp) {
  if (en.locked && en.e >= SHIELD_RELOCK) en.locked = false;
  if (wantUp && !en.locked && en.e > 0) {
    en.e = Math.max(0, en.e - SHIELD_DRAIN);
    if (en.e === 0) en.locked = true;
    return true;
  }
  en.e = Math.min(SHIELD_MAX, en.e + SHIELD_RECHARGE);
  return false;
}

// Takes `cost` energy (a blocked rocket); an empty shield locks out.
export function spendEnergy(en, cost) {
  en.e = Math.max(0, en.e - cost);
  if (en.e === 0) en.locked = true;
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

// Pip's gun (spec §4.1). cd: frames between trigger pulls; dmg and push (pushback multiplier) per bullet.
export const GUN_TIERS = [
  { name: 'Blaster', cd: Math.round(SHOT_COOLDOWN_MS / FRAME_MS), dmg: 1, push: 1 },
  { name: 'Rapid', cd: 7, dmg: 1, push: 1 },
  { name: 'Double', cd: 7, dmg: 1, push: 1 },
  { name: 'Spread', cd: 7, dmg: 1, push: 1 },
  { name: 'Power', cd: 7, dmg: 2, push: 1.5 },
];
export const MAX_TIER = GUN_TIERS.length - 1;
const RISE = -1; // px a frame the high Spread bullet climbs: enough to meet a falling bottle

// The bullets one trigger pull fires at `tier`, from Pip's gun. Tiers 0-1: one bullet; 2: two,
// 12 px apart; 3-4: high (rising, can pop bottles), mid and low. Tier 4's bullets are flaming.
export function fireVolley(tier, pip) {
  const { dmg, push } = GUN_TIERS[tier];
  const power = tier === MAX_TIER;
  const x = pip.x + pip.w + (power ? 14 : 18);
  // The gun stays at a standing small Pip's height when the box is shorter (crouched), so a crouched
  // shot still reaches Apple. Big Pip standing is taller and fires from his own top, as before.
  const top = pip.y + pip.h - Math.max(pip.h, PIP_H);
  const y = top + GUN_Y_OFFSET - (power ? 2 : 0);
  const bullet = (dy, vy = 0) => ({ x, y: y + dy, w: power ? 18 : 12, h: power ? 9 : 5, vy, dmg, push, power, high: vy < 0 });
  if (tier <= 1) return [bullet(0)];
  if (tier === 2) return [bullet(-6), bullet(6)];
  return [bullet(-8, RISE), bullet(0), bullet(8)];
}

// Gun capsules (spec §4.1): the first floats in this many fight frames after Apple lands, then one
// every CAPSULE_EVERY frames while the gun is below the level's cap.
export const CAPSULE_FIRST = 120;
export const CAPSULE_EVERY = [240, 330];

// A gun capsule floating in from the right at jump height.
export function createCapsule() {
  return { x: W + 10, y: GROUND_Y - 120, w: 26, h: 26 };
}
