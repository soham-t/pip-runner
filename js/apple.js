import {
  APPLE_START_GAP, APPLE_PUSHBACK, APPLE_W, APPLE_H, APPLE_CREEP_BASE, APPLE_CREEP_RAMP, APPLE_CARPET_LIFT,
  APPLE_LIFE_MIN, APPLE_LIFE_MAX, APPLE_LIFE_CAP,
  PIP_X, PIP_W, GROUND_Y, W,
} from './constants.js';
import { randInt } from './rng.js';

const ENTER_GRAVITY = 0.6;
const ENTER_LIFT = 260;
const CARPET_BOB = 3; // gentle up-and-down float, small enough that ground shots always connect
const FLEE_RISE = 1.5;
const FLEE_SPEED = 9;

export function creepSpeed(elapsedFrames, base = APPLE_CREEP_BASE) {
  return base + APPLE_CREEP_RAMP * (elapsedFrames / 60);
}

// cfg: the level's Apple settings (levelSpec(n).apple). An empty cfg gives a level-1 Apple.
export function createApple(rng, cfg = {}) {
  const life = cfg.life ?? Math.min(cfg.lifeCap ?? APPLE_LIFE_CAP, randInt(rng, APPLE_LIFE_MIN, APPLE_LIFE_MAX) + Math.round(cfg.lifeBonus ?? 0));
  return {
    state: 'enter',
    gap: APPLE_START_GAP,
    lift: ENTER_LIFT,
    vy: 0, // positive = moving down
    elapsed: 0,
    life,
    maxLife: life,
    hits: 0,
    armour: cfg.armour ?? 0,
    maxArmour: cfg.armour ?? 0,
    creep: cfg.creep ?? APPLE_CREEP_BASE,
    cfg,
    atk: null, // attack timer, set by the game when this Apple fires back (Task 8)
    breatherT: 0, crashT: 0, tilt: 0, // the boss: frames left of a breather / of the crash, carpet tilt
  };
}

// a.gap is the distance from Pip's front to Apple, so Apple is placed relative to where Pip stands.
export function appleScreenX(a, pipX = PIP_X, pipW = PIP_W) {
  return pipX + pipW + a.gap;
}

export function appleBox(a, pipX = PIP_X, pipW = PIP_W) {
  return { x: appleScreenX(a, pipX, pipW), y: GROUND_Y - APPLE_H - a.lift, w: APPLE_W, h: APPLE_H };
}

// dmg: plates or life taken (2 for power shots). power: pushback multiplier (1.5 for power shots).
export function appleHit(a, dmg = 1, power = 1) {
  if (a.state !== 'fight') return false;
  const armoured = a.armour > 0;
  a.gap = Math.min(a.gap + APPLE_PUSHBACK * power * (armoured ? 0.5 : 1), APPLE_START_GAP);
  a.hits++;
  if (armoured) {
    a.armour = Math.max(0, a.armour - dmg);
    return a.armour === 0 ? 'armourBroken' : 'armour';
  }
  a.life = Math.max(0, a.life - dmg);
  return 'hit';
}

// Apple rides a magic carpet: he drops in, hovers at a steady height and never hops.
export function appleUpdate(a, pipX = PIP_X, pipW = PIP_W) {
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
  if (a.state === 'fight' && a.life <= 0) { // life bar empty: off he goes (the boss only drops a phase)
    a.state = a.cfg && a.cfg.boss ? 'down' : 'flee';
    events.push(a.state);
    return events;
  }
  if (a.state === 'fight') {
    a.elapsed++;
    a.lift = APPLE_CARPET_LIFT + CARPET_BOB * Math.sin(a.elapsed * 0.08);
    if (!(a.atk && a.atk.aiming)) a.gap -= creepSpeed(a.elapsed, a.creep); // he stands still to aim
    if (a.gap <= 0) {
      a.gap = 0;
      events.push('reached');
    }
  } else if (a.state === 'flee') {
    a.gap += FLEE_SPEED;
    a.lift += FLEE_RISE; // the carpet climbs away
    if (appleScreenX(a, pipX, pipW) > W + 40) { a.state = 'gone'; events.push('gone'); }
  }
  if (a.state === 'breather') { // backs off to the start distance, then comes again
    a.gap = Math.min(APPLE_START_GAP, a.gap + 8);
    a.lift = APPLE_CARPET_LIFT;
    if (--a.breatherT <= 0) events.push('ready');
  } else if (a.state === 'crash') { // the carpet sputters down
    a.lift = Math.max(0, a.lift - 0.4);
    a.tilt = Math.min(0.5, a.tilt + 0.01);
    if (--a.crashT <= 0) events.push('crashed');
  }
  return events;
}
