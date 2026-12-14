import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import { levelSpec, fightAtM, LEVEL_M, bossCfg } from '../js/levels.js';
import { createWorld, generateUntil, clearHazardsBeyond, maxGapWidth, widthSpeedAt } from '../js/world.js';
import { GROUND_Y, PX_PER_M, H, SHIELD_MAX } from '../js/constants.js';
import { createAttacks, attackStep, BLOB_SPEED, planAttack, createBottle, stepBottle, BURST_GAP, BOTTLE_FRAMES, SPLASH_R, GUN_TIERS, fireVolley, CAPSULE_FIRST, CAPSULE_EVERY, createBlob, BOTTLE2_AHEAD, createEnergy, tickEnergy, spendEnergy, createRocket, ROCKET_WARN, ROCKET_PAIR_GAP, ROCKET_Y, ROCKET_SPEED } from '../js/fight.js';
import { createApple, appleUpdate, appleBox } from '../js/apple.js';
import { headless, step, fightAt, clearCourse } from './headless.js';

test('fights: Apple comes better prepared level by level', () => {
  const A = (n) => levelSpec(n).apple;
  eq([2, 3].map((n) => A(n).shoots), [false, true]);
  eq([2, 3].map((n) => A(n).gunCap), [0, 2]);
  for (let n = 1; n <= 20; n++) {
    eq(A(n).armour > 0, [9, 11, 13, 15, 17, 18, 19, 20].includes(n), `armour at level ${n}`);
    if (n > 1) assert(A(n).creep >= A(n - 1).creep, `creep never drops (level ${n})`);
  }
  eq([12, 13].map((n) => A(n).mixed), [false, true]);
  eq([16, 17].map((n) => A(n).warn), [30, 22]);
  eq(A(1).lifeCap, 50);
  eq([A(1).atk, A(5).atk, A(20).atk], [[140, 196], [122, 171], [70, 100]], 'attack interval');
  for (let n = 2; n <= 20; n++) {
    assert(A(n).atk[0] <= A(n - 1).atk[0] && A(n).atk[1] <= A(n - 1).atk[1], `attacks never slow down (level ${n})`);
  }
  eq([1, 10, 11, 20].map((n) => A(n).blobSpeed), [7, 7, 7.2, 9], 'blob speed');
  eq([16, 17].map((n) => A(n).burst), [2, 3], 'triple bursts from level 17');
  eq([17, 18].map((n) => A(n).bottles2), [0, 0.3], 'double bottles from level 18');
});

test('fights: each level has one fight 225-300 m into it', () => {
  const rng = mulberry32(3);
  for (let i = 0; i < 500; i++) {
    const n = 1 + (i % 20);
    const m = fightAtM(rng, n);
    assert(m >= (n - 1) * 500 + 225 && m <= (n - 1) * 500 + 300, `level ${n}: ${m} m`);
  }
});

test('fights: a run starts with the level 1 fight booked; finishing a fight books the next level', () => {
  const r = headless(4);
  assert(r.st.nextFightAt >= 225 && r.st.nextFightAt <= 300, `first fight at ${r.st.nextFightAt} m`);
  const a = fightAt(r, 4);
  eq(r.st.fightLevel, 4);
  eq(a.creep, levelSpec(4).apple.creep);
  const bonus4 = levelSpec(4).apple.lifeBonus;
  assert(a.life >= 25 + bonus4 && a.life <= 35 + bonus4, `level 4 Apple has ${a.life} life`);
  a.life = 0;
  for (let i = 0; i < 400 && r.st.fight !== 'none'; i++) step(r);
  eq(r.st.fight, 'none');
  assert(r.st.nextFightAt >= 2225 && r.st.nextFightAt <= 2300, `next fight at ${r.st.nextFightAt} m`);
});

test('fights: the fight starts as soon as Pip passes the booked distance', () => {
  const r = headless();
  r.game.debug.jumpTo(6, 440);
  r.st.nextFightAt = 5 * LEVEL_M + 441;
  step(r, Math.ceil((1 * 50) / r.st.speed) - 1);
  eq(r.st.fight, 'none');
  step(r, 2);
  eq(r.st.fight, 'warn');
});

