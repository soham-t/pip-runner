import { test, assert, eq } from './harness.js';
import { createGame, INTRO_FRAMES } from '../js/game.js';
import { createInput } from '../js/input.js';
import { W, H, GROUND_Y, WALL_W, WALL_H, PIP_X, PIP_W, PIP_MIN_X, PIP_MAX_X, PIP_WALK, APPLE_START_GAP, PX_PER_M } from '../js/constants.js';
import { appleBox } from '../js/apple.js';
import { LEVEL_M } from '../js/levels.js';

function setup() {
  const c = document.createElement('canvas');
  c.width = 960; c.height = 540;
  const input = createInput();
  let over = null;
  const game = createGame(c.getContext('2d'), input, { onGameOver: (stats, cause) => { over = { stats, cause }; } });
  return { game, input, over: () => over };
}

// Presses (and holds for a full jump) whenever a gap is just ahead of Pip.
function makeBot(input) {
  let hold = 0;
  return (st) => {
    const ahead = st.scrollX + st.pip.x + st.pip.w + st.speed * 4;
    const gapSoon = st.world.gaps.some((g) => ahead >= g.x && ahead <= g.x + g.w);
    if (hold === 0 && gapSoon && st.pip.onGround) hold = 14;
    if (hold > 0) { input.press('jump'); hold--; } else input.release('jump');
  };
}

function clearAhead(st) {
  st.world.obstacles = []; st.world.gaps = []; st.world.platforms = []; st.world.nextX = 1e9;
}
function wallAhead(st) {
  return { type: 'wall', x: st.scrollX + st.pip.x + st.pip.w + 60, y: GROUND_Y - WALL_H, w: WALL_W, h: WALL_H, alive: true, hitPip: false, punchable: true };
}

test('game: the intro ends on its own and the run starts', () => {
  const { game } = setup();
  game.start('Tester', 1);
  eq(game.phase, 'intro');
  for (let i = 0; i <= INTRO_FRAMES; i++) { game.update(); if (i % 40 === 0) game.render(); }
  eq(game.phase, 'run');
});

test('game: an idle player loses all lives and gets a game over with stats', () => {
  const { game, over } = setup();
  game.start('Idle', 7); game.skipIntro();
  for (let i = 0; i < 60 * 180 && !over(); i++) { game.update(); if (i % 60 === 0) game.render(); }
  const o = over();
  assert(o, 'game should end');
  assert(['hit', 'fall', 'apple'].includes(o.cause), o.cause);
  eq(o.stats.player, 'Idle');
  assert(o.stats.score >= Math.floor(o.stats.distanceM));
  eq(game.phase, 'over');
});

test('game: punching a wall breaks it and scores a punch', () => {
  const { game, input } = setup();
  game.start('Puncher', 11); game.skipIntro(); game.update();
  const st = game.debug.state;
  clearAhead(st);
  const wall = wallAhead(st);
  st.world.obstacles = [wall];
  let punched = false;
  for (let i = 0; i < 120; i++) {
    const dist = wall.x - st.scrollX - (st.pip.x + st.pip.w);
    if (!punched && dist < 20) { input.press('action'); punched = true; } else input.release('action');
    game.update();
  }
  eq(st.punched, 1); eq(st.lives, 3); assert(!wall.alive);
});

test('game: running into a wall without punching costs a life', () => {
  const { game } = setup();
  game.start('Bonk', 12); game.skipIntro(); game.update();
  const st = game.debug.state;
  clearAhead(st);
  st.world.obstacles = [wallAhead(st)];
  for (let i = 0; i < 120; i++) game.update();
  eq(st.lives, 2); eq(st.punched, 0);
});

test('game: Apple arrives at the fight distance, obstacles stop, and a player who never fires is poisoned', () => {
  const { game, input, over } = setup();
  game.start('NoFire', 3); game.skipIntro();
  const st = game.debug.state;
  st.lives = 99; st.nextFightAt = 0;
  const bot = makeBot(input);
  let warnAt = null; let fought = false;
  for (let i = 0; i < 60 * 90 && !over(); i++) {
    st.invuln = 999; bot(st); game.update();
    if (st.fight === 'warn' && warnAt === null) warnAt = st.scrollX;
    if (game.isFighting()) {
      fought = true;
      assert(st.world.obstacles.every((o) => o.x < warnAt + W + 1), 'no new obstacles during a fight');
    }
    if (i % 90 === 0) game.render();
  }
  assert(fought, 'an Apple fight happened');
  eq(over()?.cause, 'apple');
});

