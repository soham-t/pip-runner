// The 10 world backdrops, the ground each one paints, and the crossfade between two worlds.
import { W, H, GROUND_Y } from './constants.js';
import { WORLDS } from './levels.js';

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

// from/to are world indexes; f runs 0 → 1 across the fade. from === null means no fade.
export function drawScene(ctx, from, to, f, scrollX, t) {
  if (from === null || from === to || f >= 1) { drawBackdrop(ctx, to, scrollX, t); return; }
  drawBackdrop(ctx, from, scrollX, t);
  ctx.save();
  ctx.globalAlpha = Math.max(0, f);
  drawBackdrop(ctx, to, scrollX, t);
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