test('fights: arenas have only small pits, platforms and coins', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 12 * LEVEL_M * PX_PER_M + 2000);
    const from = w.nextX;
    w.spawnHazards = false;
    generateUntil(w, from + 30000);
    const after = (o) => o.x >= from;
    assert(!w.steps.some(after) && !w.obstacles.some(after) && !w.items.some(after) && !w.doors.some(after), `seed ${seed}: hazards in the arena`);
    for (const g of w.gaps.filter(after)) {
      assert(!g.kind || g.kind === 'pit', `seed ${seed}: a ${g.kind} pool in the arena`);
      assert(g.w <= 0.6 * maxGapWidth(widthSpeedAt(g.x)) || g.w === 60, `seed ${seed}: arena pit ${Math.round(g.w)} wide`);
    }
  }
});

test('fights: clearing for an arena removes steps, pools and pick-ups ahead, but keeps a started pool whole', () => {
  const w = createWorld(mulberry32(1), { leveled: true });
  const started = { x: 900, w: 400, kind: 'water' };
  const ahead = { x: 2000, w: 400, kind: 'lava' };
  w.gaps.push(started, ahead, { x: 3000, w: 80, kind: 'pit' });
  w.platforms.push({ x: 1150, y: 450, w: 60, h: 16, kind: 'log', pool: started }, { x: 2150, y: 450, w: 60, h: 16, kind: 'stone', pool: ahead });
  w.steps.push({ x: 500, w: 400, h: 40 }, { x: 1500, w: 400, h: 40 });
  w.items.push({ x: 1700, y: 300, w: 30, h: 30, kind: 'star', taken: false });
  w.doors.push({ x: 1800, y: 280, w: 48, h: 64, used: false });
  clearHazardsBeyond(w, 1000);
  eq(w.gaps.map((g) => g.x), [900, 3000], 'started pool and plain pits stay');
  eq(w.platforms.map((p) => p.x), [1150], 'the started pool keeps its log');
  eq(w.steps.map((q) => q.x), [500]);
  eq([w.items.length, w.doors.length], [0, 0]);
});

test('fights: the warning waits until steps on screen have passed Pip', () => {
  const r = headless();
  r.game.debug.jumpTo(3, 300);
  const st = r.st;
  st.world.steps.push({ x: st.scrollX, w: 900, h: 40 }); // Pip is standing on it
  st.pip.y = GROUND_Y - 40 - st.pip.h;
  st.nextFightAt = 2 * LEVEL_M + 300.1;
  step(r, 130);
  eq(st.fight, 'warn', 'still warning while the step is ahead');
  for (let i = 0; i < 400 && st.fight === 'warn'; i++) step(r);
  eq(st.fight, 'fight');
});

const CFG = { atk: [150, 210], warn: 30, shoots: true, mixed: false };

test('fights: Apple glows for the warning frames, then throws a blob', () => {
  const rng = mulberry32(2);
  const atk = createAttacks(rng, CFG);
  assert(atk.cd >= 150 && atk.cd <= 210, `first attack after ${atk.cd}`);
  let frame = 0; let thrown = null; let glowFrom = null;
  while (frame < 400 && !thrown) {
    const out = attackStep(atk, CFG, rng);
    frame++;
    if (atk.aiming && glowFrom === null) glowFrom = frame;
    if (out.length) thrown = { frame, out };
  }
  eq(thrown.out, ['blob']);
  eq(thrown.frame - glowFrom, 30, 'glows for 30 frames first');
  assert(!atk.aiming && atk.cd >= 150 && atk.cd <= 210, 'then waits again');
});

test('fights: Apple stops creeping while he aims', () => {
  const a = createApple(mulberry32(1), CFG);
  for (let i = 0; i < 200 && a.state === 'enter'; i++) appleUpdate(a);
  a.atk = { cd: 0, queue: [{ kind: 'blob', wait: 30 }], aiming: true };
  const gap = a.gap;
  for (let i = 0; i < 20; i++) appleUpdate(a);
  eq(a.gap, gap);
});

function duelAt(n) {
  const r = headless();
  const a = fightAt(r, n);
  clearCourse(r.st);
  return { r, a, st: r.st };
}
const live = (r, frames) => { for (let i = 0; i < frames; i++) r.game.update(); }; // no forced invulnerability

test('fights: from level 5 Apple fires blobs along the ground at 7 px a frame', () => {
  const { r, a, st } = duelAt(5);
  a.atk.cd = 1;
  for (let i = 0; i < 40 && !st.shots.length; i++) step(r);
  eq(st.shots.length, 1);
  const x = st.shots[0].x;
  step(r);
  eq(st.shots[0].x, x - BLOB_SPEED);
});

