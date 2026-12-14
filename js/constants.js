// Pip Runner tuning. Units: px and frames (1 frame = 1/60 s) unless named _MS.
export const W = 960;
export const H = 540;
export const GROUND_Y = 460;
export const PX_PER_M = 50;
export const FRAME_MS = 1000 / 60;

export const GRAVITY = 0.6;
export const JUMP_V = -10.5;
export const JUMP_HOLD_GRAVITY = 0.3;
export const MAX_JUMP_HOLD_FRAMES = 12;
export const MAX_FALL = 14;

export const SPEED_START = 4;
export const SPEED_MAX = 10;
export const SPEED_STEP = 0.1;
export const SPEED_STEP_M = 50;

export const PIP_X = 180;
export const PIP_W = 36;
export const PIP_H = 56;
export const PIP_MIN_X = 40; // how far back Pip can drop (left edge of his box)
// How far back wind drift alone takes Pip (levels-and-weather final review I2). A headwind stops here,
// clear of the phone Jump button and with room before a step face shoves him off the left edge.
// Walking back still reaches PIP_MIN_X; a tailwind stops at the right walk limit.
export const WIND_MIN_X = PIP_X - 40;
export const PIP_MAX_X = W / 2 - PIP_W; // how far forward: up to the middle of the screen
export const PIP_WALK = 3.5; // px per frame on top of the scrolling world
export const BIG_W = 49; // Big Pip (spec §6.2): about 1.35 x
export const BIG_H = 76;
export const BIG_CROUCH_H = 40; // crouched big Pip: top at y 420, under the head band
export const BIG_JUMP_V = -13.25; // a held jump peaks about 205 px up: clears walls and Grumbles
export const CROUCH_H = 34; // Pip's height crouched (spec §3): top at y 426 on the ground

export const PUNCH_ACTIVE_MS = 250;
export const PUNCH_COOLDOWN_MS = 400;
export const PUNCH_REACH = 34;

export const LIVES = 3;
export const INVULN_MS = 1500;

export const SHOT_COOLDOWN_MS = 180;
export const BULLET_SPEED = 14;
export const GUN_Y_OFFSET = 26; // bullet height below the top of Pip's box
export const SHIELD_MAX = 180; // shield energy (spec §4.2): 3 s of shield from full
export const SHIELD_DRAIN = 1; // per frame while it is up
export const SHIELD_RECHARGE = 0.67; // per frame while it is down: about 4.5 s from empty
export const SHIELD_RELOCK = 45; // once empty it can't go up again until energy is back to this (25%)
export const ROCKET_SHIELD_COST = 63; // a rocket blocked by the shield takes 35% of it

export const APPLE_W = 44;
export const APPLE_H = 80;
export const APPLE_START_GAP = 600;
export const APPLE_PUSHBACK = 18; // small, so Apple keeps coming even under steady fire
export const APPLE_CARPET_LIFT = 16; // Apple hovers this high on his magic carpet
export const APPLE_CREEP_BASE = 2.4;  // px/frame at fight start
export const APPLE_CREEP_RAMP = 0.01; // px/frame added per second of fight
export const APPLE_LIFE_MIN = 25; // hits needed in the first fight: random between MIN and MAX
export const APPLE_LIFE_MAX = 35;
export const APPLE_LIFE_CAP = 50;

export const WALL_W = 64;
export const WALL_H = 170;
export const GRUMBLE_W = 56;
export const GRUMBLE_H = 160;
export const STOMP_BOUNCE = -7; // vy after squashing a Grumble: about half a jump
export const SPIKE_W = 60;
export const SPIKE_H = 30;
export const BARREL_R = 22;
export const BARREL_ROLL = 1.5;
export const PLATFORM_Y = GROUND_Y - 110;
export const PLATFORM_H = 16;
export const COIN_R = 10;
export const REACT_FRAMES = 40;

// Heights things fly at (spec §4.3, §5.2), as screen y. A crouch passes under the head band;
// a jump clears the low band.
export const HEAD_TOP = 380;
export const HEAD_BOTTOM = 420;
export const LOW_TOP = 432;
export const LOW_BOTTOM = 450;

export const POINTS = { coin: 10, punch: 25, banknote: 5, fight: 100, armour: 50, boss: 5000, seed: 1000 };
