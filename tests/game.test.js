import { test, assert, eq } from './harness.js';
import { createGame, INTRO_FRAMES } from '../js/game.js';
import { createInput } from '../js/input.js';
import { W, GROUND_Y, WALL_W, WALL_H } from '../js/constants.js';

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

test('game: Apple arrives after the coin target, obstacles stop, and a player who never fires is poisoned', () => {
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
    if (st.apple) st.apple.duration = Math.min(st.apple.duration, 600);
    if (i % 11 === 0) input.press('action'); else input.release('action');
    game.update();
  }
  assert(!over(), `ended early: ${over()?.cause}`);
  eq(st.fights, 1);
  assert(st.banknotes > 0, 'picked up dropped banknotes');
  for (let j = 0; j < 120; j++) { st.invuln = 999; bot(st); game.update(); }
  eq(st.fight, 'none');
  assert(st.world.spawnHazards, 'obstacles spawn again');
  assert(st.nextFightAt > st.coins, 'next fight is scheduled ahead');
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
