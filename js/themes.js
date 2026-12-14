// The 10 world backdrops, the ground each one paints, and the crossfade between two worlds.
import { W, H, GROUND_Y } from './constants.js';
import { WORLDS, levelSpec } from './levels.js';
import { WEATHER } from './weather.js';

// Stable pseudo-random 0..1 for index i: the same tile always looks the same as it scrolls by.
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function sky(ctx, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, GROUND_Y);
}

function disc(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function poly(ctx, color, pts) {
  ctx.fillStyle = color;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.arc(x + 26, y - 12, 28, 0, Math.PI * 2);
  ctx.arc(x + 56, y, 22, 0, Math.PI * 2);
  ctx.fill();
}

function clouds(ctx, off, color) {
  ctx.fillStyle = color;
  const o = off % 1200;
  for (let i = -1; i < 2; i++) {
    const b = i * 1200 - o;
    cloud(ctx, b + 120, 90); cloud(ctx, b + 520, 150); cloud(ctx, b + 900, 70);
  }
}

function ridge(ctx, off, color, base, amp, freq) {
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

// Calls draw(screenX, k) for every repeating tile of width `span`; k identifies the tile.
function tiles(off, span, draw) {
  for (let k = Math.floor(off / span) - 1; k * span - off < W + span; k++) draw(k * span - off, k);
}

function meadow(ctx, sx) {
  sky(ctx, '#6ec6f0', '#d8f1ff');
  disc(ctx, 820, 90, 38, '#fff3b0');
  clouds(ctx, sx * 0.15, 'rgba(255,255,255,0.9)');
  ridge(ctx, sx * 0.3, '#9ed98a', GROUND_Y - 40, 90, 0.004);
  ridge(ctx, sx * 0.5, '#7cc46a', GROUND_Y - 10, 60, 0.007);
}

function sunset(ctx, sx) {
  sky(ctx, '#ff7a59', '#ffd6a5');
  disc(ctx, 700, GROUND_Y - 70, 70, '#ffef9a');
  clouds(ctx, sx * 0.15, 'rgba(255,180,160,0.75)');
  ridge(ctx, sx * 0.3, '#8a4a6a', GROUND_Y - 50, 100, 0.004);
  ridge(ctx, sx * 0.5, '#5a2e4a', GROUND_Y - 10, 70, 0.006);
}

function night(ctx, sx, t) {
  sky(ctx, '#0b1030', '#2a3a6a');
  const base = ctx.globalAlpha; // keep any crossfade alpha set by the caller
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = base * (0.5 + 0.5 * Math.sin(t * 0.05 + i));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rnd(i) * W, rnd(i + 99) * 260, 2, 2);
  }
  ctx.globalAlpha = base;
  disc(ctx, 800, 90, 32, '#f4f1d0');
  disc(ctx, 814, 80, 28, '#111a42');
  tiles(sx * 0.35, 140, (x, k) => {
    const h = 90 + rnd(k) * 120;
    ctx.fillStyle = '#1a2140';
    ctx.fillRect(x, GROUND_Y - h, 120, h);
    ctx.fillStyle = '#ffd86b';
    for (let r = 0; r < Math.floor(h / 30); r++) {
      for (let c = 0; c < 4; c++) if (rnd(k * 31 + r * 7 + c) > 0.45) ctx.fillRect(x + 12 + c * 26, GROUND_Y - h + 14 + r * 30, 10, 12);
    }
  });
}

function forest(ctx, sx, t) {
  sky(ctx, '#1b2a3a', '#46655f');
  tiles(sx * 0.25, 90, (x) => {
    ctx.fillStyle = '#22332f'; ctx.fillRect(x + 40, GROUND_Y - 260, 14, 260);
    disc(ctx, x + 47, GROUND_Y - 260, 46, '#253d36');
  });
  tiles(sx * 0.45, 160, (x, k) => {
    const h = 300 + rnd(k) * 80;
    ctx.fillStyle = '#16241f'; ctx.fillRect(x + 70, GROUND_Y - h, 22, h);
    disc(ctx, x + 81, GROUND_Y - h, 60, '#1a2d26');
  });
  for (let j = 0; j < 3; j++) {
    ctx.fillStyle = 'rgba(220,235,230,0.12)';
    ctx.fillRect(0, GROUND_Y - 60 - j * 70 + Math.sin(t * 0.01 + j) * 6, W, 26);
  }
  for (let i = 0; i < 18; i++) {
    if (Math.sin(t * 0.1 + i * 2) > 0.3) disc(ctx, rnd(i) * W, 200 + rnd(i + 5) * 220, 2.5, '#fff27a');
  }
}