test('fights: a blob hit costs exactly one life', () => {
  const { r, a, st } = duelAt(5);
  st.lives = 3; st.invuln = 0;
  a.atk.cd = 1;
  live(r, 160);
  eq(st.lives, 2);
});

test('fights: holding C raises the shield, which destroys blobs', () => {
  const { r, a, st } = duelAt(5);
  st.lives = 3; st.invuln = 0;
  a.atk.cd = 1;
  r.input.press('shield');
  let seen = 0;
  for (let i = 0; i < 160; i++) { r.game.update(); seen = Math.max(seen, st.shots.length); }
  assert(seen >= 1, 'a blob was thrown');
  eq(st.shots.length, 0, 'and the shield destroyed it');
  eq(st.lives, 3);
  assert(st.shielding, 'shield is up');
});

test('fights: Pip can fire with the shield up', () => {
  const { r, st } = duelAt(5);
  r.input.press('shield'); r.input.press('action');
  step(r, 12);
  assert(st.shielding, 'shield is up');
  assert(st.bullets.length > 0, 'and bullets fly');
});

test('fights: before level 3 and outside fights, C does nothing', () => {
  const { r, a, st } = duelAt(2);
  eq(a.atk, null, 'level 2 Apple never fires');
  r.input.press('shield'); r.input.press('action');
  step(r, 30);
  eq(st.shielding, false);
  assert(st.bullets.length > 0, 'Fire still works');
  assert(!r.game.canShield(), 'no Shield button in level 2');
  const q = headless();
  q.game.debug.jumpTo(6, 100);
  q.input.press('shield');
  step(q, 10);
  eq(q.st.shielding, false);
});

test('fights: jumping over a blob also avoids it', () => {
  const { r, a, st } = duelAt(5);
  st.lives = 3; st.invuln = 0;
  a.atk.cd = 1;
  for (let i = 0; i < 200; i++) {
    const b = st.shots[0];
    if (b && b.x < st.pip.x + st.pip.w + 30 && st.pip.onGround) r.input.press('jump');
    r.game.update();
    r.input.release('jump');
  }
  eq(st.lives, 3);
});

test('fights: armoured Apples at levels 9, 11, 13, 15 and from 17; breaking the armour is worth +50', () => {
  for (const n of [9, 10, 17]) {
    const { a } = duelAt(n);
    eq(a.armour, levelSpec(n).apple.armour, `level ${n}`);
  }
  const { r, a, st } = duelAt(9);
  a.armour = 1;
  const points = st.points;
  const ab = appleBox(a, st.pip.x);
  st.bullets.push({ x: ab.x - 6, y: ab.y + 40, w: 12, h: 5 });
  step(r);
  eq(a.armour, 0);
  eq(st.points, points + 50);
});

test('fights: from level 13 an attack is a blob, a burst or a bottle, equally often', () => {
  const rng = mulberry32(5);
  const n = { blob: 0, burst: 0, bottle: 0 };
  for (let i = 0; i < 3000; i++) {
    const p = planAttack({ ...CFG, mixed: true }, rng);
    if (p.length === 2) { n.burst++; eq(p.map((q) => q.kind), ['blob', 'blob']); eq(p[1].wait, BURST_GAP); }
    else n[p[0].kind]++;
  }
  for (const k of Object.keys(n)) assert(Math.abs(n[k] / 3000 - 1 / 3) < 0.03, `${k}: ${n[k]}`);
  for (let i = 0; i < 50; i++) eq(planAttack(CFG, rng), [{ kind: 'blob', wait: 30 }], 'before level 13: single blobs');
});

test('fights: a bottle lands on its target after 50 frames', () => {
  const b = createBottle({ x: 700, y: 380, w: 44, h: 80 }, 220);
  for (let f = 1; f < BOTTLE_FRAMES; f++) assert(!stepBottle(b), `landed early at ${f}`);
  assert(stepBottle(b), 'lands on frame 50');
  eq(Math.round(b.x + b.w / 2), 220);
});

function bottleAt(st, dx = 0) {
  const a = st.apple;
  st.shots.push(createBottle(appleBox(a, st.pip.x), st.pip.x + st.pip.w / 2 + dx));
}

