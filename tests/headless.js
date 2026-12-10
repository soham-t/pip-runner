import { createGame } from '../js/game.js';
import { createInput } from '../js/input.js';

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
  r.st.nextFightAt = (n - 1) * 1000 + 300.5;
  for (let i = 0; i < 1200 && !(r.st.apple && r.st.apple.state === 'fight'); i++) step(r);
  if (!(r.st.apple && r.st.apple.state === 'fight')) throw new Error(`no fight started in level ${n}`);
  return r.st.apple;
}

// Nothing ahead but flat ground: for duel tests that must not lose lives to pits.
export function clearCourse(st) {
  for (const k of ['gaps', 'steps', 'obstacles', 'platforms', 'items', 'doors']) st.world[k] = [];
  st.world.nextX = 1e12;
}
