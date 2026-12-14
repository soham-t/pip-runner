import { W, H, GROUND_Y, COIN_R, PIP_W, PIP_H } from './constants.js';
import { BRICK_W } from './world.js';
import { POWERUP_FRAMES } from './powerups.js';
import { MAX_TIER } from './fight.js';
import { VIS_EDGE } from './weather.js';

// ---------- pixel sprites (12 columns, drawn at 4 px per pixel) ----------
const PIP_PAL = {
  T: '#14a3a8', t: '#0b6e72', S: '#f4c39a', B: '#6b3a1e', K: '#1b1b1b',
  W: '#fff7e6', O: '#f28c28', Y: '#ffd23f', N: '#5a3418',
};
const PIP_GREEN = { ...PIP_PAL, S: '#9be36b', W: '#d9f7c4' };
const PIP_HEAD = [
  '...TTTTT....',
  '..TTTTTTTTT.',
  '..BBSSKSS...',
  '.BSBSSSSSSS.',
  '.BSSSSSSSSS.',
  '..BSSSBBBBBB',
  '...SSSSSS...',
];
const PIP_TORSO = [
  '...WWOWWO...',
  '..WWWOOOWWW.',
  '.SSWOYOOYOSS',
  '.SSOOOOOOOSS',
  '...OOOOOOO..',
];
const PIP_TORSO_JUMP = [
  '.S.WWOWWO...',
  '.SWWWOOOWWW.',
  '..WWOYOOYOSS',
  '..WOOOOOOOSS',
  '...OOOOOOO..',
];
const PIP_LEGS_A = ['...OOO.OOO..', '..OOO...OOO.', '.NNN.....NNN', 'NNNN....NNNN'];
const PIP_LEGS_B = ['...OOOOOOO..', '....OOOOO...', '....NNNNN...', '...NNNNNN...'];

const APPLE_PAL = {
  G: '#3fae3a', H: '#22202a', R: '#d7263d', r: '#9e1b2c', K: '#111111', W: '#ffffff',
  M: '#111111', C: '#3b2a4a', c: '#5a4170', P: '#4a4a55', N: '#1d1d1d',
};
const APPLE_ROWS = [
  '.......GG...',
  '....HHHGHH..',
  '...HHHHHHHH.',
  '.HHHHHHHHHHH',
  '..RRRRRRRR..',
  '.RKWRRKWRRR.',
  '.RRRRRRRRRr.',
  'MMMRRRRRRRr.',
  '.MRKKKRRRrr.',
  '..rRRRRRrr..',
  '...CCCCCC...',
  '..CCCcCCCC..',
  '.CCCCcCCCCC.',
  '.CCCCcCCCCC.',
  '.CCCCcCCCCC.',
  '..CCCcCCCC..',
  '..CCCCCCCC..',
  '...PP..PP...',
  '...PP..PP...',
  '..NNN.NNN...',
];

const cache = new Map();
function sprite(key, rows, pal, s = 4) {
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = rows[0].length * s;
  c.height = rows.length * s;
  const g = c.getContext('2d');
  rows.forEach((row, r) => {
    [...row].forEach((ch, col) => {
      if (!pal[ch]) return;
      g.fillStyle = pal[ch];
      g.fillRect(col * s, r * s, s, s);
    });
  });
  cache.set(key, c);
  return c;
}

