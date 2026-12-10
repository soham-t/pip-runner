// Things that fly at Pip on the course (spec §5.2). Pure helpers on plain obstacle objects in world
// x: world.js lays them, game.js moves them each frame, and the course robots replay them.
import { GROUND_Y, HEAD_TOP, HEAD_BOTTOM, LOW_TOP, W } from './constants.js';

export const FLYER_FROM = { bird: 2, bat: 4, swooper: 10, rock: 13 };
export const FLYER_SIZE = { bird: [34, 40], bat: [34, 18], swooper: [40, 34], rock: [40, 40] };
export const FLYER_VX = 1.5; // birds and bats fly left this fast on top of the scroll
export const DUCK = new Set(['bird', 'swooper']); // dodged by crouching
export const ROCK_WARN = 60; // frames from a rock's shadow appearing to its impact
export const ROCK_FALL = 20; // the last frames of those, when it falls (and hurts)
const SWOOP_LOW = HEAD_BOTTOM - FLYER_SIZE.swooper[1]; // 386: its box top at the bottom of the dive
const SWOOP_K = 0.004; // how steeply it climbs either side of its low stretch (px per px squared)

export const isFlyer = (type) => type in FLYER_FROM;

// The flyer kinds level n can have. Rocks never sit in a chain.
export function flyerKinds(n, inChain = false) {
  return Object.keys(FLYER_FROM).filter((k) => FLYER_FROM[k] <= n && !(inChain && k === 'rock'));
}

// A flyer at world x. speed: the level's scroll speed; a swooper stays low for 20 frames of it.
// hover: chain flyers stay where they are laid, so chain spacing holds.
export function makeFlyer(type, x, speed, hover = false) {
  const [w, h] = FLYER_SIZE[type];
  const o = { type, x, w, h, alive: true, hitPip: false, punchable: type !== 'rock', flyer: true };
  if (type === 'bird') Object.assign(o, { y: HEAD_TOP, vx: hover ? 0 : -FLYER_VX, active: false });
  else if (type === 'bat') Object.assign(o, { y: LOW_TOP, vx: hover ? 0 : -FLYER_VX, active: false });
  else if (type === 'swooper') Object.assign(o, { y: -h - 20, flat: speed * 20 });
  else Object.assign(o, { y: -h - 20, t: null });
  return o;
}

// The swooper's box top: low (in the head band) while Pip's centre is within flat/2 of its centre,
// climbing away steeply either side, out of sight above the screen when far.
export function swoopY(o, pipMid) {
  const d = Math.max(0, Math.abs(o.x + o.w / 2 - pipMid) - o.flat / 2);
  return Math.max(-o.h - 20, SWOOP_LOW - SWOOP_K * d * d);
}

// A rock's box top t frames after its shadow appears: out of sight, then a straight fall that
// reaches the ground (top at GROUND_Y - h) at t = ROCK_WARN.
export function rockY(t, h) {
  const fall = t - (ROCK_WARN - ROCK_FALL);
  if (fall <= 0) return -h - 20;
  return -h + GROUND_Y * (fall / ROCK_FALL);
}

// One frame for flyer o. scrollX: the scroll after this frame's move; pipMid: world x of Pip's
// centre; speed: the scroll speed. The rock's shadow appears once an unsteered Pip is ROCK_WARN
// frames away, so it lands where he would be; it shatters on the ground.
export function stepFlyer(o, scrollX, pipMid, speed) {
  if (o.type === 'bird' || o.type === 'bat') {
    if (o.x - scrollX < W + 20) o.active = true;
    if (o.active) o.x += o.vx;
  } else if (o.type === 'swooper') {
    o.y = swoopY(o, pipMid);
  } else if (o.type === 'rock') {
    if (o.t === null) {
      if (o.x + o.w / 2 - pipMid <= speed * ROCK_WARN) { o.t = 0; o.y = rockY(0, o.h); } // the shadow appears
    } else if (o.t >= ROCK_WARN) o.alive = false; // it landed last frame: shatters
    else { o.t++; o.y = rockY(o.t, o.h); } // box on the ground at t = ROCK_WARN, the frame it hits
  }
}
