import {
  APPLE_START_GAP, APPLE_PUSHBACK, APPLE_W, APPLE_H, APPLE_CREEP_BASE, APPLE_CREEP_RAMP,
  PIP_X, PIP_W, GROUND_Y, W,
} from './constants.js';
import { randRange, randInt } from './rng.js';

const ENTER_GRAVITY = 0.6;
const ENTER_LIFT = 260;
const HOP_V = 9;
const HOP_G = 0.45;
const FLEE_SPEED = 9;

export function nextFightTarget(rng, first, speedLevel) {
  if (first) return randInt(rng, 25, 40);
  const base = randInt(rng, 30, 60);
  return Math.max(1, Math.round(base * Math.max(0.7, 1 - 0.05 * speedLevel)));
}

export function creepSpeed(elapsedFrames) {
  return APPLE_CREEP_BASE + APPLE_CREEP_RAMP * (elapsedFrames / 60);
}

export function createApple(rng) {
  return {
    state: 'enter',
    gap: APPLE_START_GAP,
    lift: ENTER_LIFT,
    vy: 0, // positive = moving down
    elapsed: 0,
    duration: Math.round(randRange(rng, 20, 35) * 60),
    hopIn: randInt(rng, 90, 180),
    hits: 0,
  };
}

export function appleScreenX(a) {
  return PIP_X + PIP_W + a.gap;
}

export function appleBox(a) {
  return { x: appleScreenX(a), y: GROUND_Y - APPLE_H - a.lift, w: APPLE_W, h: APPLE_H };
}

export function appleHit(a) {
  if (a.state !== 'fight') return false;
  a.gap = Math.min(a.gap + APPLE_PUSHBACK, APPLE_START_GAP);
  a.hits++;
  return true;
}

export function appleUpdate(a, rng, overGap) {
  const events = [];
  if (a.lift > 0 || a.vy !== 0) {
    a.vy += a.state === 'enter' ? ENTER_GRAVITY : HOP_G;
    a.lift -= a.vy;
    if (a.lift <= 0) {
      a.lift = 0;
      a.vy = 0;
      if (a.state === 'enter') {
        a.state = 'fight';
        events.push('landed');
        return events; // no creep on the landing frame
      }
    }
  }
  if (a.state === 'fight') {
    a.elapsed++;
    a.gap -= creepSpeed(a.elapsed);
    a.hopIn--;
    const grounded = a.lift === 0 && a.vy === 0;
    if (grounded && (overGap || a.hopIn <= 0)) {
      a.vy = -HOP_V;
      a.hopIn = randInt(rng, 90, 180);
      events.push('hop');
    }
    if (a.gap <= 0) {
      a.gap = 0;
      events.push('reached');
    } else if (a.elapsed >= a.duration) {
      a.state = 'flee';
      events.push('flee');
    }
  } else if (a.state === 'flee') {
    a.gap += FLEE_SPEED;
    if (appleScreenX(a) > W + 40) { a.state = 'gone'; events.push('gone'); }
  }
  return events;
}
