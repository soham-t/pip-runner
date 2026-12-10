// Prints, for every level: the good robot's closest approach over 5 seeds, and how many of 5
// half-fire runs lost. Run: node tests/tools/tune.mjs
import { playFight, playBoss } from '../robots.test.js';

for (let n = 1; n <= 20; n++) {
  const good = [1, 2, 3, 4, 5].map((s) => playFight(n, s));
  const half = [1, 2, 3, 4, 5].map((s) => playFight(n, s, { fireShare: 0.5 }));
  const closest = Math.min(...good.map((g) => (g.won ? g.closest : -1)));
  console.log(`L${String(n).padStart(2)}  good closest ${String(Math.round(closest)).padStart(4)} px   half-fire lost ${half.filter((h) => !h.won).length}/5`);
}
const boss = [1, 2, 3].map(playBoss);
console.log(`boss good closest ${Math.min(...boss.map((b) => (b.won ? Math.round(b.closest) : -1)))} px`);
