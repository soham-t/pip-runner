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