test('fights: a bottle splash costs a life; the shield or walking away avoids it', () => {
  const hit = duelAt(13);
  hit.st.lives = 3; hit.st.invuln = 0; hit.a.atk.cd = 1e9;
  bottleAt(hit.st);
  live(hit.r, BOTTLE_FRAMES + 2);
  eq(hit.st.lives, 2);

  const shielded = duelAt(13);
  shielded.st.lives = 3; shielded.st.invuln = 0; shielded.a.atk.cd = 1e9;
  bottleAt(shielded.st);
  shielded.r.input.press('shield');
  live(shielded.r, BOTTLE_FRAMES + 2);
  eq(shielded.st.lives, 3);

  const walker = duelAt(13);
  walker.st.lives = 3; walker.st.invuln = 0; walker.a.atk.cd = 1e9;
  bottleAt(walker.st);
  walker.r.input.press('left');
  live(walker.r, BOTTLE_FRAMES + 2);
  eq(walker.st.lives, 3);
  assert(SPLASH_R === 40);
});

const give = (r) => { r.st.capsules.push({ x: r.st.pip.x, y: r.st.pip.y, w: 26, h: 26 }); step(r); };

test('fights: gun caps by level: none before 3, then tiers 2, 3 and 4', () => {
  eq([1, 2, 3, 6, 7, 12, 13, 20].map((n) => levelSpec(n).gunCap), [0, 0, 2, 2, 3, 3, 4, 4]);
  eq([2, 3, 7, 13].map((n) => levelSpec(n).apple.gunCap), [0, 2, 3, 4]);
  eq([1, 2, 3].map((ph) => bossCfg(ph).gunCap), [4, 4, 4]);
});

test('fights: no capsules in levels 1-2; from level 3 the first comes 120 frames after Apple lands, then every 240-330', () => {
  eq(duelAt(2).st.capCd, Infinity);
  const { r, st } = duelAt(3);
  eq(st.capCd, CAPSULE_FIRST);
  step(r, CAPSULE_FIRST - 1);
  eq(st.capsules.length, 0);
  step(r);
  eq(st.capsules.length, 1);
  assert(st.capCd >= CAPSULE_EVERY[0] && st.capCd <= CAPSULE_EVERY[1], `next capsule in ${st.capCd}`);
});

test('fights: a capsule raises the gun one tier, up to the level cap', () => {
  for (const [n, cap] of [[3, 2], [7, 3], [13, 4]]) {
    const { r, st } = duelAt(n);
    eq(st.gun, 0, `level ${n} fight starts at tier 0`);
    for (let i = 1; i <= 5; i++) { give(r); eq(st.gun, Math.min(i, cap), `level ${n} after ${i} capsules`); }
  }
});

test('fights: each tier\'s volley', () => {
  const pip = { x: 180, y: 404, w: 36, h: 56 };
  eq(GUN_TIERS.map((t) => t.cd), [11, 7, 7, 7, 7]);
  eq(GUN_TIERS.map((t) => t.name), ['Blaster', 'Rapid', 'Double', 'Spread', 'Power']);
  eq([0, 1, 2, 3, 4].map((t) => fireVolley(t, pip).length), [1, 1, 2, 3, 3]);
  const two = fireVolley(2, pip);
  eq(two[1].y - two[0].y, 12, 'Double: stacked 12 px apart');
  const spread = fireVolley(3, pip);
  eq(spread.map((b) => b.high), [true, false, false], 'one high bullet');
  assert(spread[0].vy < 0, 'the high bullet rises');
  assert(fireVolley(4, pip).every((b) => b.power && b.dmg === 2 && b.push === 1.5), 'Power: flaming, 2 damage, 1.5x pushback');
  eq(fireVolley(0, pip)[0], { x: 234, y: 430, w: 12, h: 5, vy: 0, dmg: 1, push: 1, power: false, high: false }, 'the Blaster bullet is today\'s');
});

test('fights: Rapid fires every 7 frames instead of 11', () => {
  const pulls = (tier) => {
    const { r, st } = duelAt(4);
    st.gun = tier;
    r.input.press('action');
    let n = 0;
    for (let i = 0; i < 77; i++) { const before = st.shotCd; step(r); if (st.shotCd > before) n++; }
    return n;
  };
  eq([pulls(0), pulls(1)], [7, 11]);
});

test('fights: every bullet that lands counts: Double takes 2 life, Power 6', () => {
  for (const [tier, dmg] of [[2, 2], [4, 6]]) {
    const { r, a, st } = duelAt(13);
    a.armour = 0; a.life = 40; a.atk.cd = 1e9; a.gap = 300;
    st.gun = tier;
    r.input.press('action'); step(r); r.input.release('action');
    for (let i = 0; i < 40 && st.bullets.length; i++) step(r);
    eq(40 - a.life, dmg, `tier ${tier}`);
  }
});

