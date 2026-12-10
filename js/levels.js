// The 20 levels of Pip's chase, one row per level, looked up by distance. Pure data.
import { PX_PER_M } from './constants.js';
import { randInt } from './rng.js';

export const LEVEL_M = 500; // each level is 500 m, so 20 levels take 10 km
export const FIGHT_AT_M = [225, 300]; // each level's one Apple fight starts this far into it
export const DOOR_AT_M = [75, 150]; // each level's sky door (from level 2), before its fight
export const LEVEL_COUNT = 20;
export const GATE_PX = 400; // flat, safe stretch centred on every level mark

export const WORLDS = [
  { id: 'meadow', name: 'Sunny Meadow' },
  { id: 'sunset', name: 'Sunset Hills' },
  { id: 'night', name: 'Night Town' },
  { id: 'forest', name: 'Misty Forest' },
  { id: 'desert', name: 'Desert Canyon' },
  { id: 'snow', name: 'Snow Peaks' },
  { id: 'river', name: 'River Delta' },
  { id: 'docks', name: 'Seaside Docks' },
  { id: 'volcano', name: 'Volcano Foothills' },
  { id: 'fortress', name: "Apple's Fortress" },
];

const FLOATS = { river: ['log', 'pad'], docks: ['pier', 'crate'], volcano: ['stone'], fortress: ['stone'] };
const SKINS = { snow: 'snowball', docks: 'crate' };

export function levelAt(distanceM) {
  return Math.min(LEVEL_COUNT, Math.max(1, Math.floor(distanceM / LEVEL_M) + 1));
}
export const levelAtX = (x) => levelAt(x / PX_PER_M);
export const levelStartX = (n) => (n - 1) * LEVEL_M * PX_PER_M;

// Apple's fight tuning, one row per level (index 0 = level 1). Tuned with the robot players in
// tests/robots.test.js: a good player must win every fight with ≥ 80 px to spare; a player who
// fires half the time must lose most fights from level 5. Armour only where spec §5.2 puts it.
export const APPLE_TUNE = [
  { creep: 2.39, lifeBonus: 0, armour: 0 }, { creep: 2.39, lifeBonus: 0, armour: 0 },
  { creep: 2.39, lifeBonus: 1, armour: 0 }, { creep: 2.39, lifeBonus: 1, armour: 0 },
  { creep: 2.39, lifeBonus: 2, armour: 0 }, { creep: 2.39, lifeBonus: 2, armour: 0 },
  { creep: 2.39, lifeBonus: 3, armour: 0 }, { creep: 2.39, lifeBonus: 3, armour: 0 },
  { creep: 2.39, lifeBonus: 2, armour: 6 }, { creep: 2.39, lifeBonus: 2, armour: 0 },
  { creep: 2.39, lifeBonus: 2, armour: 6 }, { creep: 2.39, lifeBonus: 2, armour: 0 },
  { creep: 2.39, lifeBonus: 1, armour: 6 }, { creep: 2.39, lifeBonus: 1, armour: 0 },
  { creep: 2.39, lifeBonus: 1, armour: 6 }, { creep: 2.39, lifeBonus: 1, armour: 0 },
  { creep: 2.39, lifeBonus: 0, armour: 4 }, { creep: 2.39, lifeBonus: 0, armour: 4 },
  { creep: 2.39, lifeBonus: 0, armour: 3 }, { creep: 2.42, lifeBonus: 0, armour: 3 },
];

export function levelSpec(n) {
  const world = Math.floor((n - 1) / 2);
  const id = WORLDS[world].id;
  let stepCap = 0;
  if (n === 2) stepCap = 40;
  else if (n >= 3 && n <= 8) stepCap = 70;
  else if (n >= 9) stepCap = 90;
  return {
    n,
    world,
    worldName: WORLDS[world].name,
    speed: +(4 + 0.3 * (n - 1)).toFixed(2),
    spacing: +Math.max(1, 1.6 - 0.04 * (n - 1)).toFixed(2),
    stepCap,
    pool: n >= 17 ? 'lava' : n >= 13 ? 'water' : null,
    floatKinds: FLOATS[id] ?? [],
    platformBoost: id === 'forest',
    barrelSkin: SKINS[id] ?? 'barrel',
    apple: {
      lifeBonus: APPLE_TUNE[n - 1].lifeBonus,
      lifeCap: 50,
      creep: APPLE_TUNE[n - 1].creep,
      shoots: n >= 5,
      armour: APPLE_TUNE[n - 1].armour,
      mixed: n >= 13,
      warn: n >= 17 ? 22 : 30,
      boosters: n >= 3,
      atk: [150, 210],
    },
  };
}

// Where the fight of level n starts, in metres from the start of the run.
export function fightAtM(rng, n) {
  return (n - 1) * LEVEL_M + randInt(rng, FIGHT_AT_M[0], FIGHT_AT_M[1]);
}

// The boss at the end of level 20: one big fight in three phases (spec §5.7).
export const BOSS_PHASES = [
  { life: 30, armour: 0, mixed: false, warn: 22, atk: [90, 130] }, // rapid single blobs
  { life: 30, armour: 4, mixed: 'burst', warn: 22, atk: [150, 210] }, // armour back on, plus bursts
  { life: 40, armour: 0, mixed: true, warn: 22, atk: [120, 170] }, // everything
];

export function bossCfg(phase) {
  return { ...levelSpec(LEVEL_COUNT).apple, ...BOSS_PHASES[phase - 1], shoots: true, boosters: true, boss: true };
}
