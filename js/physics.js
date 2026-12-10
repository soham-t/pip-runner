import {
  GRAVITY, JUMP_V, JUMP_HOLD_GRAVITY, MAX_JUMP_HOLD_FRAMES, MAX_FALL, GROUND_Y, PUNCH_REACH,
} from './constants.js';

export function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createBody(x, y, w, h) {
  return { x, y, w, h, vy: 0, onGround: true, holdFrames: 0 };
}

export function startJump(body, v = JUMP_V) {
  if (!body.onGround) return false;
  body.vy = v;
  body.onGround = false;
  body.holdFrames = 0;
  return true;
}

// Changes a body's size with its feet and left edge where they are (crouching, growing).
export function setSize(body, w, h) {
  body.y += body.h - h;
  body.w = w;
  body.h = h;
}

export const LAND_SLOP = 1; // px: a surface that rose into falling feet this frame still catches them

// supports: y of every surface top under the body this frame (ground and/or platforms).
// Surfaces are one-way: you land on them only while falling from above.
export function stepBody(body, jumpHeld, supports) {
  let g = GRAVITY;
  if (body.vy < 0 && jumpHeld && body.holdFrames < MAX_JUMP_HOLD_FRAMES) {
    g = JUMP_HOLD_GRAVITY;
    body.holdFrames++;
  }
  const prevBottom = body.y + body.h;
  body.vy = Math.min(body.vy + g, MAX_FALL);
  body.y += body.vy;
  body.onGround = false;
  if (body.vy >= 0) {
    const bottom = body.y + body.h;
    const tops = [...supports].sort((a, b) => a - b);
    for (const top of tops) {
      if (prevBottom <= top + LAND_SLOP && bottom >= top) {
        body.y = top - body.h;
        body.vy = 0;
        body.onGround = true;
        break;
      }
    }
  }
}

export function punchBox(body) {
  return { x: body.x + body.w, y: body.y + 8, w: PUNCH_REACH, h: body.h - 16 };
}

const LEDGE_CONTACT = 4; // like obstacle contacts, boxes overlap this much before a face hit counts

// Solid brick ledges (spec §5.1). prev and cur: Pip's box ({ x, y, w, h }, world x) before and after
// this frame's move. bonk: the ledge his head came up through this frame (the one over his centre if
// two). face: a ledge whose front face his front has pushed into, level with his body. A bonk wins
// over a face hit, and landing on top (handled by stepBody) is neither.
export function ledgeContact(ledges, prev, cur) {
  let bonk = null;
  let face = null;
  const cx = cur.x + cur.w / 2;
  for (const L of ledges) {
    const bottom = L.y + L.h;
    const over = cur.x + cur.w > L.x && cur.x < L.x + L.w;
    if (over && prev.y >= bottom - LAND_SLOP && cur.y < bottom) {
      if (!bonk || (cx >= L.x && cx <= L.x + L.w)) bonk = L;
      continue;
    }
    const level = cur.y < bottom - LEDGE_CONTACT && cur.y + cur.h > L.y + LEDGE_CONTACT;
    if (level && cur.x + cur.w > L.x && cur.x < L.x) face = L;
  }
  return { bonk, face };
}

// Simulates one jump from flat ground. path[i] = feet height above ground after frame i+1.
export function jumpProfile(held, v = JUMP_V) {
  const b = createBody(0, GROUND_Y - 10, 10, 10);
  startJump(b, v);
  let frames = 0;
  let maxHeight = 0;
  const path = [];
  do {
    stepBody(b, held, [GROUND_Y]);
    frames++;
    const h = GROUND_Y - (b.y + b.h);
    maxHeight = Math.max(maxHeight, h);
    path.push(h);
  } while (!b.onGround && frames < 300);
  return { maxHeight, airFrames: frames, path };
}

export const STOMP_SLOP = 8; // contact checks shrink both boxes by 4 px, so a stomp still counts that low

// A falling Pip squashes a Grumble when his feet cross its top this frame and his centre is over its
// body (spec §5.1). pip ({ x, y, w, h, vy }) and o share one coordinate space; prevFeet is the y of
// his feet before this frame's move.
export function stomps(prevFeet, pip, o) {
  const feet = pip.y + pip.h;
  const cx = pip.x + pip.w / 2;
  return pip.vy > 0 && prevFeet <= o.y + STOMP_SLOP && feet >= o.y && cx >= o.x && cx <= o.x + o.w;
}

// Frames a body dropped from rest takes to fall `drop` px, with the game's gravity and MAX_FALL.
export function fallFrames(drop) {
  const b = createBody(0, 0, 10, 10);
  b.onGround = false;
  let f = 0;
  while (b.y < drop) { stepBody(b, false, []); f++; }
  return f;
}