test('fights: a hit from Apple drops the gun one tier, never below 0; a hit while invulnerable drops nothing', () => {
  const { r, a, st } = duelAt(5);
  a.atk.cd = 1e9;
  st.gun = 2; st.lives = 3; st.invuln = 0;
  const blob = () => st.shots.push({ kind: 'blob', x: st.pip.x + 10, y: st.pip.y + 20, w: 18, h: 14 });
  blob(); live(r, 1);
  eq([st.lives, st.gun], [2, 1], 'first hit: a life and a tier');
  blob(); live(r, 1);
  eq([st.lives, st.gun], [2, 1], 'still invulnerable: nothing lost');
  st.invuln = 0; st.gun = 0;
  blob(); live(r, 1);
  eq([st.lives, st.gun], [1, 0], 'tier 0 stays 0');
});

test('fights: falling into an arena pit costs a life but keeps the gun tier', () => {
  const { r, st } = duelAt(7);
  st.gun = 3; st.lives = 3;
  st.pip.y = H + 1;
  st.pip.onGround = false;
  live(r, 1);
  eq([st.lives, st.gun], [2, 3]);
});

test('fights: the high Spread bullet shoots a bottle out of the air; other bullets fly past it', () => {
  for (const high of [true, false]) {
    const { r, a, st } = duelAt(13);
    a.atk.cd = 1e9;
    const bottle = createBottle(appleBox(a, st.pip.x), st.pip.x);
    st.shots.push(bottle);
    const b = fireVolley(3, st.pip)[high ? 0 : 1];
    b.x = bottle.x - 14 + 2;
    b.y = bottle.y + 4 - b.vy;
    st.bullets.push(b);
    live(r, 1);
    eq(st.shots.includes(bottle), !high, high ? 'the high bullet pops the bottle' : 'a mid bullet flies past');
  }
});

test('fights: each fight starts with the Blaster again', () => {
  const r = headless();
  const a = fightAt(r, 7);
  const st = r.st;
  st.gun = 3;
  a.life = 0;
  for (let i = 0; i < 400 && st.fight !== 'none'; i++) step(r);
  eq([st.fight, st.gun, st.capsules.length], ['none', 0, 0]);
  fightAt(r, 8);
  eq(st.gun, 0);
});

test('fights: a burst is cfg.burst blobs, 12 frames apart', () => {
  const rng = mulberry32(7);
  let bursts = 0;
  for (let i = 0; i < 200; i++) {
    const p = planAttack({ ...CFG, mixed: 'burst', burst: 3 }, rng);
    if (p.length === 1) continue;
    bursts++;
    eq(p.map((q) => q.kind), ['blob', 'blob', 'blob']);
    eq(p.slice(1).map((q) => q.wait), [BURST_GAP, BURST_GAP]);
  }
  assert(bursts > 50, `only ${bursts} bursts`);
  const two = planAttack({ ...CFG, mixed: 'burst' }, mulberry32(3));
  assert(two.length <= 2, 'bursts stay at 2 blobs by default');
});

test('fights: with bottles2, a bottle attack can throw two: at Pip and 60 px ahead', () => {
  const rng = mulberry32(8);
  let doubles = 0;
  for (let i = 0; i < 300; i++) {
    const p = planAttack({ ...CFG, mixed: true, bottles2: 1 }, rng);
    assert(p[0].kind !== 'bottle', 'with bottles2 = 1 there are no single bottles');
    if (p[0].kind === 'bottle2') doubles++;
  }
  assert(doubles > 50, `only ${doubles} double bottles`);
  const { r, a, st } = duelAt(13);
  a.atk.cd = 1e9;
  a.atk.queue = [{ kind: 'bottle2', wait: 1 }];
  a.atk.aiming = true;
  step(r);
  const bottles = st.shots.filter((sh) => sh.kind === 'bottle');
  eq(bottles.length, 2);
  eq(bottles[0].tx, st.pip.x + st.pip.w / 2);
  eq(bottles[1].tx - bottles[0].tx, BOTTLE2_AHEAD);
});

