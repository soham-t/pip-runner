import {
  APPLE_START_GAP, APPLE_PUSHBACK, APPLE_W, APPLE_H, APPLE_CREEP_BASE, APPLE_CREEP_RAMP, APPLE_CARPET_LIFT,
  PIP_X, PIP_W, GROUND_Y, W,
} from './constants.js';
import { randRange, randInt } from './rng.js';

const ENTER_GRAVITY = 0.6;
const ENTER_LIFT = 260;
const CARPET_BOB = 3; // gentle up-and-down float, small enough that ground shots always connect
const FLEE_RISE = 1.5;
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

// Apple rides a magic carpet: he drops in, hovers at a steady height and never hops.
export function appleUpdate(a) {
  const events = [];
  if (a.state === 'enter') {
    a.vy += ENTER_GRAVITY;
    a.lift -= a.vy;
    if (a.lift <= APPLE_CARPET_LIFT) {
      a.lift = APPLE_CARPET_LIFT;
      a.vy = 0;
      a.state = 'fight';
      events.push('landed');
    }
    return events; // no creep on the landing frame
  }
  if (a.state === 'fight') {
    a.elapsed++;
    a.lift = APPLE_CARPET_LIFT + CARPET_BOB * Math.sin(a.elapsed * 0.08);
    a.gap -= creepSpeed(a.elapsed);
    if (a.gap <= 0) {
      a.gap = 0;
      events.push('reached');
    } else if (a.elapsed >= a.duration) {
      a.state = 'flee';
      events.push('flee');
    }
  } else if (a.state === 'flee') {
    a.gap += FLEE_SPEED;
    a.lift += FLEE_RISE; // the carpet climbs away
    if (appleScreenX(a) > W + 40) { a.state = 'gone'; events.push('gone'); }
  }
  return events;
}