test('game: steady firing survives the fight, earns +100 and banknotes, then obstacles return', () => {
  const { game, input, over } = setup();
  game.start('Shooter', 5); game.skipIntro();
  const st = game.debug.state;
  st.lives = 99; st.nextFightAt = 0;
  const bot = makeBot(input);
  for (let i = 0; i < 60 * 120 && st.fights < 1 && !over(); i++) {
    st.invuln = 999; bot(st);
    if (i % 11 === 0) input.press('action'); else input.release('action');
    game.update();
  }
  assert(!over(), `ended early: ${over()?.cause}`);
  eq(st.fights, 1);
  assert(st.banknotes > 0, 'picked up dropped banknotes');
  for (let j = 0; j < 120; j++) { st.invuln = 999; bot(st); game.update(); }
  eq(st.fight, 'none');
  assert(st.world.spawnHazards, 'obstacles spawn again');
  assert(st.nextFightAt > st.scrollX / PX_PER_M, 'next fight is booked further on');
});

test('game: holding Fire shoots at the full rate (one shot every 180 ms)', () => {
  const { game, input } = setup();
  game.start('Holder', 9); game.skipIntro(); game.update();
  const st = game.debug.state;
  clearAhead(st);
  st.lives = 99; st.nextFightAt = 0;
  for (let i = 0; i < 2000 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  assert(st.apple && st.apple.state === 'fight', 'fight started');
  input.press('action');
  let shots = 0;
  let prevCd = st.shotCd;
  for (let i = 0; i < 66; i++) {
    st.invuln = 999;
    game.update();
    if (st.shotCd > prevCd) shots++;
    prevCd = st.shotCd;
  }
  input.release('action');
  assert(shots >= 6, `only ${shots} shots in 66 frames while holding Fire`);
});

function runningClear(seed = 3) {
  const { game, input, over } = setup();
  game.start('Walker', seed); game.skipIntro(); game.update();
  const st = game.debug.state;
  clearAhead(st);
  st.lives = 99; st.nextFightAt = 1e9;
  return { game, input, st, over };
}

test('game: Pip walks forward and back, stops at both limits and stays put when you let go', () => {
  eq([PIP_MIN_X, PIP_MAX_X], [40, W / 2 - PIP_W]);
  const { game, input, st } = runningClear();
  eq(st.pip.x, PIP_X);
  input.press('right');
  for (let i = 0; i < 10; i++) game.update();
  eq(st.pip.x, PIP_X + 10 * PIP_WALK);
  for (let i = 0; i < 300; i++) game.update();
  eq(st.pip.x, PIP_MAX_X, 'no further than the middle of the screen');
  input.release('right');
  for (let i = 0; i < 30; i++) game.update();
  eq(st.pip.x, PIP_MAX_X, 'stays where he is');
  input.press('left');
  for (let i = 0; i < 300; i++) game.update();
  eq(st.pip.x, PIP_MIN_X, 'no further back than near the left edge');
});

test('game: Pip can steer while in the air', () => {
  const { game, input, st } = runningClear();
  input.press('jump'); game.update(); input.release('jump');
  input.press('right');
  for (let i = 0; i < 8; i++) game.update();
  assert(!st.pip.onGround, 'still airborne');
  eq(st.pip.x, PIP_X + 8 * PIP_WALK);
});

function inFight(seed) {
  const r = runningClear(seed);
  r.st.nextFightAt = 0;
  for (let i = 0; i < 2000 && !(r.st.apple && r.st.apple.state === 'fight'); i++) { r.st.invuln = 999; r.game.update(); }
  assert(r.st.apple && r.st.apple.state === 'fight', 'fight started');
  return r;
}

test('game: walking toward Apple closes the gap; stepping back opens it; Apple stays put on screen', () => {
  const still = inFight(11);
  const walker = inFight(11);
  eq(walker.st.apple.gap, still.st.apple.gap, 'same starting point');
  walker.input.press('right');
  for (let i = 0; i < 20; i++) { still.st.invuln = walker.st.invuln = 999; still.game.update(); walker.game.update(); }
  eq(+(still.st.apple.gap - walker.st.apple.gap).toFixed(6), 20 * PIP_WALK);
  eq(+appleBox(walker.st.apple, walker.st.pip.x).x.toFixed(6), +appleBox(still.st.apple, still.st.pip.x).x.toFixed(6),
    'walking moves Pip, not Apple');
  walker.input.release('right'); walker.input.press('left');
  const before = walker.st.apple.gap;
  for (let i = 0; i < 20; i++) { walker.st.invuln = 999; walker.game.update(); }
  assert(walker.st.apple.gap > before, 'stepping back opens space');
});

test('game: walking into Apple ends the game', () => {
  const { game, input, st, over } = inFight(12);
  st.apple.gap = 30;
  input.press('right');
  for (let i = 0; i < 200 && !over(); i++) game.update();
  eq(over()?.cause, 'apple');
});

test('game: after losing a life Pip starts again at his usual spot', () => {
  const { game, input, st } = runningClear();
  input.press('right');
  for (let i = 0; i < 40; i++) game.update();
  input.release('right');
  assert(st.pip.x > PIP_X);
  st.pip.y = H + 10;
  game.update();
  eq(st.pip.x, PIP_X);
});

test('game: bullets and punches come from where Pip actually is', () => {
  const { game, input, st } = inFight(13);
  input.press('right');
  for (let i = 0; i < 30; i++) { st.invuln = 999; game.update(); }
  input.release('right');
  st.shotCd = 0;
  input.press('action'); game.update(); input.release('action');
  const b = st.bullets[st.bullets.length - 1];
  eq(b.x, st.pip.x + PIP_W + 18 + 14, 'fired from Pip and moved one step');

  const r = runningClear(14);
  r.input.press('right');
  for (let i = 0; i < 40; i++) r.game.update();
  r.input.release('right');
  r.st.world.obstacles.push(wallAhead(r.st));
  r.input.press('action'); r.game.update(); r.input.release('action');
  for (let i = 0; i < 25; i++) r.game.update();
  eq(r.st.punched, 1, 'the wall in front of the moved Pip was punched');
});

test('game: falling into a pit far forward respawns Pip past that pit', () => {
  const { game, input, st } = runningClear();
  input.press('right');
  for (let i = 0; i < 80; i++) game.update();
  input.release('right');
  const worldX = st.scrollX + st.pip.x + PIP_W / 2;
  const pit = { x: worldX - 40, w: 120 };
  st.world.gaps.push(pit);
  st.pip.y = H + 10;
  game.update();
  eq(st.pip.x, PIP_X);
  assert(st.scrollX + PIP_X > pit.x + pit.w, 'the pit is behind Pip after respawning');
});

test('game: the shield bubble is drawn while C is held in a level-5 fight (and not before)', () => {
  const { game, input } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  game.debug.jumpTo(5, 300);
  st.nextFightAt = 4 * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  assert(st.apple && st.apple.state === 'fight', 'level 5 fight started');
  clearAhead(st); st.world.steps = []; st.apple.atk.cd = 99999; // no blobs, nothing but flat ground
  const ctx = game.debug.ctx;
  input.press('shield');
  game.update();
  assert(st.shielding, 'shield is up');
  const bx = st.pip.x + st.pip.w + 4, by = st.pip.y + 8; // inside the bubble, clear of Pip's own sprite
  const sample = () => { game.render(); return Array.from(ctx.getImageData(bx, by, 16, 16).data).join(','); };
  const up = sample(); // same frame rendered twice, only the shield flag differs
  st.shielding = false;
  const down = sample();
  assert(up !== down, 'the bubble is painted in front of Pip while the shield is up');
});

test('game: an armoured Apple is drawn in steel, and the life bar shows the armour (level 9 fight)', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  game.debug.jumpTo(9, 300);
  st.nextFightAt = 8 * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  assert(st.apple && st.apple.state === 'fight', 'level 9 fight started');
  assert(st.apple.armour > 0, 'this Apple is armoured');
  clearAhead(st); st.world.steps = []; st.apple.atk.cd = 99999;
  const ctx = game.debug.ctx;
  const sample = () => { game.render(); return Array.from(ctx.getImageData(330, 40, 300, 14).data).join(','); };
  const bar = sample();
  const ab = appleBox(st.apple, st.pip.x);
  const body = () => { game.render(); return Array.from(ctx.getImageData(ab.x + 8, ab.y + 4, 24, 12).data).join(','); };
  const helmet = body();
  st.apple.armour = 0;
  assert(sample() !== bar, 'the steel armour bar disappears once the armour is gone');
  assert(body() !== helmet, 'the helmet is painted while armoured');
});

