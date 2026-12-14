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
  const seeds = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const skilled = seeds(1, 5).map((s) => playCourse(s, SKILLED));
  const relaxed = seeds(1, 10).map((s) => playCourse(s, RELAXED));
  const sk = lostBy(skilled);
  const rx = lostBy(relaxed);
  for (let n = 1; n <= 20; n++) {
    console.log(`L${String(n).padStart(2)}  skilled lives lost ${String(sk[n]).padStart(2)}   relaxed lives lost ${String(rx[n]).padStart(2)}   flyers ${levelSpec(n).course.flyerShare}`);
  }
  // The bars (levels-and-weather spec §2.4): the skilled robot loses no life; the relaxed one runs
  // out of lives in levels 3-7, never in 1-2. Spare seeds 11-20 check the tuning is not seed luck.
  const inBand = (runs) => runs.filter((run) => run.diedAt !== null && run.diedAt >= 3 && run.diedAt <= 7).length;
  const report = (tag, sks, rxs) => {
    console.log(`${tag} skilled lives lost per seed: ${sks.map((run) => run.hits.length).join(' ')}   hits ${JSON.stringify(sks.map((run) => run.hits))}`);
    console.log(`${tag} relaxed died at levels: ${rxs.map((run) => run.diedAt ?? '-').join(' ')}   in L3-7: ${inBand(rxs)}/${rxs.length}`);
  };
  report('seeds 1-5/1-10:', skilled, relaxed);
  report('spare seeds 11-20:', seeds(11, 20).map((s) => playCourse(s, SKILLED)), seeds(11, 20).map((s) => playCourse(s, RELAXED)));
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
