// The 20 levels of Pip's chase, one row per level, looked up by distance. Pure data.
import { PX_PER_M } from './constants.js';
import { randInt } from './rng.js';

export const LEVEL_M = 500; // each level is 500 m, so 20 levels take 10 km
export const FIGHT_AT_M = [225, 300]; // each level's one Apple fight starts this far into it
export const DOOR_AT_M = [75, 150]; // each level's sky door (from level 2), before its fight
export const BRICK_AT_M = [100, 200]; // each level's power brick (spec §6.1), before its fight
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

// Scroll speed per level (px/frame). Levels 1-5 start faster and climb every level (2026-12-14
// levels-and-weather spec §2.2); from level 6 the old 4 + 0.3 (n - 1) holds.
export const SPEED = [4.6, 4.8, 5.0, 5.2, 5.4, ...Array.from({ length: 15 }, (_, i) => +(4 + 0.3 * (i + 5)).toFixed(2))];

// Apple's fight tuning, one row per level (index 0 = level 1). Tuned with the robot players in
// tests/robots.test.js (spec §7.2): a good player who takes capsules wins every fight with ≥ 80 px to
// spare; one who never takes capsules loses most fights from level 8; one who fires half the time
// loses most from level 2 (levels 1-2 have no gun capsules, so there only creep, life and attack
// timing beat that player). The bar is robustness, not the test seeds alone: each weaker robot loses
// ≥ 3 of seeds 1-5 and ≥ 7 of seeds 6-15 (the half-firer from level 2, the no-upgrade robot from
// level 8), and the good robot wins seeds 1-15 with ≥ 80 px, because every new world rng roll
// reshuffles the fight arenas.
// Levels 1-5 step up every level (levels-and-weather spec §2.2): creep 2.40/2.40/2.45/2.45/2.50,
//   lifeBonus 4/5/10/13/16 and attack [140,196] down to [122,171]. The spec's lifeBonus for level 2
//   was 7; it is 5 because at 7 the good robot came within 70 px of Apple on seed 2.
// creep: Apple's speed towards Pip in px/frame at the start of a fight (it ramps up as the fight goes
//   on). It sits between the Blaster's pushback (18 px / 11 frames ≈ 1.64 px/frame) and the Double's
//   (≈ 5.1), so the starting gun loses ground and upgrades win it back. It never drops from one level
//   to the next, which is why levels 6-8 sit at level 5's 2.5. The boss inherits level 20's creep
//   through bossCfg. Earlier retunes: level 14 rises to 2.55 and 16-19 to 2.65 for the no-upgrade
//   robot, which caught Apple less often there because faster attacks mean more time standing still
//   to aim; level 20 is 2.8 for both weaker robots.
// lifeBonus: life added to Apple's random 25-35, up to lifeCap. Up to level 7 it stays small: fights
//   are short and the Blaster alone can win them (it climbs through levels 1-5, then restarts small
//   at 4 and 5 for levels 6-7, which keeps the capsule levels' fights short). From level 8,
//   lifeBonus and lifeCap are where upgrades start to matter. A 50-life fight ends before the second
//   capsule (tier 2) reaches Pip, so a player who never upgrades could still win. The cap therefore
//   rises to 100 at level 8, and lifeBonus 50-75 makes fights long enough that skipping capsules
//   loses (75 always gives the full 100). It is the cleanest lever against the no-upgrade robot: it
//   barely moves the good robot, whose closest call comes before the extra life matters. Levels 8,
//   10, 12, 14-16 and 18-20 sit at 70-75 for the no-upgrade robot.
// armour: plates that soak hits at half pushback before life, only at the levels spec §5.2 names.
// atk: frames between attacks. It is never slower than the level before, so levels 6-10 hold level
//   5's [122, 171] (their old, slower rows would have broken that), and level 11 on keeps its own,
//   faster rows. Level 18 was sped from [81, 115] to [77, 110]: both weaker robots lost only 5 of 10
//   there on spare seeds 6-15. Levels 12, 14, 15 and 17 attack sooner (more time aiming means less
//   creep, which spares a good robot that missed a capsule).
// blob: blob speed; burst: blobs per burst; bottles2: chance a bottle attack throws two (spec §4.2);
// rocket: chance an attack is a rocket (spec §4.3), from level 6; level 19 sits at 0.35 for the
// half-firer (it lost 6 of seeds 6-15).
export const APPLE_TUNE = [
  { creep: 2.4, lifeBonus: 4, lifeCap: 50, armour: 0, atk: [140, 196], blob: 7, burst: 2, bottles2: 0, rocket: 0 },
  { creep: 2.4, lifeBonus: 5, lifeCap: 50, armour: 0, atk: [135, 189], blob: 7, burst: 2, bottles2: 0, rocket: 0 },
  { creep: 2.45, lifeBonus: 10, lifeCap: 50, armour: 0, atk: [130, 182], blob: 7, burst: 2, bottles2: 0, rocket: 0 },
  { creep: 2.45, lifeBonus: 13, lifeCap: 50, armour: 0, atk: [126, 176], blob: 7, burst: 2, bottles2: 0, rocket: 0 },
  { creep: 2.5, lifeBonus: 16, lifeCap: 50, armour: 0, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0 },
  { creep: 2.5, lifeBonus: 4, lifeCap: 50, armour: 0, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0.15 },
  { creep: 2.5, lifeBonus: 5, lifeCap: 50, armour: 0, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0.16 },
  { creep: 2.5, lifeBonus: 70, lifeCap: 100, armour: 0, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0.18 },
  { creep: 2.5, lifeBonus: 50, lifeCap: 100, armour: 6, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0.19 },
  { creep: 2.5, lifeBonus: 70, lifeCap: 100, armour: 0, atk: [122, 171], blob: 7, burst: 2, bottles2: 0, rocket: 0.21 },
  { creep: 2.5, lifeBonus: 60, lifeCap: 100, armour: 3, atk: [118, 166], blob: 7.2, burst: 2, bottles2: 0, rocket: 0.22 },
  { creep: 2.5, lifeBonus: 70, lifeCap: 100, armour: 0, atk: [108, 152], blob: 7.4, burst: 2, bottles2: 0, rocket: 0.24 },
  { creep: 2.5, lifeBonus: 50, lifeCap: 100, armour: 6, atk: [107, 151], blob: 7.6, burst: 2, bottles2: 0, rocket: 0.25 },
  { creep: 2.55, lifeBonus: 75, lifeCap: 100, armour: 0, atk: [98, 139], blob: 7.8, burst: 2, bottles2: 0, rocket: 0.26 },
  { creep: 2.55, lifeBonus: 75, lifeCap: 100, armour: 6, atk: [95, 135], blob: 8, burst: 2, bottles2: 0, rocket: 0.28 },
  { creep: 2.65, lifeBonus: 75, lifeCap: 100, armour: 0, atk: [91, 129], blob: 8.2, burst: 2, bottles2: 0, rocket: 0.29 },
  { creep: 2.65, lifeBonus: 65, lifeCap: 100, armour: 4, atk: [82, 116], blob: 8.4, burst: 3, bottles2: 0, rocket: 0.31 },
  { creep: 2.65, lifeBonus: 75, lifeCap: 100, armour: 4, atk: [77, 110], blob: 8.6, burst: 3, bottles2: 0.3, rocket: 0.32 },
  { creep: 2.65, lifeBonus: 75, lifeCap: 100, armour: 3, atk: [75, 107], blob: 8.8, burst: 3, bottles2: 0.3, rocket: 0.35 },
  { creep: 2.8, lifeBonus: 75, lifeCap: 100, armour: 3, atk: [70, 100], blob: 9, burst: 3, bottles2: 0.3, rocket: 0.35 },
];