test('game: a capsule, a lobbed bottle with its shadow and power bullets are drawn in a real fight render', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  game.debug.jumpTo(13, 300);
  st.nextFightAt = 12 * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  assert(st.apple && st.apple.state === 'fight', 'level 13 fight started');
  clearAhead(st); st.world.steps = []; st.apple.atk.cd = 99999;
  const ctx = game.debug.ctx;
  const region = (x, y, w, h) => { game.render(); return Array.from(ctx.getImageData(x, y, w, h).data).join(','); };
  const empty = region(300, 430, 60, 34);
  st.shots.push({ kind: 'bottle', x0: 600, y0: 300, tx: 330, t: 25, x: 400, y: 200, w: 14, h: 20 });
  assert(region(300, 430, 60, 34) !== empty, 'the bottle shadow is painted on the ground');
  st.shots = [];
  const cap = { x: 500, y: 300, w: 26, h: 26 };
  const noCap = region(490, 290, 50, 50);
  st.capsules.push(cap);
  assert(region(490, 290, 50, 50) !== noCap, 'the capsule is painted');
  st.capsules = [];
  const noBullet = region(400, 340, 40, 30);
  st.bullets.push({ x: 410, y: 350, w: 18, h: 9, power: true });
  assert(region(400, 340, 40, 30) !== noBullet, 'the power bullet is painted');
  st.invuln = 0; // a blinking Pip would hide the gun
  const badge0 = region(180, 14, 150, 50);
  st.gun = 3;
  assert(region(180, 14, 150, 50) !== badge0, 'the gun tier badge follows the gun');
  const gun3 = region(st.pip.x + 20, st.pip.y + 10, 60, 40);
  st.gun = 0;
  assert(region(st.pip.x + 20, st.pip.y + 10, 60, 40) !== gun3, 'Pip\'s gun changes with the tier');
});