function desert(ctx, sx) {
  sky(ctx, '#ffc46b', '#ffeec4');
  disc(ctx, 760, 100, 46, '#fff6d0');
  tiles(sx * 0.25, 380, (x, k) => {
    const h = 80 + rnd(k) * 70;
    const w = 160 + rnd(k + 3) * 80;
    poly(ctx, '#c4683f', [[x, GROUND_Y], [x + 20, GROUND_Y - h], [x + w - 20, GROUND_Y - h], [x + w, GROUND_Y]]);
  });
  ridge(ctx, sx * 0.5, '#e8b86a', GROUND_Y - 5, 40, 0.006);
  tiles(sx * 0.6, 300, (x, k) => {
    if (rnd(k) < 0.5) return;
    ctx.fillStyle = '#4f8a3c';
    ctx.fillRect(x + 20, GROUND_Y - 70, 12, 70);
    ctx.fillRect(x + 6, GROUND_Y - 50, 8, 26); ctx.fillRect(x + 6, GROUND_Y - 30, 18, 6);
    ctx.fillRect(x + 38, GROUND_Y - 58, 8, 30); ctx.fillRect(x + 30, GROUND_Y - 34, 16, 6);
  });
}

function snow(ctx, sx, t) {
  sky(ctx, '#9fc3e6', '#eef5ff');
  tiles(sx * 0.2, 420, (x, k) => {
    const h = 180 + rnd(k) * 100;
    poly(ctx, '#7f9cc0', [[x, GROUND_Y], [x + 210, GROUND_Y - h], [x + 420, GROUND_Y]]);
    poly(ctx, '#ffffff', [[x + 210, GROUND_Y - h], [x + 158, GROUND_Y - h * 0.75], [x + 262, GROUND_Y - h * 0.75]]);
  });
  ridge(ctx, sx * 0.45, '#dfe9f5', GROUND_Y - 10, 50, 0.006);
  for (let i = 0; i < 70; i++) {
    const x = ((rnd(i) * W + Math.sin(t * 0.02 + i) * 20) % W + W) % W;
    const y = (rnd(i + 3) * H + t * (1 + rnd(i + 7) * 1.5)) % H;
    disc(ctx, x, y, 2, 'rgba(255,255,255,0.9)');
  }
}

function river(ctx, sx, t) {
  sky(ctx, '#8fd3ff', '#e6f8ff');
  clouds(ctx, sx * 0.15, 'rgba(255,255,255,0.9)');
  tiles(sx * 0.2, 900, (x) => {
    ctx.fillStyle = '#6b7f5a'; ctx.fillRect(x + 300, GROUND_Y - 220, 160, 220);
    ctx.fillStyle = '#d9f2ff'; ctx.fillRect(x + 350, GROUND_Y - 220, 50, 200);
    ctx.fillStyle = '#ffffff';
    for (let j = 0; j < 5; j++) ctx.fillRect(x + 352 + j * 10, GROUND_Y - 220 + ((t * 3 + j * 40) % 190), 4, 18);
  });
  ctx.fillStyle = '#4aa8d8'; ctx.fillRect(0, GROUND_Y - 40, W, 40);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let x = -((t * 0.8) % 60); x < W; x += 60) ctx.fillRect(x, GROUND_Y - 26, 24, 2);
  tiles(sx * 0.6, 70, (x, k) => {
    ctx.fillStyle = '#5f9a3c';
    for (let j = 0; j < 3; j++) ctx.fillRect(x + j * 6, GROUND_Y - 30 - rnd(k + j) * 20, 3, 40);
  });
}

function docks(ctx, sx, t) {
  sky(ctx, '#7fc8f8', '#d4f0ff');
  ctx.fillStyle = '#2f86c6'; ctx.fillRect(0, GROUND_Y - 110, W, 110);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let r = 0; r < 4; r++) for (let x = -((t * (0.5 + r * 0.2) + r * 37) % 90); x < W; x += 90) ctx.fillRect(x, GROUND_Y - 100 + r * 24, 30, 2);
  tiles(sx * 0.15, 1400, (x) => {
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(x + 600, GROUND_Y - 260, 40, 150);
    ctx.fillStyle = '#d63b3b'; for (let j = 0; j < 3; j++) ctx.fillRect(x + 600, GROUND_Y - 240 + j * 45, 40, 14);
    ctx.fillStyle = '#333'; ctx.fillRect(x + 596, GROUND_Y - 276, 48, 16);
    if (t % 120 < 60) disc(ctx, x + 620, GROUND_Y - 268, 14, 'rgba(255,240,150,0.9)');
  });
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const gx = ((rnd(i) * W - t * 0.8 * (1 + rnd(i))) % W + W) % W;
    const gy = 80 + rnd(i + 4) * 120;
    ctx.beginPath(); ctx.moveTo(gx - 8, gy - 4); ctx.lineTo(gx, gy); ctx.lineTo(gx + 8, gy - 4); ctx.stroke();
  }
  tiles(sx * 0.5, 120, (x) => { ctx.fillStyle = '#6a4a2e'; ctx.fillRect(x, GROUND_Y - 40, 8, 40); });
}

