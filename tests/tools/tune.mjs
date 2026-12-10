// Prints the difficulty curves used for tuning.
//   node tests/tools/tune.mjs course   course robots: lives lost by level (spec §7.1)
//   node tests/tools/tune.mjs fights   fight robots: closest approach and losses by level (spec §7, moves-and-flyers)
//   node tests/tools/tune.mjs          both
import { playFight, playBoss } from '../robots.test.js';
import { levelSpec } from '../../js/levels.js';
import { playCourse, SKILLED, RELAXED } from '../course-robots.test.js';

const what = process.argv[2] ?? 'all';

if (what === 'course' || what === 'all') {
  const lostBy = (runs) => {
    const by = Array(21).fill(0);
    for (const run of runs) for (const h of run.hits) by[h.level]++;
    return by;
  };
  const skilled = [1, 2, 3, 4, 5].map((s) => playCourse(s, SKILLED));
  const relaxed = Array.from({ length: 10 }, (_, i) => playCourse(i + 1, RELAXED));
  const sk = lostBy(skilled);
  const rx = lostBy(relaxed);
  for (let n = 1; n <= 20; n++) {
    console.log(`L${String(n).padStart(2)}  skilled lives lost ${String(sk[n]).padStart(2)}   relaxed lives lost ${String(rx[n]).padStart(2)}   flyers ${levelSpec(n).course.flyerShare}`);
  }
  console.log(`skilled hits: ${JSON.stringify(skilled.map((run) => run.hits))}`);
  console.log(`relaxed died at levels: ${relaxed.map((run) => run.diedAt ?? '-').join(' ')}`);
}

if (what === 'fights' || what === 'all') {
  for (let n = 1; n <= 20; n++) {
    const good = [1, 2, 3, 4, 5].map((s) => playFight(n, s));
    const noUp = [1, 2, 3, 4, 5].map((s) => playFight(n, s, { capsules: false }));
    const half = [1, 2, 3, 4, 5].map((s) => playFight(n, s, { fireShare: 0.5 }));
    const closest = Math.min(...good.map((g) => (g.won ? g.closest : -1)));
    const lost = (runs) => runs.filter((x) => !x.won).length;
    console.log(`L${String(n).padStart(2)}  good closest ${String(Math.round(closest)).padStart(4)} px (tier ${Math.max(...good.map((g) => g.tier))})   no-upgrade lost ${lost(noUp)}/5   half-fire lost ${lost(half)}/5   rocket ${levelSpec(n).apple.rocket}`);
  }
  const boss = [1, 2, 3].map(playBoss);
  console.log(`boss good closest ${Math.min(...boss.map((b) => (b.won ? Math.round(b.closest) : -1)))} px`);
}
