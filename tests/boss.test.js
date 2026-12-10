import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { BOSS_PHASES, bossCfg, LEVEL_M } from '../js/levels.js';
import { planAttack } from '../js/fight.js';
import { APPLE_START_GAP, POINTS, GROUND_Y } from '../js/constants.js';
import { headless, step, bossFight, fightAt, clearCourse } from './headless.js';

test('boss: three phases, armour only in phase 2', () => {
  eq(BOSS_PHASES.length, 3);
  eq(BOSS_PHASES.map((p) => p.armour > 0), [false, true, false], 'armour only in phase 2');
  for (let ph = 1; ph <= 3; ph++) eq(bossCfg(ph).boss, true);
});

test('boss: phase 1 rapid blobs, phase 2 adds bursts, phase 3 everything; rockets in all three', () => {
  const rng = mulberry32(1);
  const kinds = (ph) => {
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const p = planAttack(bossCfg(ph), rng);
      seen.add(p[0].kind.startsWith('rocket') ? 'rocket' : p.length > 1 ? 'burst' : p[0].kind === 'bottle2' ? 'bottle' : p[0].kind);
    }
    return [...seen].sort();
  };
  eq(kinds(1), ['blob', 'rocket']);
  eq(kinds(2), ['blob', 'burst', 'rocket']);
  eq(kinds(3), ['blob', 'bottle', 'burst', 'rocket']);
  assert(bossCfg(1).atk[1] < 150, 'phase 1 attacks come faster than a normal fight');
  eq(bossCfg(3).warn, 22);
});

test('boss: at the 10 km mark the fortress arena starts and the boss warns', () => {
  const r = headless();
  r.game.debug.jumpTo(20, LEVEL_M - 1);
  step(r, 20);
  assert(r.st.boss && r.st.boss.phase === 1, 'boss started');
  eq(r.st.fight, 'warn');
  eq(r.st.world.spawnHazards, false);
  eq(r.st.level, 20, 'there is no level 21');
});

test('boss: emptying a phase gives a breather back at the start distance with a capsule, then the next phase', () => {
  const r = headless();
  const a = bossFight(r);
  const st = r.st;
  eq([a.life, a.armour], [BOSS_PHASES[0].life, 0]);
  a.life = 0;
  step(r, 3);
  eq(a.state, 'breather');
  assert(st.capsules.length >= 1, 'a capsule drops');
  step(r, 178);
  eq(a.state, 'fight');
  eq(st.boss.phase, 2);
  eq([a.life, a.maxLife, a.armour, a.gap >= APPLE_START_GAP - 10], [BOSS_PHASES[1].life, BOSS_PHASES[1].life, BOSS_PHASES[1].armour, true]);
  a.armour = 0; a.life = 0;
  step(r, 182);
  eq([st.boss.phase, a.life, a.state], [3, BOSS_PHASES[2].life, 'fight']);
});

test('boss: beating phase 3 crashes the carpet and wins the run: +5000 and champion', () => {
  const r = headless();
  const a = bossFight(r);
  const st = r.st;
  a.life = 0; step(r, 182);
  a.armour = 0; a.life = 0; step(r, 182);
  const points = st.points;
  a.life = 0;
  step(r, 3);
  eq(a.state, 'crash');
  step(r, 120);
  eq(r.game.phase, 'victory');
  assert(st.points >= points + POINTS.boss, 'boss bonus added'); // coins grabbed during the crash may add a little more
  eq(st.champion, true);
  step(r, 200);
  const o = r.over();
  assert(o, 'the run ended');
  eq(o.cause, 'victory');
  eq([o.stats.champion, o.stats.level], [true, 20]);
  assert(o.stats.score >= Math.floor(o.stats.distanceM) + POINTS.boss);
});

test('boss: after the level-20 fight no level-21 fight is booked; the next fight is the boss at 10 km', () => {
  const r = headless();
  const a = fightAt(r, 20);
  const st = r.st;
  clearCourse(st);
  a.life = 0;
  for (let i = 0; i < 600 && st.fight !== 'none'; i++) step(r);
  eq(st.fight, 'none', 'the level-20 fight ended');
  eq(st.nextFightAt, Infinity, 'no fight booked past the last level');
  r.game.debug.jumpTo(20, LEVEL_M - 1);
  eq(st.nextFightAt, Infinity, 'jumping late into level 20 books nothing either');
  step(r, 20);
  assert(st.boss && st.boss.phase === 1, 'the boss comes at 10 km');
  eq([st.fightLevel, st.level], [20, 20]);
});

// Drains phases 1 and 2, then plants a pit (dx from Pip's left foot) and empties phase 3 on the last
// life with no invulnerability refresh. Returns the points just before the crash started.
function crashOnLastLife(r, dx) {
  const a = bossFight(r);
  const st = r.st;
  a.life = 0; step(r, 182);
  a.armour = 0; a.life = 0; step(r, 182);
  eq([st.boss.phase, a.state], [3, 'fight']);
  st.world.gaps = []; st.world.platforms = [];
  const left = st.scrollX + st.pip.x;
  st.world.gaps.push({ x: left + dx, w: 150, kind: 'pit' });
  st.lives = 1; st.invuln = 0;
  const points = st.points;
  a.life = 0;
  r.game.update();
  eq(a.state, 'crash');
  return points;
}

function playOut(r) {
  let onGround = null;
  for (let i = 0; i < 400 && !r.over(); i++) {
    r.game.update();
    if (r.game.phase === 'victory' && onGround === null) onGround = r.st.pip.onGround && r.st.pip.y + r.st.pip.h === GROUND_Y;
  }
  return onGround;
}

for (const [where, dx] of [['just ahead of Pip', 40], ['right under Pip', -10]]) {
  test(`boss: a pit ${where} when the carpet crashes cannot take the win (last life): victory, champion, +5000, Pip standing`, () => {
    const r = headless();
    const points = crashOnLastLife(r, dx);
    const settled = playOut(r);
    const o = r.over();
    assert(o, 'the run ended');
    eq([o.cause, o.stats.champion], ['victory', true]);
    assert(o.stats.points >= points + POINTS.boss, 'boss bonus added');
    eq(settled, true, 'Pip stands on the ground in the victory frame');
  });
}

test('boss: no pits are laid once the carpet is crashing, and Pip mid-jump lands for the victory', () => {
  const r = headless();
  crashOnLastLife(r, 400);
  const st = r.st;
  const ahead = () => st.world.gaps.filter((g) => g.x > st.scrollX + st.pip.x);
  eq(ahead().length, 0, 'gaps ahead removed at the crash');
  st.lives = 99;
  while (st.apple.crashT > 1) { r.game.update(); eq(ahead().length, 0, 'no new gaps during the crash'); }
  st.pip.y -= 100; st.pip.vy = -6; st.pip.onGround = false; // jumping as the carpet hits the ground
  r.game.update();
  eq(r.game.phase, 'victory');
  eq([st.pip.onGround, st.pip.y + st.pip.h, st.pip.vy], [true, GROUND_Y, 0]);
});

test('boss: the gun tier carries through the phases; the breather still drops a capsule', () => {
  const r = headless();
  const a = bossFight(r);
  const st = r.st;
  eq(st.gun, 0);
  st.gun = 3;
  a.life = 0;
  step(r, 3);
  eq(a.state, 'breather');
  assert(st.capsules.length >= 1, 'a capsule drops');
  for (let i = 0; i < 200 && a.state !== 'fight'; i++) step(r);
  eq([st.boss.phase, st.gun], [2, 3]);
});