function volcano(ctx, sx, t) {
  sky(ctx, '#2a0a0a', '#a8401c');
  tiles(sx * 0.15, 1100, (x) => {
    poly(ctx, '#3a1d1d', [[x + 200, GROUND_Y], [x + 480, GROUND_Y - 260], [x + 560, GROUND_Y - 260], [x + 840, GROUND_Y]]);
    ctx.fillStyle = '#ff6a1a'; ctx.fillRect(x + 480, GROUND_Y - 264, 80, 6);
    for (let j = 0; j < 4; j++) {
      const rise = (t * 0.6 + j * 60) % 240;
      disc(ctx, x + 520 + Math.sin(rise * 0.05 + j) * 20, GROUND_Y - 280 - rise, 18 + rise * 0.1, `rgba(60,50,50,${0.5 - rise / 600})`);
    }
  });
  ridge(ctx, sx * 0.45, '#2a1414', GROUND_Y - 10, 60, 0.006);
  for (let i = 0; i < 40; i++) {
    const y = (rnd(i + 3) * H + t * (0.4 + rnd(i) * 0.6)) % H;
    disc(ctx, rnd(i) * W, y, 1.5, 'rgba(180,170,170,0.7)');
  }
}

function fortress(ctx, sx, t) {
  sky(ctx, '#120818', '#3b1f4a');
  tiles(sx * 0.2, 700, (x, k) => {
    ctx.fillStyle = '#1c1024';
    ctx.fillRect(x + 100, GROUND_Y - 150, 400, 150);
    ctx.fillRect(x + 80, GROUND_Y - 240, 70, 240);
    ctx.fillRect(x + 450, GROUND_Y - 240, 70, 240);
    for (let j = 0; j < 9; j++) ctx.fillRect(x + 100 + j * 46, GROUND_Y - 166, 26, 16);
    ctx.fillStyle = '#ff9a3a';
    for (let j = 0; j < 6; j++) if (rnd(k * 13 + j) > 0.4) ctx.fillRect(x + 140 + j * 56, GROUND_Y - 110, 12, 18);
  });
  ctx.fillStyle = 'rgba(255,90,30,0.25)'; ctx.fillRect(0, GROUND_Y - 30, W, 30);
  if (t % 300 < 6) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 0, W, GROUND_Y);
    ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(600, 0); ctx.lineTo(570, 80); ctx.lineTo(610, 120); ctx.lineTo(560, 220); ctx.stroke();
  }
}

const BACKS = { meadow, sunset, night, forest, desert, snow, river, docks, volcano, fortress };
const GROUNDS = {
  meadow: { top: '#6fbf4a', body: '#c8643b', line: '#9c4527' },
  sunset: { top: '#e0a14a', body: '#b5552b', line: '#8a3a1e' },
  night: { top: '#4a5a7a', body: '#3a3f55', line: '#2a2e40' },
  forest: { top: '#3f7a3a', body: '#5a3d2b', line: '#3d2a1e' },
  desert: { top: '#f2cf7a', body: '#d9a35a', line: '#b07a3a' },
  snow: { top: '#ffffff', body: '#a9c3d9', line: '#85a3bd' },
  river: { top: '#6fbf4a', body: '#8a6a4a', line: '#6a4a2e' },
  docks: { top: '#c9a46a', body: '#8a6a44', line: '#6a4e30' },
  volcano: { top: '#5a4a4a', body: '#3a2e2e', line: '#2a2020' },
  fortress: { top: '#6a6a7a', body: '#4a4a5a', line: '#33333f' },
};
const STONE = { top: '#9a9aa6', body: '#6a6a78', line: '#4a4a55' }; // bridges and rock shelves in fights
const LIQUID_WORLDS = new Set(['river', 'docks', 'volcano', 'fortress']);

export const THEMES = WORLDS.map(({ id }) => ({ id, ground: GROUNDS[id], back: BACKS[id] }));

export function drawBackdrop(ctx, i, scrollX, t) {
  THEMES[i].back(ctx, scrollX, t);
}