test('fights: blobs roll at their own speed (cfg.blobSpeed)', () => {
  eq(createBlob({ x: 600, y: 360, w: 44, h: 80 }).vx, BLOB_SPEED);
  const { r, a, st } = duelAt(5);
  a.cfg = { ...a.cfg, blobSpeed: 9 };
  a.atk.cd = 1;
  for (let i = 0; i < 40 && !st.shots.length; i++) step(r);
  const x = st.shots[0].x;
  step(r);
  eq(st.shots[0].x, x - 9);
});

test('fights: the life cap rises at level 8', () => {
  eq([7, 8, 20].map((n) => levelSpec(n).apple.lifeCap), [50, 100, 100], 'life cap rises at level 8');
});

test('fights: shield energy lasts 180 frames, then locks out until it is back to 45', () => {
  const en = createEnergy();
  let up = 0;
  while (tickEnergy(en, true)) up++;
  eq(up, 180, 'three seconds of shield');
  // the call that returned false was the first frame down: it recharged once
  eq([en.e, en.locked], [0.67, true]);
  let down = 1;
  while (!tickEnergy(en, true)) down++;
  eq(down, Math.ceil(45 / 0.67), 'held C all along: back up once energy reaches 45');
});

test('fights: energy recharges from empty to full in about 4.5 s, and a blocked rocket costs 63', () => {
  const en = { e: 0, locked: false };
  let f = 0;
  while (en.e < SHIELD_MAX) { tickEnergy(en, false); f++; }
  assert(f >= 265 && f <= 272, `${f} frames to full`);
  spendEnergy(en, 63);
  eq(en.e, SHIELD_MAX - 63);
  spendEnergy(en, 500);
  eq([en.e, en.locked], [0, true], 'a cost that empties it locks it out');
});

test('fights: from level 3 Apple fires, and the shield works', () => {
  const { r, a, st } = duelAt(3);
  assert(a.atk, 'level 3 Apple fires back');
  assert(r.game.canShield(), 'Shield button in level 3');
  r.input.press('shield');
  step(r);
  assert(st.shielding);
});

test('fights: holding C for good drops the shield after 180 frames; energy is full at each fight start', () => {
  const { r, st } = duelAt(5);
  eq(st.energy.e, SHIELD_MAX, 'full as the fight starts');
  r.input.press('shield');
  let up = 0;
  for (let i = 0; i < 200; i++) { step(r); if (st.shielding) up++; }
  eq(up, 180);
  eq(st.shielding, false);
});

test('fights: rockets come from level 6, 0.15 of attacks rising to 0.35 at level 20, in pairs from 15', () => {
  const A = (n) => levelSpec(n).apple;
  for (let n = 1; n <= 5; n++) eq(A(n).rocket, 0, `no rockets at level ${n}`);
  eq([A(6).rocket, A(20).rocket], [0.15, 0.35]);
  for (let n = 7; n <= 20; n++) assert(A(n).rocket >= A(n - 1).rocket, `rocket share never drops (level ${n})`);
  eq([14, 15].map((n) => A(n).rocketPairs), [false, true]);
  eq([1, 2, 3].map((p) => bossCfg(p).rocket), [0.25, 0.35, 0.35]);
});

test('fights: a rocket attack warns for 40 frames; a pair is one high and one low, 45 frames apart', () => {
  const rng = mulberry32(5);
  const one = planAttack({ warn: 30, rocket: 1, rocketPairs: false }, rng);
  eq(one.length, 1);
  assert(one[0].kind === 'rocketHigh' || one[0].kind === 'rocketLow', one[0].kind);
  eq(one[0].wait, ROCKET_WARN);
  let pair = null;
  for (let i = 0; i < 50 && !pair; i++) { const p = planAttack({ warn: 30, rocket: 1, rocketPairs: true }, rng); if (p.length === 2) pair = p; }
  assert(pair, 'pairs happen');
  eq(new Set(pair.map((q) => q.kind)).size, 2, 'one of each band');
  eq(pair[1].wait, ROCKET_PAIR_GAP);
});

test('fights: with no rocket share, Apple plans exactly as before (same rng use)', () => {
  const a = mulberry32(9); const b = mulberry32(9);
  for (let i = 0; i < 200; i++) eq(planAttack({ warn: 30, mixed: true }, a), planAttack({ warn: 30, mixed: true, rocket: 0 }, b));
});