// The course's difficulty, one row per level (index 0 = level 1), spec §3.1. The columns sit on
// their own lines so tuning edits one line. Tuned with the course robots in tests/course-robots.test.js,
// which play under each level's weather and see only what a player sees (levels-and-weather spec
// §2.4, §4.5): a skilled player (8-frame reactions) clears all 20 levels without losing a life on
// seeds 1-5; a relaxed one (20 frames) runs out of lives in levels 3-7 on at least 7 of seeds 1-10,
// never in 1-2. Spare seeds 11-20 are checked the same way when retuning.
// Levels 1-5 step up every level (levels-and-weather spec §2.2). The spec's starting rows were
//   REACT 30/26/22/20/19, CHAIN 0/0.3/0.5/0.7/0.85 and CHAIN_MAX 0/2/3/3/4 (HAZARD_SHARE and
//   FLYER_SHARE are the spec's). At those the relaxed robot lasted into levels 8-11 on 6 of seeds 1-10,
//   so levels 3-5 are a step harder: REACT 20/19/18, CHAIN 0.5/0.8/0.9, CHAIN_MAX 3/4/4. The relaxed
//   robot's losses climb from level 4, where chains first run to 4 pieces with chainReact (react - 10)
//   at 9 frames, under half its 20 (level 6 before). Every column holds or gets harder from one level
//   to the next: level 5 meets level 6's row, which is unchanged.
// Flyers retune (moves-and-flyers): the robots crouch under birds and swoopers, hop bats, step aside
// from rocks, respect solid ledges and land with time to punch what follows. flyerShare rises to 0.3
// by level 8 (levels 11-12 come up to 0.3 so it never drops); hazardShare is 0.9 and chain 0.9 from
// level 6.
const REACT = [30, 26, 20, 19, 18, 18, 17, 16, 15, 14, 14, 14, 13, 13, 13, 13, 12, 12, 12, 12];
const HAZARD_SHARE = [0.8, 0.83, 0.86, 0.88, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.91, 0.91, 0.92, 0.92];
const CHAIN = [0, 0.3, 0.5, 0.8, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9];
const CHAIN_MAX = [0, 2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const PUNCH_SHARE = [0.5, 0.5, 0.5, 0.5, 0.5, 0.51, 0.52, 0.53, 0.54, 0.55, 0.56, 0.57, 0.58, 0.59, 0.6, 0.61, 0.62, 0.63, 0.64, 0.65];
const HEART_SHARE = [0.2, 0.2, 0.2, 0.18, 0.17, 0.16, 0.14, 0.13, 0.12, 0.1, 0.09, 0.08, 0.07, 0.06, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05];
// flyerShare: the chance a hazard is a flyer (spec §5.2): none in level 1, birds from level 2.
const FLYER_SHARE = [0, 0.12, 0.15, 0.18, 0.2, 0.22, 0.26, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.31, 0.33, 0.33, 0.34, 0.34, 0.35, 0.35];
export const COURSE_TUNE = REACT.map((react, i) => ({
  react, hazardShare: HAZARD_SHARE[i], chain: CHAIN[i], chainMax: CHAIN_MAX[i], punchShare: PUNCH_SHARE[i], heartShare: HEART_SHARE[i], flyerShare: FLYER_SHARE[i],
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
    speed: SPEED[n - 1],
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
      lifeCap: APPLE_TUNE[n - 1].lifeCap,
      creep: APPLE_TUNE[n - 1].creep,
      shoots: n >= 3,
      armour: APPLE_TUNE[n - 1].armour,
      mixed: n >= 13,
      warn: n >= 17 ? 22 : 30,
      gunCap: gunCap(n),
      atk: APPLE_TUNE[n - 1].atk,
      blobSpeed: APPLE_TUNE[n - 1].blob,
      burst: APPLE_TUNE[n - 1].burst,
      bottles2: APPLE_TUNE[n - 1].bottles2,
      rocket: APPLE_TUNE[n - 1].rocket,
      rocketPairs: n >= 15,
    },
  };
}

// Where the fight of level n starts, in metres from the start of the run.
export function fightAtM(rng, n) {
  return (n - 1) * LEVEL_M + randInt(rng, FIGHT_AT_M[0], FIGHT_AT_M[1]);
}

// The boss at the end of level 20: one big fight in three phases (spec §5.7).
export const BOSS_PHASES = [
  { life: 30, armour: 0, mixed: false, warn: 22, atk: [90, 130], rocket: 0.25 }, // rapid single blobs, some rockets
  { life: 30, armour: 4, mixed: 'burst', warn: 22, atk: [150, 210], rocket: 0.35 }, // armour back on, plus bursts
  { life: 40, armour: 0, mixed: true, warn: 22, atk: [120, 170], rocket: 0.35 }, // everything
];

export function bossCfg(phase) {
  return { ...levelSpec(LEVEL_COUNT).apple, ...BOSS_PHASES[phase - 1], shoots: true, gunCap: 4, boss: true };
}