// --- Per-level looks (2026-12-14 levels-and-weather spec §4): sky overlay, sun/moon/stars, tint, particles.
// Everything is a pure function of (look, scrollX, t, wind): no per-frame state, so it is testable.
// sky: [top, bottom] rgba overlay over the world's own sky; tint: [r, g, b, a] over the whole backdrop;
// sun: [x, y, r, colour]; moon: [x, y, r]; particles: a kind drawn by PARTICLE; density: how many (<= 120);
// rainbow: one arc; lamps / neon / torches: scrolling street lamps, neon puddle glints, wall torches.
export const LOOKS = {
  'spring-morning': { sky: ['rgba(255,196,150,0.55)', 'rgba(255,238,214,0.40)'], tint: [255, 214, 170, 0.10], sun: [190, 300, 46, 'rgba(255,236,170,0.95)'], particles: 'butterflies', density: 8 },
  'breezy-afternoon': { sky: ['rgba(40,130,235,0.62)', 'rgba(170,220,255,0.40)'], tint: null, sun: [760, 70, 40, 'rgba(255,250,200,0.95)'], particles: 'petals', density: 26 },
  'golden-evening': { sky: ['rgba(255,170,40,0.55)', 'rgba(255,225,130,0.45)'], tint: [255, 190, 80, 0.20], sun: [640, 330, 64, 'rgba(255,240,170,0.9)'], particles: null, density: 0 },
  'gusty-dusk': { sky: ['rgba(60,30,110,0.78)', 'rgba(190,80,120,0.55)'], tint: [90, 40, 120, 0.22], stars: 24, particles: 'leaves', density: 22 },
  'starry-night': { sky: ['rgba(4,8,40,0.78)', 'rgba(20,30,90,0.55)'], tint: [10, 20, 80, 0.15], stars: 30, lamps: true, particles: null, density: 0 },
  'night-rain': { sky: ['rgba(30,40,55,0.88)', 'rgba(60,75,95,0.78)'], tint: [40, 60, 80, 0.30], neon: true, particles: 'rain', density: 70 },
  'morning-mist': { sky: ['rgba(235,240,245,0.62)', 'rgba(250,250,250,0.55)'], tint: [255, 255, 255, 0.28], sun: [820, 120, 36, 'rgba(255,255,230,0.55)'], particles: 'sunbeams', density: 5 },
  'heavy-fog': { sky: ['rgba(120,128,138,0.85)', 'rgba(150,156,164,0.80)'], tint: [150, 156, 164, 0.42], particles: 'fireflies', density: 22 },
  'blazing-noon': { sky: ['rgba(255,225,120,0.50)', 'rgba(255,250,215,0.55)'], tint: [255, 200, 70, 0.14], sun: [480, 56, 64, 'rgba(255,255,225,0.98)'], particles: 'heat', density: 6 },
  'sandstorm': { sky: ['rgba(190,120,50,0.82)', 'rgba(220,160,80,0.78)'], tint: [200, 130, 60, 0.34], particles: 'dust', density: 90 },
  'snowfall': { sky: ['rgba(205,222,240,0.70)', 'rgba(240,246,252,0.55)'], tint: [220,235,255, 0.14], particles: 'snow', density: 60 },
  'blizzard': { sky: ['rgba(140,160,185,0.88)', 'rgba(200,214,228,0.80)'], tint: [215, 228, 245, 0.40], particles: 'blizzard-snow', density: 100 },
  'drizzle': { sky: ['rgba(110,130,125,0.72)', 'rgba(170,185,180,0.55)'], tint: [120, 140, 135, 0.20], particles: 'rain', density: 34, rainbow: true },
  'thunderstorm': { sky: ['rgba(15,20,32,0.90)', 'rgba(45,55,72,0.84)'], tint: [30, 38, 56, 0.40], particles: 'rain', density: 110 },
  'sea-breeze': { sky: ['rgba(60,190,230,0.58)', 'rgba(200,245,250,0.45)'], tint: null, sun: [150, 80, 40, 'rgba(255,252,210,0.95)'], particles: 'gulls', density: 5 },
  'stormy-sea': { sky: ['rgba(25,50,64,0.88)', 'rgba(70,98,110,0.80)'], tint: [30, 60, 76, 0.36], particles: 'spray', density: 70 },
  'ash-fall': { sky: ['rgba(80,70,68,0.80)', 'rgba(130,118,112,0.70)'], tint: [96, 84, 80, 0.30], particles: 'ash', density: 60 },
  'ember-storm': { sky: ['rgba(100,18,6,0.88)', 'rgba(230,90,20,0.70)'], tint: [200, 50, 10, 0.30], particles: 'embers', density: 80 },
  'dark-clouds': { sky: ['rgba(48,40,70,0.84)', 'rgba(90,82,112,0.72)'], tint: [60, 52, 84, 0.34], torches: true, particles: null, density: 0 },
  'final-storm': { sky: ['rgba(10,4,20,0.92)', 'rgba(90,20,40,0.82)'], tint: [50, 10, 40, 0.42], particles: 'rain', density: 120 },
};