function rocketDuel(band) {
  const { r, a, st } = duelAt(6);
  a.atk.cd = 1e9;
  st.lives = 3; st.invuln = 0;
  st.shots.push(createRocket(appleBox(a, st.pip.x), band));
  return { r, a, st };
}
const flyBy = (r, st) => { for (let i = 0; i < 120 && st.shots.length; i++) r.game.update(); };

test('fights: a high rocket hits a standing Pip and flies over a crouched one', () => {
  const stand = rocketDuel('high');
  flyBy(stand.r, stand.st);
  eq(stand.st.lives, 2);
  const duck = rocketDuel('high');
  duck.r.input.press('crouch');
  flyBy(duck.r, duck.st);
  eq(duck.st.lives, 3);
});

test('fights: a low rocket hits a crouched Pip and passes under a jumping one', () => {
  const duck = rocketDuel('low');
  duck.r.input.press('crouch');
  flyBy(duck.r, duck.st);
  eq(duck.st.lives, 2);
  const hop = rocketDuel('low');
  const front = () => hop.st.pip.x + hop.st.pip.w;
  for (let i = 0; i < 120 && hop.st.shots[0].x - front() > ROCKET_SPEED * 8; i++) hop.r.game.update();
  hop.r.input.press('jump'); hop.r.game.update(); hop.r.input.release('jump');
  flyBy(hop.r, hop.st);
  eq(hop.st.lives, 3);
});

test('fights: a crouched Pip fires from standing gun height, so his shots still hit Apple', () => {
  const dmg = (tier, crouch) => {
    const { r, a, st } = duelAt(13);
    a.atk.cd = 1e9; a.life = 1e6; a.armour = 0;
    st.gun = tier;
    if (crouch) r.input.press('crouch');
    r.input.press('action');
    const l0 = a.life;
    live(r, 240);
    if (crouch) assert(st.crouching, 'Pip is crouched');
    return l0 - a.life;
  };
  for (const tier of [0, 3]) {
    const stand = dmg(tier, false);
    const duck = dmg(tier, true);
    assert(stand > 0, `tier ${tier}: standing shots land`);
    assert(duck >= 0.8 * stand, `tier ${tier}: crouched ${duck} vs standing ${stand}`);
  }
});

test('fights: the shield blocks a rocket for 63 energy; a rocket hit drops a gun tier', () => {
  const sh = rocketDuel('high');
  sh.r.input.press('shield');
  flyBy(sh.r, sh.st);
  eq(sh.st.lives, 3);
  const used = SHIELD_MAX - sh.st.energy.e;
  assert(used >= 63 + 30 && used <= 63 + 70, `energy used ${used}: 63 for the rocket plus the ~49 frames it was up`);
  const hit = rocketDuel('low');
  hit.st.gun = 2;
  flyBy(hit.r, hit.st);
  eq([hit.st.lives, hit.st.gun], [2, 1]);
});

test('fights: a crouched shield does not take a high rocket that would have missed his body', () => {
  const run = (rocket, frames) => {
    const d = rocketDuel('high');
    if (!rocket) d.st.shots.length = 0;
    d.r.input.press('crouch'); d.r.input.press('shield');
    let n = 0;
    for (let i = 0; i < (frames ?? 120) && (frames || d.st.shots.length); i++, n++) d.r.game.update();
    return { ...d, n };
  };
  const duck = run(true);
  eq(duck.st.lives, 3, 'unhurt');
  assert(duck.st.crouching && duck.st.shielding, 'crouched with the shield up');
  const control = run(false, duck.n); // the same frames of shield, no rocket
  eq(duck.st.energy.e, control.st.energy.e, 'the rocket cost no energy');
});

test('fights: a crouched shield still blocks a low rocket aimed at his body', () => {
  const d = rocketDuel('low');
  d.r.input.press('crouch'); d.r.input.press('shield');
  flyBy(d.r, d.st);
  eq(d.st.lives, 3);
  assert(SHIELD_MAX - d.st.energy.e >= 63, 'the block cost 63');
});

test('fights: rockets fly at the head band (high) and the low band (low)', () => {
  const ab = { x: 700, y: 300, w: 44, h: 80 };
  const hi = createRocket(ab, 'high'); const lo = createRocket(ab, 'low');
  assert(hi.y >= 380 && hi.y + hi.h <= 420, 'high in the head band');
  assert(lo.y >= 432 && lo.y + lo.h <= 450, 'low in the low band');
  eq([hi.w, hi.h, hi.vx, ROCKET_Y.low], [44, 18, 11, 432]);
});
