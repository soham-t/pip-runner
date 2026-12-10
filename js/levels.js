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
  { creep: 2.31, lifeBonus: 0, armour: 0 }, { creep: 2.31, lifeBonus: 0, armour: 0 },
  { creep: 2.31, lifeBonus: 1, armour: 0 }, { creep: 2.31, lifeBonus: 1, armour: 0 },
  { creep: 2.31, lifeBonus: 2, armour: 0 }, { creep: 2.31, lifeBonus: 2, armour: 0 },
  { creep: 2.31, lifeBonus: 3, armour: 0 }, { creep: 2.31, lifeBonus: 3, armour: 0 },
  { creep: 2.31, lifeBonus: 2, armour: 6 }, { creep: 2.31, lifeBonus: 2, armour: 0 },
  { creep: 2.31, lifeBonus: 2, armour: 6 }, { creep: 2.31, lifeBonus: 2, armour: 0 },
  { creep: 2.31, lifeBonus: 1, armour: 6 }, { creep: 2.31, lifeBonus: 1, armour: 0 },
  { creep: 2.31, lifeBonus: 1, armour: 6 }, { creep: 2.31, lifeBonus: 1, armour: 0 },
  { creep: 2.31, lifeBonus: 0, armour: 4 }, { creep: 2.31, lifeBonus: 0, armour: 4 },
  { creep: 2.31, lifeBonus: 0, armour: 3 }, { creep: 2.36, lifeBonus: 0, armour: 3 },
];

// The course's difficulty, one row per level (index 0 = level 1), spec §3.1. The columns sit on
// their own lines so tuning edits one line. Tuned with the course robots in tests/course-robots.test.js:
// a skilled player (8-frame reactions) clears all 20 levels; a relaxed one (20 frames) runs out of
// lives in levels 6-10. Its losses only start once chainReact (react - 10) is near its 20 frames
// and chains run to 4 pieces, hence the step from level 5 to 6.
const REACT = [40, 40, 40, 30, 24, 18, 17, 16, 15, 14, 14, 14, 13, 13, 13, 13, 12, 12, 12, 12];
const HAZARD_SHARE = [0.73, 0.73, 0.73, 0.8, 0.83, 0.86, 0.87, 0.88, 0.89, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.91, 0.91, 0.92, 0.92];
const CHAIN = [0, 0, 0, 0.2, 0.3, 0.8, 0.85, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9];
const CHAIN_MAX = [0, 0, 0, 2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const PUNCH_SHARE = [0.5, 0.5, 0.5, 0.5, 0.5, 0.51, 0.52, 0.53, 0.54, 0.55, 0.56, 0.57, 0.58, 0.59, 0.6, 0.61, 0.62, 0.63, 0.64, 0.65];
const HEART_SHARE = [0.2, 0.2, 0.2, 0.18, 0.17, 0.16, 0.14, 0.13, 0.12, 0.1, 0.09, 0.08, 0.07, 0.06, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05];
export const COURSE_TUNE = REACT.map((react, i) => ({
  react, hazardShare: HAZARD_SHARE[i], chain: CHAIN[i], chainMax: CHAIN_MAX[i], punchShare: PUNCH_SHARE[i], heartShare: HEART_SHARE[i],
}));

// Sky-stage cloud courses (spec §5.3): set at levels 2, 10 and 20, straight lines in between.
// hop: share of a max jump; gapMin: share of the hop cap; widths in px; climb: largest rise in px.
const BONUS_AT = [
  { n: 2, hop: 0.75, gapMin: 0.4, wMin: 180, wMax: 300, climb: 60 },
  { n: 10, hop: 0.85, gapMin: 0.6, wMin: 130, wMax: 220, climb: 75 },
  { n: 20, hop: 0.95, gapMin: 0.85, wMin: 90, wMax: 150, climb: 90 },
];
export const DRIFT_FROM = 12; // from this level every other cloud drifts up and down

export function bonusTune(n) {
  const k = Math.max(2, Math.min(LEVEL_COUNT, n));
  const [a, b] = k <= 10 ? [BONUS_AT[0], BONUS_AT[1]] : [BONUS_AT[1], BONUS_AT[2]];
  const f = (k - a.n) / (b.n - a.n);
  const mix = (key) => a[key] + (b[key] - a[key]) * f;
  return {
    hop: +mix('hop').toFixed(3),
    gapMin: +mix('gapMin').toFixed(3),
    wMin: Math.round(mix('wMin')),
    wMax: Math.round(mix('wMax')),
    climb: Math.round(mix('climb')),
    drift: k >= DRIFT_FROM,
  };
}

// The best gun tier capsules can reach in each level's fight (spec §4.1).
export function gunCap(n) {
  if (n <= 2) return 0;
  if (n <= 6) return 2;
  if (n <= 12) return 3;
  return 4;
}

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
    course: COURSE_TUNE[n - 1],
    bonus: bonusTune(n),
    gunCap: gunCap(n),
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
      gunCap: gunCap(n),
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
  return { ...levelSpec(LEVEL_COUNT).apple, ...BOSS_PHASES[phase - 1], shoots: true, gunCap: 4, boss: true };
}