test('game: the boss is drawn on his war-carpet with the phase on the life bar, tips over in the crash, and Pip holds the briefcase at victory', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  st.lives = 99;
  const run = (n) => { for (let i = 0; i < n; i++) { st.invuln = 999; game.update(); } };
  game.debug.jumpTo(20, LEVEL_M - 1);
  for (let i = 0; i < 2000 && !(st.apple && st.apple.state === 'fight'); i++) run(1);
  assert(st.boss && st.apple && st.apple.state === 'fight', 'the boss is fighting');
  const a = st.apple;
  clearAhead(st); st.world.steps = []; a.atk.cd = 99999;
  const ctx = game.debug.ctx;
  const region = (x, y, w, h) => { game.render(); return Array.from(ctx.getImageData(x, y, w, h).data).join(','); };

  const label = () => region(636, 34, 110, 24); // right of the life bar: "APPLE 1/3"
  const phase1 = label();
  st.boss.phase = 2;
  assert(label() !== phase1, 'the life bar shows which phase this is');
  st.boss.phase = 1;

  const ab = appleBox(a, st.pip.x);
  const carpet = () => region(ab.x - 18, ab.y + ab.h - 6, ab.w + 36, 16);
  const war = carpet();
  const cfg = a.cfg;
  a.cfg = { ...cfg, boss: false };
  assert(carpet() !== war, 'the boss rides the steel-rimmed war-carpet');
  a.cfg = cfg;

  a.life = 0; run(182);
  a.armour = 0; a.life = 0; run(182);
  a.life = 0; run(40);
  eq(a.state, 'crash');
  assert(a.tilt > 0.2, 'the carpet is tipping');
  const cb = appleBox(a, st.pip.x);
  const body = () => region(cb.x - 30, cb.y - 10, cb.w + 60, cb.h + 20);
  const tipped = body();
  const tilt = a.tilt;
  a.tilt = 0;
  assert(body() !== tipped, 'the crashing boss is drawn tipped over');
  a.tilt = tilt;

  for (let i = 0; i < 200 && game.phase !== 'victory'; i++) run(1);
  eq(game.phase, 'victory');
  st.invuln = 0; // no flashing, so both renders show Pip the same
  const hand = () => region(st.pip.x + st.pip.w - 4, st.pip.y + 18, 28, 26);
  const holding = hand();
  st.phase = 'run';
  const empty = hand();
  st.phase = 'victory';
  assert(holding !== empty, 'Pip holds the briefcase at victory');
});

