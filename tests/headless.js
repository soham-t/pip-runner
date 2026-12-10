import { createGame } from '../js/game.js';
import { createInput } from '../js/input.js';
import { LEVEL_M } from '../js/levels.js';

// A game with no canvas: update() never draws, so whole runs can be played in Node.
export function headless(seed = 1) {
  const input = createInput();
  let over = null;
  const game = createGame(null, input, { onGameOver: (stats, cause) => { over = { stats, cause }; } });
  game.start('Bot', seed); game.skipIntro(); game.update();
  const st = game.debug.state;
  st.lives = 99;
  return { game, input, st, over: () => over };
}

// Steps the game, keeping Pip invulnerable (falls and step-edge pushes still cost lives).
export function step(r, frames = 1) {
  for (let i = 0; i < frames; i++) { r.st.invuln = 999; r.game.update(); }
}

// Starts the fight of level n and steps until Apple has landed and is fighting.
export function fightAt(r, n) {
  r.game.debug.jumpTo(n, 300);
  r.st.nextFightAt = (n - 1) * LEVEL_M + 300.5;
  for (let i = 0; i < 1200 && !(r.st.apple && r.st.apple.state === 'fight'); i++) step(r);
  if (!(r.st.apple && r.st.apple.state === 'fight')) throw new Error(`no fight started in level ${n}`);
  return r.st.apple;
}

// Nothing ahead but flat ground: for duel tests that must not lose lives to pits.
export function clearCourse(st) {
  for (const k of ['gaps', 'steps', 'obstacles', 'platforms', 'items', 'doors']) st.world[k] = [];
  st.world.nextX = 1e12;
}

// Runs Pip to the 20 km mark and steps until the boss has landed and is fighting.
export function bossFight(r) {
  r.game.debug.jumpTo(20, LEVEL_M - 1);
  for (let i = 0; i < 2000 && !(r.st.apple && r.st.apple.state === 'fight'); i++) step(r);
  if (!(r.st.apple && r.st.apple.state === 'fight')) throw new Error('the boss never arrived');
  return r.st.apple;
}
