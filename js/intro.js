// Opening scene, frame by frame (60 fps, 4 s): Apple is already beside Pip's briefcase, slaps Pip,
// grabs the cash while Pip sees stars, and runs off to the right. Pure data: game.js draws it.
import { W, PIP_X, PIP_W } from './constants.js';

export const INTRO_FRAMES = 240;
export const CASE_X = PIP_X + 70; // briefcase on the ground beside Pip
const STAND_X = CASE_X + 50; // Apple lurking just past the briefcase
const SLAP_X = PIP_X + PIP_W + 6; // close enough to reach Pip
const STEP_START = 40;
const WINDUP = 48;
export const SLAP_FRAME = 55;
export const GRAB_FRAME = 85;
const RUN_START = 110;
const RUN_SPEED = 9;
const KNOCKBACK = 28;
const DAZED_END = 130;
const RECOVERED = 140;

const lerp = (a, b, f) => a + (b - a) * Math.min(1, Math.max(0, f));
const easeOut = (f) => 1 - (1 - Math.min(1, Math.max(0, f))) ** 2;

function appleX(t) {
  if (t < STEP_START) return STAND_X;
  if (t < WINDUP) return lerp(STAND_X, SLAP_X, (t - STEP_START) / (WINDUP - STEP_START));
  if (t < RUN_START) return SLAP_X;
  return SLAP_X + (t - RUN_START) * RUN_SPEED;
}

function pipDx(t) {
  if (t < SLAP_FRAME) return 0;
  if (t < SLAP_FRAME + 15) return -KNOCKBACK * easeOut((t - SLAP_FRAME) / 15);
  if (t < DAZED_END) return -KNOCKBACK;
  if (t < RECOVERED) return Math.round(-KNOCKBACK * (1 - (t - DAZED_END) / (RECOVERED - DAZED_END)));
  return 0;
}

function speech(t) {
  if (t < STEP_START) return { who: 'apple', text: 'Nice briefcase…' };
  if (t >= GRAB_FRAME && t < GRAB_FRAME + 30) return { who: 'apple', text: 'Ha ha!' };
  if (t >= RECOVERED + 10) return { who: 'pip', text: 'Stop, thief!' };
  return null;
}

function slapPose(t) {
  if (t >= WINDUP && t < SLAP_FRAME) return 'windup';
  if (t >= SLAP_FRAME && t < SLAP_FRAME + 6) return 'hit';
  return null;
}

export function introBeat(t) {
  const x = appleX(t);
  const carrying = t >= GRAB_FRAME;
  return {
    apple: {
      x,
      facing: carrying ? 'right' : 'left',
      carrying,
      slap: slapPose(t),
      visible: x < W + 60,
    },
    pip: { dx: pipDx(t), dazed: t >= SLAP_FRAME && t < DAZED_END },
    briefcaseOnGround: !carrying,
    burst: t >= SLAP_FRAME && t < SLAP_FRAME + 20 ? 'SLAP!' : null,
    speech: speech(t),
  };
}

export function introEvents(t) {
  if (t === SLAP_FRAME) return ['slap'];
  if (t === GRAB_FRAME) return ['laugh'];
  return [];
}
