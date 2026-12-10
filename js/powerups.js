// Run power-ups and the combo meter. Pure state helpers; game.js applies the effects.
import { randInt } from './rng.js';

export const POWERUP_FRAMES = { magnet: 600, double: 600, star: 300 };
export const MAX_LIVES = 5;
export const MAGNET_R = 200;
export const COMBO_IDLE = 300;
const COMBO_STEPS = [[70, 5], [45, 4], [25, 3], [10, 2]];

// heartShare: the level's share of hearts (spec §3.1). Magnet and double keep 30 % each; the star
// gets whatever hearts give up, since it is the other power-up that helps Pip survive.
export function rollPowerup(rng, heartShare = 0.2) {
  const r = rng();
  if (r < 0.3) return 'magnet';
  if (r < 0.6) return 'double';
  if (r < 1 - heartShare) return 'star';
  return 'heart';
}

export const nextItemM = (rng) => randInt(rng, 250, 350);

export function createPowers() {
  return { magnet: 0, double: 0, star: 0 };
}

export function grantPowerup(powers, kind, lives) {
  if (kind === 'heart') return lives < MAX_LIVES ? { lives: lives + 1, coins: 0 } : { lives, coins: 10 };
  powers[kind] = POWERUP_FRAMES[kind];
  return { lives, coins: 0 };
}

export function tickPowers(powers) {
  for (const k of Object.keys(powers)) if (powers[k] > 0) powers[k]--;
}

export function comboMult(chain) {
  for (const [n, m] of COMBO_STEPS) if (chain >= n) return m;
  return 1;
}

export function createCombo() {
  return { chain: 0, idle: 0 };
}

export function comboAdd(c) {
  const before = comboMult(c.chain);
  c.chain++;
  c.idle = 0;
  return comboMult(c.chain) > before;
}

export function comboTick(c) {
  if (c.chain && ++c.idle >= COMBO_IDLE) comboReset(c);
}

export function comboReset(c) {
  c.chain = 0;
  c.idle = 0;
}