function blit(ctx, img, x, y, flip = false) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (!flip) { ctx.drawImage(img, rx, ry); return; }
  ctx.save();
  ctx.translate(rx + img.width, ry);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function label(ctx, text, x, y, align = 'left', size = 22, color = '#ffffff') {
  ctx.font = `bold ${size}px "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// ---------- characters ----------
const GUN_COLORS = ['#4b5563', '#2563eb', '#16a34a', '#9333ea', '#ea580c']; // gun body per tier
const GUN_LIGHT = ['#d1d5db', '#93c5fd', '#86efac', '#d8b4fe', '#fdba74']; // badge text per tier

export function drawPip(ctx, box, opts = {}) {
  if (box.w !== PIP_W || box.h !== PIP_H) { // crouched or big: the same Pip, squashed or grown from his feet
    ctx.save();
    ctx.translate(box.x, box.y + box.h);
    ctx.scale(box.w / PIP_W, box.h / PIP_H);
    drawPip(ctx, { x: 0, y: -PIP_H, w: PIP_W, h: PIP_H }, opts);
    ctx.restore();
    return;
  }
  const { pose = 'run', t = 0, flashing = false, rainbow = false, gun = 0 } = opts;
  if (flashing && Math.floor(t / 4) % 2 === 0) return;
  if (rainbow) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = `hsl(${(t * 12) % 360}, 90%, 60%)`;
    rr(ctx, box.x - 8, box.y - 8, box.w + 16, box.h + 16, 12); ctx.fill();
    ctx.restore();
  }
  const green = pose === 'poisoned';
  const jumping = pose === 'jump';
  const moving = pose === 'run' || pose === 'gun' || pose === 'punch';
  let legs = PIP_LEGS_B;
  if (jumping) legs = PIP_LEGS_A;
  else if (moving && Math.floor(t / 8) % 2) legs = PIP_LEGS_A;
  const key = `pip-${green ? 'g' : 'n'}-${jumping ? 'j' : 't'}-${legs === PIP_LEGS_A ? 'a' : 'b'}`;
  const pal = green ? PIP_GREEN : PIP_PAL;
  const img = sprite(key, [...PIP_HEAD, ...(jumping ? PIP_TORSO_JUMP : PIP_TORSO), ...legs], pal);
  blit(ctx, img, box.x - 6, box.y + box.h - img.height);
  const front = box.x + box.w;
  if (pose === 'punch') {
    ctx.fillStyle = pal.S;
    ctx.fillRect(front - 4, box.y + 30, 18, 8);
    ctx.fillStyle = '#ffffff';
    rr(ctx, front + 12, box.y + 26, 18, 16, 5);
    ctx.fill();
    ctx.strokeStyle = '#c9c9c9';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (pose === 'gun') { // the gun grows and changes colour with its tier; Power burns
    const len = 24 + gun * 3;
    if (gun >= MAX_TIER) {
      ctx.fillStyle = `rgba(255,${Math.round(120 + 40 * Math.sin(t * 0.5))},40,0.55)`;
      rr(ctx, front - 10, box.y + 16, len + 22, 26, 9); ctx.fill();
    }
    ctx.fillStyle = GUN_COLORS[gun]; ctx.fillRect(front - 6, box.y + 24, len, 10);
    ctx.fillStyle = '#9ca3af';
    const muzzles = gun >= 3 ? [-5, 0, 5] : gun === 2 ? [-3, 3] : [0];
    for (const dy of muzzles) ctx.fillRect(front - 6 + len, box.y + 27 + dy, 8, 4);
    ctx.fillStyle = '#14a3a8'; ctx.fillRect(front - 2, box.y + 26, 10, 3);
    ctx.fillStyle = '#374151'; ctx.fillRect(front - 2, box.y + 34, 6, 8);
  }
}

export function drawApple(ctx, box, { facing = 'left', t = 0, raised = false, briefcase = true, bottle = true, carpet = false, slap = false, glow = false, armour = 0, war = false, tilt = 0 } = {}) {
  ctx.save();
  if (tilt) { // the crashing boss tips over around the bottom-centre of his box
    ctx.translate(box.x + box.w / 2, box.y + box.h); ctx.rotate(tilt); ctx.translate(-(box.x + box.w / 2), -(box.y + box.h));
  }
  if (glow) { ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#ff2a2a'; rr(ctx, box.x - 10, box.y - 8, box.w + 20, box.h + 12, 16); ctx.fill(); ctx.restore(); }
  const flip = facing === 'right';
  const img = sprite('apple', APPLE_ROWS, APPLE_PAL);
  const bob = carpet ? 0 : Math.floor(t / 6) % 2; // no running bounce while riding the carpet
  if (carpet) drawCarpet(ctx, box.x - 18, box.y + box.h - 2, box.w + 36, t, war);
  const x = box.x - 2;
  const y = box.y - bob;
  blit(ctx, img, x, y, flip);
  if (armour > 0) { // helmet always while armoured; the chest plate goes first
    ctx.fillStyle = '#9aa3b0'; ctx.fillRect(x + 6, y + 2, img.width - 12, 14);
    ctx.fillStyle = '#d5dbe3'; ctx.fillRect(x + 8, y + 4, img.width - 16, 3);
    if (armour > 0.5) { ctx.fillStyle = '#8a93a0'; ctx.fillRect(x + 8, y + 36, img.width - 16, 22); ctx.fillStyle = '#c5ccd6'; ctx.fillRect(x + 10, y + 38, 4, 4); ctx.fillRect(x + img.width - 14, y + 38, 4, 4); }
  }
  const front = flip ? x + img.width + 2 : x - 12;
  const back = flip ? x - 20 : x + img.width - 6;
  if (slap === 'windup') drawRaisedHand(ctx, flip ? x + 6 : x + img.width - 6, y + 26);
  else if (slap) drawSlapHand(ctx, flip ? x + img.width - 4 : x + 4, y + 30, flip ? 1 : -1);
  else if (bottle) drawBottle(ctx, front, y + (raised ? 22 : 44));
  if (briefcase) drawBriefcase(ctx, back, y + 52);
  ctx.restore();
}

// Hand drawn back high above the shoulder, ready to swing. (x, y) is the shoulder.
function drawRaisedHand(ctx, x, y) {
  ctx.fillStyle = '#2d2a3e';
  ctx.fillRect(x - 4, y - 26, 9, 28);
  ctx.fillStyle = '#f1c27d';
  rr(ctx, x - 8, y - 46, 16, 22, 6); ctx.fill();
  ctx.strokeStyle = '#b8864b'; ctx.lineWidth = 2; ctx.stroke();
}

// Sleeve reaching out with a big open palm. (x, y) is the shoulder; dir is -1 (left) or 1 (right).
function drawSlapHand(ctx, x, y, dir) {
  const reach = 26;
  ctx.fillStyle = '#2d2a3e';
  ctx.fillRect(dir < 0 ? x - reach : x, y - 4, reach, 9);
  const hx = x + dir * (reach + 6);
  ctx.fillStyle = '#f1c27d';
  rr(ctx, hx - 8, y - 14, 16, 22, 6); ctx.fill();
  ctx.fillRect(dir < 0 ? hx + 4 : hx - 10, y - 2, 6, 6); // thumb
  ctx.strokeStyle = '#b8864b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; // swoosh lines
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(hx - dir * 14, y - 12 + i * 9);
    ctx.lineTo(hx - dir * 26, y - 14 + i * 9);
    ctx.stroke();
  }
}

// Little yellow stars circling a dazed head. (x, y) is the centre of the circle.
export function drawStars(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 0.15 + (i * Math.PI * 2) / 3;
    const sx = x + Math.cos(a) * 18;
    const sy = y + Math.sin(a) * 6;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 2.5 : 6;
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      ctx.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1; ctx.stroke();
  }
}

// Comic-book impact burst with a word in it, centred on (x, y).
export function drawBurst(ctx, x, y, text) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c62828';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const r = k % 2 ? 14 : 26;
    const ang = (k * Math.PI) / 8;
    ctx.lineTo(x + Math.cos(ang) * r * 1.5, y + Math.sin(ang) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.font = 'bold 16px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#c62828'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

// Flying carpet: a rippling purple rug with gold trim and tassels. (x, y) is its top-left edge.
// The boss's war-carpet adds a steel rim and studs.
export function drawCarpet(ctx, x, y, w, t, war = false) {
  const h = 10;
  const wave = (i) => Math.sin(t * 0.15 + i * 0.6) * 2.5;
  const steps = 8;
  ctx.fillStyle = '#6a1b9a';
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) ctx.lineTo(x + (w * i) / steps, y + wave(i));
  for (let i = steps; i >= 0; i--) ctx.lineTo(x + (w * i) / steps, y + h + wave(i));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff9f1c';
  for (let i = 1; i < steps; i += 2) ctx.fillRect(x + (w * i) / steps - 2, y + 3 + wave(i), 4, 4);
  ctx.fillStyle = '#ffd23f';
  for (const [tx, i] of [[x, 0], [x + w, steps]]) {
    for (let k = -1; k <= 1; k++) ctx.fillRect(tx + (tx === x ? -5 : 1), y + 2 + k * 3 + wave(i), 4, 2);
  }
  if (war) {
    ctx.fillStyle = '#7d8592'; ctx.fillRect(x, y - 2, w, 4);
    for (let k = x + 6; k < x + w - 4; k += 14) ctx.fillRect(k, y + 2, 4, 6);
  }
}

export function drawBottle(ctx, x, y) {
  ctx.fillStyle = '#7c4a1e'; ctx.fillRect(x + 4, y - 4, 6, 4);
  ctx.fillStyle = 'rgba(46, 204, 113, 0.92)';
  ctx.fillRect(x + 4, y, 6, 6);
  rr(ctx, x, y + 5, 14, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 4, y + 9, 6, 5);
  ctx.fillStyle = '#111111';
  ctx.fillRect(x + 5, y + 10, 1, 1); ctx.fillRect(x + 8, y + 10, 1, 1); ctx.fillRect(x + 5, y + 13, 4, 1);
}

export function drawBriefcase(ctx, x, y) {
  ctx.strokeStyle = '#3b2412';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 8, y); ctx.lineTo(x + 8, y - 5); ctx.lineTo(x + 18, y - 5); ctx.lineTo(x + 18, y);
  ctx.stroke();
  ctx.fillStyle = '#7bd389'; ctx.fillRect(x + 2, y - 3, 8, 4); ctx.fillRect(x + 16, y - 4, 8, 4);
  ctx.fillStyle = '#7a4a24'; rr(ctx, x, y, 26, 18, 3); ctx.fill();
  ctx.fillStyle = '#f2c94c'; ctx.fillRect(x + 11, y + 6, 4, 4);
}

// ---------- obstacles and pickups ----------
export function drawSpikes(ctx, b) {
  const n = 3;
  const sw = b.w / n;
  for (let i = 0; i < n; i++) {
    const x = b.x + i * sw;
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath(); ctx.moveTo(x, b.y + b.h); ctx.lineTo(x + sw / 2, b.y); ctx.lineTo(x + sw, b.y + b.h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d5dbe1';
    ctx.beginPath(); ctx.moveTo(x + sw / 2, b.y); ctx.lineTo(x + sw / 2 + 3, b.y + b.h); ctx.lineTo(x + sw / 2 - 2, b.y + b.h); ctx.closePath(); ctx.fill();
  }
}

export function drawBarrel(ctx, b, rot, skin = 'barrel') {
  const r = b.w / 2;
  ctx.save();
  ctx.translate(b.x + r, b.y + r);
  ctx.rotate(rot);
  if (skin === 'snowball') {
    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a9c3d9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#d6e4f2'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.2, r * 0.25, 0, Math.PI * 2); ctx.fill();
  } else if (skin === 'crate') {
    ctx.fillStyle = '#c9934a'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.strokeStyle = '#7a5520'; ctx.lineWidth = 3; ctx.strokeRect(-r, -r, 2 * r, 2 * r);
    ctx.beginPath(); ctx.moveTo(-r, -r); ctx.lineTo(r, r); ctx.moveTo(r, -r); ctx.lineTo(-r, r); ctx.stroke();
  } else {
    ctx.fillStyle = '#a0632d';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c3714'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  }
  ctx.restore();
}

export function drawWall(ctx, b) {
  ctx.fillStyle = '#b5552b';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#7a3417';
  for (let row = 0, y = b.y; y < b.y + b.h; row++, y += 17) {
    ctx.fillRect(b.x, y, b.w, 2);
    for (let x = b.x + (row % 2 ? 16 : 0); x < b.x + b.w; x += 32) ctx.fillRect(x, y, 2, 17);
  }
  ctx.strokeStyle = '#2b1208';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(b.x + b.w * 0.55, b.y + 6);
  ctx.lineTo(b.x + b.w * 0.35, b.y + b.h * 0.3);
  ctx.lineTo(b.x + b.w * 0.6, b.y + b.h * 0.5);
  ctx.lineTo(b.x + b.w * 0.4, b.y + b.h * 0.75);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(b.x, b.y, 4, b.h);
}

export function drawGrumble(ctx, b, t) {
  const cx = b.x + b.w / 2;
  const step = Math.sin(t * 0.25) * 4;
  ctx.fillStyle = '#4a2c17';
  ctx.fillRect(cx - 18 + step, b.y + b.h - 18, 14, 18);
  ctx.fillRect(cx + 4 - step, b.y + b.h - 18, 14, 18);
  ctx.fillStyle = '#f3e2c0';
  rr(ctx, cx - b.w * 0.36, b.y + 56, b.w * 0.72, b.h - 74, 10);
  ctx.fill();
  ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f3e2c0';
  ctx.fillRect(cx - b.w * 0.36 - 8, b.y + 96 + step, 10, 26);
  ctx.fillRect(cx + b.w * 0.36 - 2, b.y + 96 - step, 10, 26);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 14, b.y + 72, 10, 10); ctx.fillRect(cx + 4, b.y + 72, 10, 10);
  ctx.fillStyle = '#111111'; ctx.fillRect(cx - 12, b.y + 75, 5, 6); ctx.fillRect(cx + 6, b.y + 75, 5, 6);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 16, b.y + 66); ctx.lineTo(cx - 3, b.y + 71);
  ctx.moveTo(cx + 16, b.y + 66); ctx.lineTo(cx + 3, b.y + 71);
  ctx.moveTo(cx - 8, b.y + 94); ctx.lineTo(cx + 8, b.y + 92);
  ctx.stroke();
  ctx.fillStyle = '#8e44ad';
  ctx.beginPath(); ctx.ellipse(cx, b.y + 58, b.w / 2 + 10, 40, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f5eefa';
  for (const [dx, dy] of [[-16, 40], [6, 30], [18, 48], [-4, 50]]) {
    ctx.beginPath(); ctx.arc(cx + dx, b.y + dy, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#9aa3ad';
  for (let i = -2; i <= 2; i++) {
    const sx = cx + i * 13;
    const sy = b.y + 22 + Math.abs(i) * 6;
    ctx.beginPath(); ctx.moveTo(sx - 5, sy); ctx.lineTo(sx, sy - 16); ctx.lineTo(sx + 5, sy); ctx.fill();
  }
}

// A stomped Grumble: flattened to its purple cap with crossed-out eyes, fading over 30 frames.
export function drawSquashedGrumble(ctx, b, t) {
  const cx = b.x + b.w / 2;
  const base = b.y + b.h;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - t / 30);
  ctx.fillStyle = '#f3e2c0';
  rr(ctx, cx - b.w * 0.45, base - 18, b.w * 0.9, 18, 6); ctx.fill();
  ctx.fillStyle = '#8e44ad';
  ctx.beginPath(); ctx.ellipse(cx, base - 16, b.w / 2 + 14, 14, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const ex of [cx - 9, cx + 9]) {
    ctx.moveTo(ex - 4, base - 12); ctx.lineTo(ex + 4, base - 6);
    ctx.moveTo(ex + 4, base - 12); ctx.lineTo(ex - 4, base - 6);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawPlatform(ctx, b) {
  ctx.fillStyle = '#c8643b'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#e88a55'; ctx.fillRect(b.x, b.y, b.w, 3);
  ctx.fillStyle = '#9c4527';
  for (let x = b.x; x < b.x + b.w; x += 32) ctx.fillRect(x, b.y, 2, b.h);
  ctx.fillRect(b.x, b.y + b.h - 2, b.w, 2);
}

// The power brick row: plain stone-red bricks; the glowing one pulses gold with a sprout mark.
export function drawBrickRow(ctx, b, glowX, t) {
  const n = Math.max(1, Math.round(b.w / BRICK_W));
  const bw = b.w / n;
  for (let i = 0; i < n; i++) {
    const x = b.x + i * bw;
    const glowing = glowX !== null && Math.abs(x - glowX) < 1;
    if (glowing) {
      ctx.fillStyle = `rgba(255,225,74,${0.35 + 0.2 * Math.sin(t * 0.15)})`;
      rr(ctx, x - 6, b.y - 6, bw + 12, b.h + 12, 8); ctx.fill();
      ctx.fillStyle = '#f2b632'; ctx.fillRect(x, b.y, bw, b.h);
      ctx.fillStyle = '#3f9a3a';
      ctx.fillRect(x + bw / 2 - 2, b.y + 10, 4, 14);
      ctx.beginPath(); ctx.ellipse(x + bw / 2 - 7, b.y + 11, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + bw / 2 + 7, b.y + 11, 7, 4, 0.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#9a4a3a'; ctx.fillRect(x, b.y, bw, b.h);
      ctx.fillStyle = '#6e3024'; ctx.fillRect(x, b.y + b.h / 2 - 1, bw, 2); ctx.fillRect(x + bw / 2 - 1, b.y, 2, b.h / 2);
    }
    ctx.strokeStyle = '#4a1e16'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, b.y + 1, bw - 2, b.h - 2);
  }
}

// The grow seed: a glowing green seed with a sprout on top.
export function drawSeed(ctx, b, t) {
  const cx = b.x + b.w / 2; const cy = b.y + b.h / 2 + 3;
  ctx.fillStyle = `rgba(124,255,107,${0.3 + 0.2 * Math.sin(t * 0.2)})`;
  ctx.beginPath(); ctx.arc(cx, cy, b.w * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8b5a2b'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, b.w / 2 - 2, b.h / 2 - 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3fbf3a';
  ctx.fillRect(cx - 1, b.y, 3, 8);
  ctx.beginPath(); ctx.ellipse(cx - 5, b.y + 2, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 5, b.y + 2, 5, 3, 0.4, 0, Math.PI * 2); ctx.fill();
}

const FLOAT_COLORS = {
  log: ['#8b5a2b', '#5c3a1a'], pad: ['#3fae3a', '#2a7a26'], pier: ['#a07a4a', '#6a4e30'],
  cap: ['#8e44ad', '#5b2470'], crate: ['#c9934a', '#7a5520'], stone: ['#6a6a72', '#3a3a40'],
};

// A Grumble's cap knocked off by Big Pip, sliding along: a purple dome with cream spots.
export function drawCap(ctx, b, t) {
  const wob = Math.sin(t * 0.6) * 1.5;
  ctx.fillStyle = '#8e44ad';
  ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, b.y + b.h, b.w / 2, b.h + wob, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#5b2470'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f3e2c0';
  for (const fx of [0.3, 0.55, 0.78]) { ctx.beginPath(); ctx.arc(b.x + b.w * fx, b.y + b.h * 0.55, 3, 0, Math.PI * 2); ctx.fill(); }
}

export function drawFloat(ctx, b, kind) {
  const [fill, edge] = FLOAT_COLORS[kind] ?? FLOAT_COLORS.stone;
  if (kind === 'pier') { ctx.fillStyle = edge; ctx.fillRect(b.x + 8, b.y + b.h, 8, 50); ctx.fillRect(b.x + b.w - 16, b.y + b.h, 8, 50); }
  ctx.fillStyle = fill;
  rr(ctx, b.x, b.y, b.w, b.h, kind === 'log' || kind === 'pad' ? b.h / 2 : 3);
  ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke();
  if (kind === 'log') { ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(b.x + b.w - 8, b.y + b.h / 2, 4, 0, Math.PI * 2); ctx.fill(); }
  if (kind === 'crate') { ctx.beginPath(); ctx.moveTo(b.x + 3, b.y + 3); ctx.lineTo(b.x + b.w - 3, b.y + b.h - 3); ctx.stroke(); }
  if (kind === 'cap') { ctx.fillStyle = '#f3e2c0'; for (const fx of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.arc(b.x + b.w * fx, b.y + b.h / 2, 3, 0, Math.PI * 2); ctx.fill(); } }
}

export function drawCoin(ctx, x, y, t) {
  const w = Math.max(2, Math.abs(Math.cos(t * 0.08)) * COIN_R);
  ctx.fillStyle = '#ffcc33';
  ctx.beginPath(); ctx.ellipse(x, y, w, COIN_R, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(x - w * 0.3, y - COIN_R * 0.5, Math.max(1, w * 0.25), COIN_R);
}

export function drawBanknote(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 0.2) * 0.2);
  ctx.fillStyle = '#6fcf97'; ctx.fillRect(-11, -6, 22, 12);
  ctx.strokeStyle = '#2f855a'; ctx.lineWidth = 2; ctx.strokeRect(-11, -6, 22, 12);
  ctx.fillStyle = '#1f5d3a'; ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1);
  ctx.restore();
}

export function drawBullet(ctx, b) {
  if (b.power) { // flaming orange power shot
    ctx.fillStyle = 'rgba(255, 120, 30, 0.45)'; rr(ctx, b.x - 8, b.y - 5, b.w + 14, b.h + 10, 8); ctx.fill();
    ctx.fillStyle = '#ff7a1a'; rr(ctx, b.x, b.y, b.w, b.h, 4); ctx.fill();
    ctx.fillStyle = '#fff1a8'; rr(ctx, b.x + b.w * 0.5, b.y + 2, b.w * 0.4, b.h - 4, 2); ctx.fill();
    return;
  }
  ctx.fillStyle = 'rgba(255, 210, 63, 0.35)'; rr(ctx, b.x - 4, b.y - 3, b.w + 8, b.h + 6, 5); ctx.fill();
  ctx.fillStyle = '#ffd23f'; rr(ctx, b.x, b.y, b.w, b.h, 2); ctx.fill();
}

export function drawBlob(ctx, b, t) {
  const wob = Math.sin(t * 0.4) * 1.5;
  ctx.fillStyle = '#3ddc60';
  ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + wob, b.h / 2 - wob / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b8ffb0';
  ctx.beginPath(); ctx.arc(b.x + b.w * 0.35, b.y + b.h * 0.35, 3, 0, Math.PI * 2); ctx.fill();
}

// Apple's rocket: a grey body with a red nose pointing left and a flame behind.
export function drawRocket(ctx, b, t) {
  const cy = b.y + b.h / 2;
  ctx.fillStyle = `rgba(255,${150 + Math.round(60 * Math.sin(t * 0.8))},40,0.85)`;
  ctx.beginPath(); ctx.moveTo(b.x + b.w - 4, cy - 5); ctx.lineTo(b.x + b.w + 14, cy); ctx.lineTo(b.x + b.w - 4, cy + 5); ctx.fill();
  ctx.fillStyle = '#9aa3ad'; rr(ctx, b.x + 10, b.y + 2, b.w - 14, b.h - 4, 4); ctx.fill();
  ctx.fillStyle = '#d94040';
  ctx.beginPath(); ctx.moveTo(b.x + 12, b.y + 2); ctx.lineTo(b.x, cy); ctx.lineTo(b.x + 12, b.y + b.h - 2); ctx.fill();
  ctx.fillStyle = '#5b6470'; ctx.fillRect(b.x + b.w - 10, b.y, 6, b.h);
}

// A flashing arrow at the screen's right edge, at the height the next rocket will fly.
export function drawRocketWarn(ctx, y, t) {
  if (Math.floor(t / 5) % 2) return;
  const cy = y + 9;
  ctx.fillStyle = '#ff3b3b';
  ctx.beginPath(); ctx.moveTo(W - 44, cy); ctx.lineTo(W - 16, cy - 16); ctx.lineTo(W - 16, cy + 16); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
}

export function drawShield(ctx, b, t) {
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 0.3);
  ctx.fillStyle = '#7fc8ff';
  ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#e6f6ff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

// Flyer colours per world (spec §5.2): [body, wing] for birds and bats.
const FLYER_TINT = [
  ['#e8504a', '#a8322e'], ['#f08a3c', '#b35a1e'], ['#5a5f8f', '#2f3358'], ['#5f8a4a', '#3a5a2c'], ['#c9a050', '#8a6a2a'],
  ['#9fc6e0', '#5f8fae'], ['#3fa0b0', '#226a76'], ['#e0e0e0', '#9a9a9a'], ['#7a3a30', '#4a1e18'], ['#6a6a72', '#3a3a40'],
];

export function drawBird(ctx, b, t, world = 0) {
  const [body, wing] = FLYER_TINT[world] ?? FLYER_TINT[0];
  const flap = Math.sin(t * 0.5) * 10;
  const cx = b.x + b.w / 2; const cy = b.y + b.h / 2 + 4;
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 10, cy - 12 - flap); ctx.lineTo(cx + 14, cy); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(cx, cy, b.w / 2, b.h / 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb000';
  ctx.beginPath(); ctx.moveTo(b.x - 2, cy); ctx.lineTo(b.x + 6, cy - 4); ctx.lineTo(b.x + 6, cy + 4); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(b.x + 7, cy - 6, 3, 3);
}

export function drawBat(ctx, b, t, world = 0) {
  const [body, wing] = FLYER_TINT[world] ?? FLYER_TINT[0];
  const flap = Math.sin(t * 0.7) * 6;
  const cx = b.x + b.w / 2; const cy = b.y + b.h / 2;
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(b.x - 4, cy - 6 - flap); ctx.lineTo(b.x + 6, cy + 4); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(b.x + b.w + 4, cy - 6 - flap); ctx.lineTo(b.x + b.w - 6, cy + 4); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe14a'; ctx.fillRect(cx - 4, cy - 3, 2, 2); ctx.fillRect(cx + 2, cy - 3, 2, 2);
}

// A small mark on the ground where a swooper will dive.
export function drawDiveMark(ctx, x) {
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 10, GROUND_Y - 3); ctx.lineTo(x, GROUND_Y - 13); ctx.lineTo(x + 10, GROUND_Y - 3); ctx.stroke();
}

// Rock [fill, edge, glint] per world.
const ROCK_TINT = [
  ['#7d7468', '#4a443c', '#a39888'], ['#8a6a50', '#55402e', '#b89878'], ['#6a6a80', '#3a3a50', '#9a9ab0'], ['#6a7a5a', '#3a4a2e', '#96a886'], ['#a08a60', '#6a5a38', '#c8b488'],
  ['#8aa0b0', '#506878', '#c0d4e0'], ['#4a8a90', '#265a60', '#80b8be'], ['#b8b8b8', '#707070', '#e8e8e8'], ['#6a3a30', '#3a1a14', '#9a6a5e'], ['#58585e', '#2a2a2e', '#88888e'],
];

// A swooping hawk, wings spread.
export function drawSwooper(ctx, b, t, world = 0) {
  const [body, wing] = FLYER_TINT[world] ?? FLYER_TINT[0];
  const cx = b.x + b.w / 2; const cy = b.y + b.h / 2;
  const tilt = Math.sin(t * 0.2) * 3;
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(b.x - 6, cy - 6 + tilt); ctx.lineTo(cx, cy + 4); ctx.lineTo(b.x + b.w + 6, cy - 6 - tilt); ctx.lineTo(cx, cy - 2); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.arc(cx, cy + 10, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb000'; ctx.beginPath(); ctx.moveTo(cx - 3, cy + 15); ctx.lineTo(cx + 3, cy + 15); ctx.lineTo(cx, cy + 20); ctx.fill();
}

export function drawRock(ctx, b, world = 0) {
  const [fill, edge, glint] = ROCK_TINT[world] ?? ROCK_TINT[0];
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = glint; ctx.beginPath(); ctx.arc(b.x + b.w * 0.38, b.y + b.h * 0.35, 5, 0, Math.PI * 2); ctx.fill();
}

export function drawShadow(ctx, x) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 2, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawCapsule(ctx, b, t) {
  const y = b.y + Math.sin(t * 0.12) * 4;
  ctx.fillStyle = 'rgba(255,180,60,0.4)'; ctx.beginPath(); ctx.arc(b.x + b.w / 2, y + b.h / 2, b.w * 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347'; rr(ctx, b.x, y, b.w, b.h, 8); ctx.fill();
  ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5a2d00'; ctx.fillText('\u26A1', b.x + b.w / 2, y + b.h / 2 + 1);
}

export function drawParticles(ctx, list) {
  for (const p of list) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// ---------- world ----------
function cloud(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.arc(x + 26, y - 12, 28, 0, Math.PI * 2);
  ctx.arc(x + 56, y, 22, 0, Math.PI * 2);
  ctx.fill();
}

function hills(ctx, off, color, base, amp, freq) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 16) {
    const wx = x + off;
    ctx.lineTo(x, base - amp * (0.6 + 0.4 * Math.sin(wx * freq)) * (0.7 + 0.3 * Math.sin(wx * freq * 2.3 + 1)));
  }
  ctx.lineTo(W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

export function drawBackground(ctx, scrollX) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, '#6ec6f0');
  g.addColorStop(1, '#d8f1ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, GROUND_Y);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(820, 90, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const cOff = (scrollX * 0.15) % 1200;
  for (let i = -1; i < 2; i++) {
    const bx = i * 1200 - cOff;
    cloud(ctx, bx + 120, 90); cloud(ctx, bx + 520, 150); cloud(ctx, bx + 900, 70);
  }
  hills(ctx, scrollX * 0.3, '#8fd18a', 300, 70, 0.006);
  hills(ctx, scrollX * 0.5, '#5fb85a', 360, 50, 0.011);
}

export function drawGround(ctx, scrollX, gaps) {
  const holes = gaps
    .map((g) => [g.x - scrollX, g.x - scrollX + g.w])
    .filter(([a, b]) => b > 0 && a < W)
    .sort((p, q) => p[0] - q[0]);
  const spans = [];
  let x = 0;
  for (const [a, b] of holes) { if (a > x) spans.push([x, a]); x = Math.max(x, b); }
  if (x < W) spans.push([x, W]);
  const tile = 40;
  const off = ((scrollX % tile) + tile) % tile;
  for (const [a, b] of spans) {
    ctx.fillStyle = '#c8643b'; ctx.fillRect(a, GROUND_Y, b - a, H - GROUND_Y);
    ctx.fillStyle = '#6fbf4a'; ctx.fillRect(a, GROUND_Y, b - a, 8);
    ctx.fillStyle = '#9c4527';
    for (let row = 0; row < 3; row++) {
      const y = GROUND_Y + 8 + row * 24;
      ctx.fillRect(a, y, b - a, 2);
      const shift = row % 2 ? tile / 2 : 0;
      for (let tx = -off - tile + shift; tx < W + tile; tx += tile) if (tx > a && tx < b) ctx.fillRect(tx, y, 2, 24);
    }
  }
  for (const [a, b] of holes) {
    const left = Math.max(a, 0);
    const right = Math.min(b, W);
    const g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, '#24324a');
    g.addColorStop(1, '#0b1020');
    ctx.fillStyle = g;
    ctx.fillRect(left, GROUND_Y, right - left, H - GROUND_Y);
  }
}

// ---------- HUD and overlays ----------
function heart(ctx, x, y) {
  ctx.fillStyle = '#e53950';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 22);
  ctx.bezierCurveTo(x - 6, y + 10, x + 2, y - 4, x + 12, y + 6);
  ctx.bezierCurveTo(x + 22, y - 4, x + 30, y + 10, x + 12, y + 22);
  ctx.fill();
}

const POWER_COLORS = { magnet: '#e5484d', double: '#ffcc33', star: '#ffe14d', heart: '#ff5c8a' };
const POWER_GLYPH = { magnet: 'U', double: '2×', star: '★', heart: '♥' };

export function drawPowerup(ctx, x, y, kind, t) {
  const bob = Math.sin(t * 0.1) * 3;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(x, y + bob, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = POWER_COLORS[kind];
  ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 16px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b1b1b'; ctx.fillText(POWER_GLYPH[kind], x, y + bob + 1);
}

// Active power-up: its icon with a ring that empties as the timer runs out.
function powerIcon(ctx, x, y, kind, frac) {
  drawPowerup(ctx, x, y, kind, 0);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
}

export function drawSkyDoor(ctx, b, t) {
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 0.12);
  ctx.fillStyle = '#fff6a8';
  rr(ctx, b.x - 10, b.y - 10, b.w + 20, b.h + 20, 18); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#7b4bd6'; rr(ctx, b.x, b.y, b.w, b.h, [24, 24, 4, 4]); ctx.fill();
  ctx.fillStyle = '#b89cff'; rr(ctx, b.x + 6, b.y + 6, b.w - 12, b.h - 6, [18, 18, 2, 2]); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(b.x + b.w - 14, b.y + b.h / 2 + 4, 3, 0, Math.PI * 2); ctx.fill();
}

export function drawBonusSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  ['#ff7eb6', '#ffb86b', '#fff27a', '#8affc1', '#7ab8ff', '#b69cff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 0; i < 30; i++) ctx.fillRect((i * 97 + t * (0.5 + (i % 3) * 0.3)) % W, (i * 53) % (H - 100), 3, 3);
}

export function drawCloud(ctx, b) {
  ctx.fillStyle = '#ffffff';
  rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
  for (let x = b.x + 20; x < b.x + b.w - 10; x += 40) { ctx.beginPath(); ctx.arc(x, b.y + 2, 14, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(160,190,230,0.5)'; ctx.fillRect(b.x + 6, b.y + b.h - 4, b.w - 12, 4);
}

export function drawBonusTimer(ctx, frac) {
  const w = 240; const x = (W - w) / 2; const y = 22;
  label(ctx, 'BONUS!', W / 2, y - 6, 'center', 18, '#7b4bd6');
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, x, y + 18, w, 10, 5); ctx.fill();
  ctx.fillStyle = '#ffffff'; rr(ctx, x, y + 18, Math.max(6, w * Math.max(0, frac)), 10, 5); ctx.fill();
}

export function drawHud(ctx, { score, coins, lives, distanceM, level = 1, combo = null, powers = null }, weather = null) {
  label(ctx, `SCORE ${score}`, 20, 16);
  if (combo && combo.chain > 0) label(ctx, `COMBO ${combo.chain} ×${combo.mult}`, 230, 16, 'left', 22, '#7cff6b');
  if (powers) {
    let x = 34;
    for (const k of ['magnet', 'double', 'star']) {
      if (powers[k] > 0) { powerIcon(ctx, x, 132, k, powers[k] / POWERUP_FRAMES[k]); x += 46; }
    }
  }
  drawCoin(ctx, 32, 60, 0);
  label(ctx, `× ${coins}`, 48, 49);
  label(ctx, `LV ${level}`, 20, 82, 'left', 20, '#ffe08a');
  if (weather) weatherIcons(ctx, 84, 82, weather);
  label(ctx, `${Math.floor(distanceM)} m`, W - 20, 16, 'right');
  for (let i = 0; i < lives; i++) heart(ctx, W - 44 - i * 34, 52);
}

// Small weather icons beside the level number, each inside 24x24 from (x, y): a wind arrow as long
// as the wind is strong and pointing the way it blows, an eye with a slash for fog, a snowflake for ice.
function weatherIcons(ctx, x, y, { wind = 0, fog = false, ice = false }) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const chip = (cx, cy) => { ctx.fillStyle = 'rgba(20,10,30,0.55)'; rr(ctx, cx - 12, cy - 12, 24, 24, 6); ctx.fill(); };
  const cy = y + 12;
  let cx = x + 12;
  if (wind) {
    chip(cx, cy);
    const dir = Math.sign(wind);
    const len = 5 + 14 * Math.min(1, Math.abs(wind)); // 5..19 px, centred on the chip
    const x0 = cx - dir * len / 2; const x1 = cx + dir * len / 2;
    ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x1, cy);
    ctx.moveTo(x1 - dir * 5, cy - 5); ctx.lineTo(x1, cy); ctx.lineTo(x1 - dir * 5, cy + 5); ctx.stroke();
    cx += 30;
  }
  if (fog) {
    chip(cx, cy);
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 9, cy); ctx.quadraticCurveTo(cx, cy - 8, cx + 9, cy); ctx.quadraticCurveTo(cx, cy + 8, cx - 9, cy); ctx.stroke();
    ctx.fillStyle = '#dfe6ee'; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff8a8a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - 8, cy + 8); ctx.lineTo(cx + 8, cy - 8); ctx.stroke();
    cx += 30;
  }
  if (ice) {
    chip(cx, cy);
    ctx.strokeStyle = '#d6f1ff'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3; const dx = Math.cos(a) * 9; const dy = Math.sin(a) * 9;
      ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// The world past x (screen px) hidden by weather: fades in across VIS_EDGE px, then solid to the right edge.
const FOG_COLOURS = {
  'night-rain': [14, 20, 38], 'dark-clouds': [14, 20, 38], thunderstorm: [14, 20, 38],
  sandstorm: [214, 178, 112], 'ash-fall': [92, 80, 72],
};
export function drawFog(ctx, x, look) {
  if (!Number.isFinite(x) || x >= W) return;
  const [r, g, b] = FOG_COLOURS[look] || [226, 232, 238]; // heavy-fog, blizzard, stormy-sea, final-storm: pale grey-white
  const x0 = Math.max(0, x);
  ctx.save();
  if (x + VIS_EDGE > 0) {
    const g1 = ctx.createLinearGradient(x, 0, x + VIS_EDGE, 0);
    g1.addColorStop(0, `rgba(${r},${g},${b},0)`); g1.addColorStop(1, `rgba(${r},${g},${b},1)`);
    ctx.fillStyle = g1; ctx.fillRect(x0, 0, x + VIS_EDGE - x0, H);
  }
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  const sx = Math.max(0, x + VIS_EDGE);
  if (sx < W) ctx.fillRect(sx, 0, W - sx, H);
  ctx.restore();
}

// Pip's shield energy: a thin bar under his hearts, grey while it is locked out (spec §4.2).
export function drawEnergy(ctx, frac, locked) {
  const w = 100;
  const x = W - 20 - w;
  const y = 84;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, x, y, w, 8, 4); ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) { ctx.fillStyle = locked ? '#8a8f98' : '#7fc8ff'; rr(ctx, x, y, Math.max(6, w * f), 8, 4); ctx.fill(); }
  label(ctx, 'SHIELD', x - 8, y - 4, 'right', 12, locked ? '#b0b4ba' : '#cfeaff');
}

// A one-time help line, under the banner spot, that never blocks play.
export function drawTip(ctx, text) {
  ctx.font = 'bold 22px "Trebuchet MS", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(20,10,30,0.7)'; rr(ctx, W / 2 - tw / 2 - 16, 236, tw + 32, 40, 10); ctx.fill();
  label(ctx, text, W / 2, 245, 'center', 22, '#ffffff');
}

// Apple's life during a fight: starts full and drains from the right with every hit. Armour is a
// steel bar laid over it that shrinks first. gun ({ tier, name }): Pip's gun badge, left of the bar.
export function drawAppleLife(ctx, frac, { armour = null, phase = 0, gun = null } = {}) {
  const w = 300;
  const x = (W - w) / 2;
  const y = 18;
  label(ctx, 'Shoot Apple to drive him off!', W / 2, y - 2, 'center', 16, '#ffe08a');
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, x, y + 22, w, 14, 7); ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) {
    ctx.fillStyle = f > 0.5 ? '#2ecc40' : f > 0.25 ? '#ffd23f' : '#ff3b3b';
    rr(ctx, x, y + 22, Math.max(10, w * f), 14, 7); ctx.fill();
  }
  if (armour !== null && armour > 0) {
    ctx.fillStyle = '#a7afbb'; rr(ctx, x, y + 22, Math.max(10, w * Math.min(1, armour)), 14, 7); ctx.fill();
    ctx.fillStyle = '#6b7380';
    for (let rx = x + 12; rx < x + w * Math.min(1, armour) - 6; rx += 24) ctx.fillRect(rx, y + 27, 3, 3);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; rr(ctx, x, y + 22, w, 14, 7); ctx.stroke();
  label(ctx, phase ? `APPLE ${phase}/3` : 'APPLE', x + w + 10, y + 19, 'left', 16, '#ff8a8a');
  if (gun) { // tier name over four pips
    const bx = x - 14;
    label(ctx, gun.name.toUpperCase(), bx, y + 10, 'right', 15, GUN_LIGHT[gun.tier]);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < gun.tier ? '#ffd23f' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(bx - 52 + i * 15, y + 34, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawBanner(ctx, text, t) {
  const scale = 1 + 0.04 * Math.sin(t * 0.2);
  ctx.save();
  ctx.translate(W / 2, 170);
  ctx.scale(scale, scale);
  ctx.font = 'bold 40px "Trebuchet MS", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(20,10,30,0.75)'; rr(ctx, -tw / 2 - 24, -34, tw + 48, 68, 14); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 2);
  ctx.restore();
}

// "LEVEL n" celebration: pops in, holds, fades out over its last 30 frames. Never blocks play.
export function drawLevelPop(ctx, n, name, t, label2 = '') {
  const fade = t > 120 ? (150 - t) / 30 : 1;
  const pop = t < 12 ? 0.6 + 0.4 * (t / 12) : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  ctx.translate(W / 2, 200);
  ctx.scale(pop, pop);
  const extra = label2 ? 30 : 0; // a second line for the weather
  ctx.fillStyle = 'rgba(20,10,30,0.7)'; rr(ctx, -230, -60, 460, 120 + extra, 18); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f'; ctx.fillText(`LEVEL ${n}`, 0, -14);
  ctx.font = 'bold 24px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff'; ctx.fillText(name, 0, 34);
  if (label2) { ctx.font = 'bold 18px "Trebuchet MS", system-ui, sans-serif'; ctx.fillStyle = '#bfe6ff'; ctx.fillText(label2, 0, 68); }
  ctx.restore();
}

export function drawSpeech(ctx, x, y, text) {
  ctx.font = 'bold 20px "Trebuchet MS", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = '#ffffff';
  rr(ctx, x, y - 40, tw + 24, 36, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 14, y - 5); ctx.lineTo(x + 22, y + 8); ctx.lineTo(x + 28, y - 5); ctx.fill();
  ctx.fillStyle = '#c62828'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 12, y - 22);
}

export function drawHint(ctx, text) {
  label(ctx, text, W / 2, H - 34, 'center', 16);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, W, H);
  label(ctx, 'PAUSED', W / 2, H / 2 - 40, 'center', 48);
  label(ctx, 'Press P (or tap ❚❚) to continue', W / 2, H / 2 + 20, 'center', 20);
}