// Fixed 0..1 hashes per particle slot, built once so drawing allocates nothing.
const SLOTS = 130;
const HASH = new Float32Array(SLOTS * 4);
for (let i = 0; i < SLOTS; i++) for (let k = 0; k < 4; k++) HASH[i * 4 + k] = rnd(i * 4 + k + 1);
const mod = (a, m) => ((a % m) + m) % m;
const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${a})`;

function skyOverlay(ctx, [top, bottom]) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND_Y);
}

const SCENERY_STRIDE = 360;
// Scenery that scrolls with the world (parallax 0.6): fn(x, k) for each tile on screen.
function scenery(sx, fn) {
  const off = sx * 0.6;
  for (let k = Math.floor(off / SCENERY_STRIDE) - 1; k * SCENERY_STRIDE - off < W + SCENERY_STRIDE; k++) fn(k * SCENERY_STRIDE - off + 60 + rnd(k) * 120, k);
}

function lamps(ctx, sx) {
  scenery(sx, (x) => {
    ctx.fillStyle = 'rgba(255,214,120,0.10)'; ctx.beginPath(); ctx.arc(x, GROUND_Y - 120, 70, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,120,0.16)'; ctx.beginPath(); ctx.arc(x, GROUND_Y - 120, 36, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#20263f'; ctx.fillRect(x - 2, GROUND_Y - 120, 4, 120); ctx.fillRect(x - 8, GROUND_Y - 128, 16, 6);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 6, GROUND_Y - 122, 12, 6);
  });
}

function torches(ctx, sx, t) {
  scenery(sx, (x, k) => {
    const y = GROUND_Y - 150, fl = Math.sin(t * 0.25 + k * 3) * 0.5 + Math.sin(t * 0.11 + k) * 0.5;
    ctx.fillStyle = 'rgba(255,150,50,0.12)'; ctx.beginPath(); ctx.arc(x, y - 10, 80 + fl * 6, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,150,50,0.18)'; ctx.beginPath(); ctx.arc(x, y - 10, 40 + fl * 4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#3a2e2a'; ctx.fillRect(x - 3, y, 6, 30); ctx.fillRect(x - 7, y - 2, 14, 5);
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.ellipse(x, y - 12, 7, 13 + fl * 3, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffe07a'; ctx.beginPath(); ctx.ellipse(x, y - 8, 3.5, 7 + fl * 2, 0, 0, 6.2832); ctx.fill();
  });
}

// Neon glints lying on wet ground: flat glowing ellipses plus a short shimmering streak above each.
function neon(ctx, sx, t) {
  const off = sx;
  for (let k = Math.floor(off / 240) - 1; k * 240 - off < W + 240; k++) {
    const x = k * 240 - off + rnd(k + 7) * 120, pink = rnd(k + 3) > 0.5;
    ctx.fillStyle = pink ? 'rgba(255,70,190,0.55)' : 'rgba(60,230,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 3, 34 + rnd(k) * 20, 3.5, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = pink ? 'rgba(255,70,190,0.25)' : 'rgba(60,230,255,0.25)';
    const w = 3 + Math.sin(t * 0.1 + k * 2) * 1.5;
    ctx.fillRect(x - w, GROUND_Y - 22, w * 2, 18);
  }
}

// Lightning wash over the sky: f is flash frames left (1..8). Kept well under full white.
export function drawFlash(ctx, f) {
  ctx.fillStyle = `rgba(235,240,255,${(0.14 + 0.2 * Math.min(1, f / 8)).toFixed(2)})`;
  ctx.fillRect(0, 0, W, GROUND_Y);
}

function rainbowArc(ctx) {
  const cols = ['#ff5a5a', '#ffa64d', '#ffe45a', '#6fd86f', '#58b4ff', '#8a7cff'];
  ctx.save(); ctx.globalAlpha = 0.22; ctx.lineWidth = 9;
  cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(520, GROUND_Y + 20, 360 - i * 9, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); });
  ctx.restore();
}

// Each painter batches its kind into one path (or a few fills) to stay cheap on phones.
const PARTICLE = {
  rain(ctx, n, sx, t, wind) {
    ctx.strokeStyle = 'rgba(205,222,255,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
    const slant = 5 + wind * 7;
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const sp = 13 + c * 6;
      const y = mod(b * GROUND_Y + t * sp, GROUND_Y);
      const x = mod(a * (W + 80) - t * 2 - sx * 0.3, W + 80) - 40 - wind * y * 0.25;
      ctx.moveTo(x, y); ctx.lineTo(x - slant, y + 15);
    }
    ctx.stroke();
  },
  snow(ctx, n, sx, t, wind, fast) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const sp = fast ? 3.4 + c * 2 : 0.9 + c * 0.9;
      const prog = mod(b * GROUND_Y + t * sp, GROUND_Y) / GROUND_Y;
      const x = mod(a * W + Math.sin(t * 0.03 + a * 40) * (fast ? 6 : 16) + wind * 70 * prog - (fast ? t * 3 : 0) - sx * (0.2 + c * 0.2), W);
      const r = fast ? 1.8 + c * 1.4 : 1.6 + c * 2.2;
      ctx.moveTo(x + r, prog * GROUND_Y); ctx.arc(x, prog * GROUND_Y, r, 0, 6.2832);
    }
    ctx.fill();
  },
  dust(ctx, n, sx, t, wind) {
    const storm = n > 40;
    ctx.fillStyle = storm ? 'rgba(235,190,120,0.55)' : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const sp = storm ? 6 + c * 5 : 0.4 + c * 0.5;
      const x = mod(a * W - t * sp - sx * (0.3 + c * 0.3) + wind * 20, W);
      const y = b * (GROUND_Y - 10) + Math.sin(t * 0.04 + a * 30) * (storm ? 5 : 10);
      const w = storm ? 5 + c * 9 : 3 + c * 4;
      ctx.rect(x, y, w, storm ? 1.6 : 3);
    }
    ctx.fill();
  },
  ash(ctx, n, sx, t, wind) {
    ctx.fillStyle = 'rgba(205,200,196,0.7)'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const prog = mod(b * GROUND_Y + t * (0.8 + c * 0.9), GROUND_Y) / GROUND_Y;
      const x = mod(a * W + Math.sin(t * 0.025 + a * 50) * 22 + wind * 60 * prog - sx * 0.3, W);
      ctx.rect(x, prog * GROUND_Y, 3 + c * 3, 2 + c * 2);
    }
    ctx.fill();
  },
  embers(ctx, n, sx, t, wind) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? 'rgba(255,240,150,0.95)' : 'rgba(255,110,30,0.8)';
      ctx.beginPath();
      for (let i = pass; i < n; i += 2) {
        const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
        const prog = mod(b * GROUND_Y + t * (1.1 + c * 1.6), GROUND_Y) / GROUND_Y; // 0 at the ground, 1 at the top
        const x = mod(a * W + Math.sin(t * 0.05 + a * 60) * 14 + wind * 80 * prog - sx * 0.35, W);
        const y = GROUND_Y - prog * GROUND_Y;
        const r = pass ? 1.4 : 2.4 + c * 1.4;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
      }
      ctx.fill();
    }
  },
  fireflies(ctx, n, sx, t) {
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const blink = Math.max(0, Math.sin(t * 0.06 + c * 40));
      if (blink < 0.15) continue;
      const x = mod(a * W + Math.sin(t * 0.02 + b * 30) * 24 - sx * 0.35, W);
      const y = 220 + b * (GROUND_Y - 260) + Math.cos(t * 0.017 + a * 30) * 14;
      ctx.fillStyle = rgba(214, 255, 110, (blink * 0.35).toFixed(2)); ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillStyle = rgba(250, 255, 180, blink.toFixed(2)); ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  },
  gulls(ctx, n, sx, t) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const x = mod(a * (W + 200) + t * (0.8 + c) - sx * 0.2, W + 200) - 100;
      const y = 50 + b * 150 + Math.sin(t * 0.03 + a * 20) * 8;
      const flap = Math.sin(t * 0.14 + c * 9) * 4;
      ctx.moveTo(x - 9, y - 3 + flap); ctx.lineTo(x, y + 3); ctx.lineTo(x + 9, y - 3 + flap);
    }
    ctx.stroke();
  },
  spray(ctx, n, sx, t, wind) {
    ctx.fillStyle = 'rgba(235,248,255,0.7)'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const prog = mod(b + t * (0.012 + c * 0.012), 1);
      const x = mod(a * W - t * (2 + c * 3) + wind * 90 * prog - sx * 0.4, W);
      const y = GROUND_Y - 10 - Math.sin(prog * Math.PI) * (50 + c * 150);
      const r = 1.4 + c * 1.8;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
    }
    ctx.fill();
  },
  sunbeams(ctx, n, sx, t) {
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], c = HASH[i * 4 + 2];
      const x = mod(a * (W + 300) - sx * 0.12, W + 300) - 150;
      const w = 40 + c * 50, sway = Math.sin(t * 0.01 + i * 2) * 14;
      ctx.fillStyle = rgba(255, 238, 160, (0.10 + 0.06 * Math.sin(t * 0.02 + i)).toFixed(3));
      ctx.beginPath(); ctx.moveTo(x + sway, 0); ctx.lineTo(x + w + sway, 0); ctx.lineTo(x + w - 190, GROUND_Y); ctx.lineTo(x - 190, GROUND_Y); ctx.closePath(); ctx.fill();
    }
  },
  heat(ctx, n, sx, t) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const y = GROUND_Y - 14 - i * 16;
      ctx.moveTo(0, y);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.05 + t * 0.08 + i * 1.7 + sx * 0.01) * 3);
    }
    ctx.stroke();
  },
  butterflies(ctx, n, sx, t) {
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const x = mod(a * W + t * (0.5 + c * 0.5) + Math.sin(t * 0.03 + b * 20) * 30 - sx * 0.4, W);
      const y = 250 + b * 160 + Math.sin(t * 0.045 + a * 20) * 22;
      const flap = 1 + Math.sin(t * 0.3 + c * 20) * 0.7;
      ctx.fillStyle = ['#ff9ec4', '#ffd75e', '#9ed0ff', '#ffffff'][i % 4];
      ctx.fillRect(x - 5, y - 3 * flap, 4, 6 * flap); ctx.fillRect(x + 1, y - 3 * flap, 4, 6 * flap);
      ctx.fillStyle = '#4a3a3a'; ctx.fillRect(x - 0.5, y - 3, 1.5, 6);
    }
  },
  petals(ctx, n, sx, t, wind) {
    ctx.fillStyle = 'rgba(255,190,214,0.9)'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
      const prog = mod(b * GROUND_Y + t * (0.7 + c * 0.8), GROUND_Y) / GROUND_Y;
      const x = mod(a * W + Math.sin(t * 0.03 + a * 40) * 18 + wind * 130 * prog + t * 0.6 - sx * 0.3, W);
      const y = prog * GROUND_Y;
      ctx.moveTo(x + 4, y); ctx.ellipse(x, y, 4, 2.2, a * 6, 0, 6.2832);
    }
    ctx.fill();
  },
  leaves(ctx, n, sx, t, wind) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? 'rgba(190,110,40,0.9)' : 'rgba(150,150,60,0.9)'; ctx.beginPath();
      for (let i = pass; i < n; i += 2) {
        const a = HASH[i * 4], b = HASH[i * 4 + 1], c = HASH[i * 4 + 2];
        const prog = mod(b * GROUND_Y + t * (1.0 + c * 1.1), GROUND_Y) / GROUND_Y;
        const x = mod(a * W + Math.sin(t * 0.05 + a * 40) * 26 + wind * 150 * prog + t * 1.2 - sx * 0.3, W);
        const y = prog * GROUND_Y;
        ctx.moveTo(x + 5, y); ctx.ellipse(x, y, 5, 2.6, t * 0.04 + a * 6, 0, 6.2832);
      }
      ctx.fill();
    }
  },
};
const KIND = { 'blizzard-snow': (ctx, n, sx, t, wind) => PARTICLE.snow(ctx, n, sx, t, wind, true) };

// Paints one look over the already-drawn world backdrop (in this order): sky overlay, sun/moon/stars,
// tint, then weather particles. wind is the current gust (px/frame); it leans the particles.
export function drawLook(ctx, look, scrollX, t, wind = 0) {
  if (look.sky) skyOverlay(ctx, look.sky);
  if (look.sun) { const [x, y, r, c] = look.sun; disc(ctx, x, y, r, c); }
  if (look.moon) { const [x, y, r] = look.moon; disc(ctx, x, y, r, '#f4f0d8'); disc(ctx, x + r * 0.4, y - r * 0.2, r * 0.9, 'rgba(10,16,60,0.75)'); }
  if (look.stars) {
    for (let i = 0; i < look.stars; i++) {
      const tw = 0.55 + 0.45 * Math.sin(t * 0.05 + i * 1.9);
      ctx.fillStyle = rgba(255, 255, 235, tw.toFixed(2));
      const x = mod(HASH[i * 4] * W - scrollX * 0.02, W), y = HASH[i * 4 + 1] * (GROUND_Y - 120);
      ctx.fillRect(x, y, 2, 2);
    }
  }
  if (look.tint) { const [r, g, b, a] = look.tint; ctx.fillStyle = rgba(r, g, b, a); ctx.fillRect(0, 0, W, H); }
  if (look.rainbow) rainbowArc(ctx);
  if (look.lamps) lamps(ctx, scrollX);
  if (look.torches) torches(ctx, scrollX, t);
  if (look.neon) neon(ctx, scrollX, t);
  if (look.particles) (KIND[look.particles] || PARTICLE[look.particles])(ctx, Math.min(look.density, SLOTS), scrollX, t, wind);
}

// Level n's world backdrop with that level's look on top.
export function drawLevelBackdrop(ctx, n, scrollX, t, wind = 0) {
  drawBackdrop(ctx, levelSpec(n).world, scrollX, t);
  drawLook(ctx, LOOKS[WEATHER[n - 1].look], scrollX, t, wind);
}

// One reusable layer, so the incoming look fades in as a whole (a plain globalAlpha would fade each
// sky overlay and tint separately, which doesn't land between the two looks).
let layer = null;
function fadeLayer() {
  if (layer === null) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    layer = c.getContext('2d');
  }
  return layer;
}

// from/to are level numbers; f runs 0 → 1 across the fade. from === null means no fade.
export function drawScene(ctx, from, to, f, scrollX, t, wind = 0) {
  if (from === null || from === to || f >= 1) { drawLevelBackdrop(ctx, to, scrollX, t, wind); return; }
  drawLevelBackdrop(ctx, from, scrollX, t, wind);
  const top = fadeLayer();
  ctx.save();
  ctx.globalAlpha = Math.max(0, f);
  if (top) { top.clearRect(0, 0, W, H); drawLevelBackdrop(top, to, scrollX, t, wind); ctx.drawImage(top.canvas, 0, 0); } else drawLevelBackdrop(ctx, to, scrollX, t, wind);
  ctx.restore();
}

function groundSpans(holes) {
  const spans = [];
  let x = 0;
  for (const [a, b] of holes) { if (a > x) spans.push([x, a]); x = Math.max(x, b); }
  if (x < W) spans.push([x, W]);
  return spans;
}

function brick(ctx, pal, a, b, top, scrollX) {
  const tile = 40;
  const off = ((scrollX % tile) + tile) % tile;
  ctx.fillStyle = pal.body; ctx.fillRect(a, top, b - a, H - top);
  ctx.fillStyle = pal.top; ctx.fillRect(a, top, b - a, 8);
  ctx.fillStyle = pal.line;
  for (let row = 0; top + 8 + row * 24 < H; row++) {
    const y = top + 8 + row * 24;
    ctx.fillRect(a, y, b - a, 2);
    const shift = row % 2 ? tile / 2 : 0;
    for (let tx = -off - tile + shift; tx < W + tile; tx += tile) if (tx > a && tx < b) ctx.fillRect(tx, y, 2, 24);
  }
}

function drawHole(ctx, kind, a, b, t) {
  const left = Math.max(a, 0);
  const right = Math.min(b, W);
  if (kind === 'water' || kind === 'lava') {
    const top = GROUND_Y + 12;
    ctx.fillStyle = kind === 'water' ? '#2f86c6' : '#ff5a1a';
    ctx.fillRect(left, top, right - left, H - top);
    ctx.fillStyle = kind === 'water' ? 'rgba(255,255,255,0.55)' : '#ffd23f';
    for (let x = left - ((t * 1.5) % 30); x < right; x += 30) ctx.fillRect(Math.max(x, left), top, 12, 3);
    return;
  }
  const g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  g.addColorStop(0, '#24324a');
  g.addColorStop(1, '#0b1020');
  ctx.fillStyle = g;
  ctx.fillRect(left, GROUND_Y, right - left, H - GROUND_Y);
}

// Ground for world i: flat ground with pits (Task 2), steps (Task 3), water and lava (Task 4).
export function drawTerrain(ctx, world, scrollX, i, t, arena = false) {
  const pal = arena && LIQUID_WORLDS.has(THEMES[i].id) ? STONE : THEMES[i].ground;
  const holes = world.gaps
    .map((g) => [g.x - scrollX, g.x - scrollX + g.w, g.kind ?? 'pit'])
    .filter(([a, b]) => b > 0 && a < W)
    .sort((p, q) => p[0] - q[0]);
  for (const [a, b] of groundSpans(holes)) brick(ctx, pal, a, b, GROUND_Y, scrollX);
  for (const [a, b, kind] of holes) drawHole(ctx, kind, a, b, t);
  for (const q of world.steps) {
    const a = q.x - scrollX;
    const b = a + q.w;
    if (b < 0 || a > W) continue;
    brick(ctx, pal, Math.max(a, 0), Math.min(b, W), GROUND_Y - q.h, scrollX);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    if (a >= 0) ctx.fillRect(a, GROUND_Y - q.h + 8, 4, q.h - 8);
  }
}