test('game: a level-3 fight shows the shield tip once and the energy bar', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  game.debug.jumpTo(3, 300);
  st.nextFightAt = 2 * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  assert(st.tip && /Hold C/.test(st.tip.text), 'the shield tip is up');
  const ctx = game.debug.ctx;
  game.render();
  const bar = Array.from(ctx.getImageData(850, 84, 60, 8).data).join();
  st.energy.e = 0; st.energy.locked = true;
  game.render();
  assert(Array.from(ctx.getImageData(850, 84, 60, 8).data).join() !== bar, 'the bar shows the energy');
  st.tips.shield = true; st.tip = null;
  game.debug.jumpTo(4, 300);
  st.nextFightAt = 3 * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(st.apple && st.apple.state === 'fight'); i++) { st.invuln = 999; game.update(); }
  eq(st.tip, null, 'only once per run');
});

test('game: fog hides the world past the view edge at level 8, none at level 1', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  const ctx = game.debug.ctx;
  const px = (x, y) => Array.from(ctx.getImageData(Math.round(x), y, 1, 1).data.slice(0, 3)).join(',');
  const FOG = '226,232,238'; // heavy-fog
  game.debug.jumpTo(8, 60);
  game.render();
  const edge = st.pip.x + st.pip.w + 560; // screen x where the soft edge starts
  eq(px(edge + 90, 100), FOG, 'solid fog past the soft edge');
  eq(px(W - 2, 300), FOG);
  assert(px(st.pip.x - 10, 100) !== FOG, 'behind Pip is clear');
  assert(px(edge - 20, 100) !== FOG, 'ahead of the edge is clear');
  st.weather.active = false;
  game.render();
  assert(px(edge + 90, 100) !== FOG, 'no fog while the weather is off');
  st.weather.active = true;
  st.weather.flash = 3;
  game.render();
  assert(px(edge + 90, 100) !== FOG, 'lightning lifts the fog');

  game.debug.jumpTo(1, 60);
  game.render();
  for (const x of [edge - 20, edge + 90, W - 2]) assert(px(x, 100) !== FOG, `level 1 is not fogged at x=${x}`);
});

test('game: the level banner draws the weather on a second line', () => {
  const { game } = setup();
  game.start('T', 1); game.skipIntro(); game.update();
  const st = game.debug.state;
  const ctx = game.debug.ctx;
  game.debug.jumpTo(12, 60);
  st.weather.active = false; // keep fog out of the picture
  const below = () => { game.render(); return Array.from(ctx.getImageData(W / 2 - 200, 262, 400, 24).data).join(','); };
  st.levelPop = { n: 12, name: 'Frozen peaks', t: 30, label: '' };
  const without = below();
  st.levelPop = { n: 12, name: 'Frozen peaks', t: 30, label: 'Icy ground · Windy · Fog: hazards appear late' };
  assert(below() !== without, 'the weather line paints below the world name');
});

test('game: every weather tip fits the canvas width', () => {
  const { game } = setup();
  game.start('T', 1, 12); game.update();
  const st = game.debug.state;
  const ctx = game.debug.ctx;
  ctx.font = 'bold 22px "Trebuchet MS", system-ui, sans-serif';
  for (const text of [st.tip.text, ...st.tipQueue]) assert(ctx.measureText(text).width + 32 <= W, `"${text}" is ${ctx.measureText(text).width + 32} px wide`);
});
