import { test, assert, eq } from './harness.js';
import { mulberry32 } from '../js/rng.js';
import {
  createWorld, generateUntil, hazardSpacing, maxGapWidth, FULL_JUMP, segmentGap,
  clearHazardsBeyond, supportsAt, gapAt, prune, PUNCHABLE, chainReact, chainNextX, CHAIN_PIT, inGate, widthSpeedAt,
} from '../js/world.js';
import { GROUND_Y, PLATFORM_Y, PIP_H, PIP_W, WALL_H, GRUMBLE_H, PX_PER_M } from '../js/constants.js';
import { levelSpec, levelAtX } from '../js/levels.js';

const SPEEDS = [4, 7, 10];
function build(seed, speed, until = 20000, hazards = true) {
  const w = createWorld(mulberry32(seed));
  w.spawnHazards = hazards;
  generateUntil(w, until, speed);
  return w;
}

test('world: generates obstacles, gaps and coins up to the requested x', () => {
  const w = build(1, 4);
  assert(w.nextX >= 20000);
  assert(w.obstacles.length > 10, 'obstacles'); assert(w.gaps.length >= 2, 'gaps'); assert(w.coins.length > 50, 'coins');
  for (const t of ['spikes', 'barrel', 'wall', 'grumble']) assert(build(2, 6, 60000).obstacles.some((o) => o.type === t), t);
});

test('world: same seed gives the same level', () => {
  eq(build(42, 6).obstacles, build(42, 6).obstacles);
  eq(build(42, 6).coins, build(42, 6).coins);
});

test('world: hazards are always at least a full jump + reaction apart', () => {
  for (let seed = 1; seed <= 150; seed++) {
    for (const speed of SPEEDS) {
      const w = build(seed, speed);
      const hz = [...w.obstacles, ...w.gaps, ...w.platforms].sort((a, b) => a.x - b.x);
      for (let i = 1; i < hz.length; i++) {
        const space = hz[i].x - (hz[i - 1].x + hz[i - 1].w);
        assert(space >= hazardSpacing(speed) - 1e-6,
          `seed ${seed} speed ${speed}: only ${space.toFixed(1)}px between hazards`);
      }
    }
  }
});

test('world: every gap is clearable with a full jump', () => {
  for (let seed = 1; seed <= 100; seed++) {
    for (const speed of SPEEDS) {
      for (const g of build(seed, speed).gaps) {
        assert(g.w >= 60 && g.w <= maxGapWidth(speed) + 1e-6, `gap ${g.w} at speed ${speed}`);
        assert(g.w + PIP_W <= speed * FULL_JUMP.airFrames * 0.8 + 1e-6);
      }
    }
  }
});

test('world: every coin is within reach of a full jump', () => {
  const lowestReachableY = GROUND_Y - FULL_JUMP.maxHeight - PIP_H;
  for (let seed = 1; seed <= 50; seed++) {
    for (const speed of SPEEDS) {
      for (const c of build(seed, speed).coins) assert(c.y >= lowestReachableY, `coin at y=${c.y}`);
    }
  }
});

test('world: punch obstacles are taller than any jump; platforms are reachable', () => {
  assert([...PUNCHABLE].length === 2);
  assert(WALL_H > FULL_JUMP.maxHeight && GRUMBLE_H > FULL_JUMP.maxHeight);
  assert(GROUND_Y - PLATFORM_Y < FULL_JUMP.maxHeight - 10);
  const w = build(3, 5);
  for (const o of w.obstacles) eq(o.punchable, o.type === 'wall' || o.type === 'grumble', o.type);
});

test('world: with hazards off, only gaps, platforms and coins appear', () => {
  const w = build(4, 6, 20000, false);
  eq(w.obstacles.length, 0);
  assert(w.gaps.length > 0 && w.platforms.length > 0 && w.coins.length > 0);
});

test('world: clearHazardsBeyond removes only obstacles past x', () => {
  const w = build(5, 5);
  const cut = 6000;
  const before = w.obstacles.filter((o) => o.x < cut).length;
  const gaps = w.gaps.length;
  clearHazardsBeyond(w, cut);
  eq(w.obstacles.length, before);
  eq(w.gaps.length, gaps, 'gaps are terrain and stay');
});

test('world: supportsAt and gapAt see ground, gaps and platforms', () => {
  const w = createWorld(mulberry32(1));
  w.gaps.push({ x: 1000, w: 100 });
  w.platforms.push({ x: 2000, y: PLATFORM_Y, w: 200, h: 16 });
  eq(supportsAt(w, 500, 536), [GROUND_Y]);
  eq(supportsAt(w, 1030, 1066), []);
  assert(gapAt(w, 1050) && !gapAt(w, 1200));
  eq(supportsAt(w, 2100, 2136).sort((a, b) => a - b), [PLATFORM_Y, GROUND_Y]);
});

test('world: prune drops things behind the camera and taken coins', () => {
  const w = build(6, 4, 5000);
  w.coins[w.coins.length - 1].taken = true;
  prune(w, 3000);
  assert(w.obstacles.every((o) => o.x + o.w > 3000));
  assert(w.gaps.every((g) => g.x + g.w > 3000));
  assert(w.coins.every((c) => !c.taken && c.x > 2980));
});

test('world: in leveled worlds every hazard gets its level\'s room: speed × (airFrames + react)', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    const hz = [...w.obstacles, ...w.gaps, ...w.platforms.filter((p) => !p.pool)].sort((a, b) => a.x - b.x);
    for (let i = 1; i < hz.length; i++) {
      const a = hz[i - 1]; const b = hz[i];
      if (a.chain !== undefined && a.chain === b.chain) continue; // chain pieces follow spec §3.2 (Task 2)
      const L = levelSpec(levelAtX(a.x));
      const space = b.x - (a.x + a.w);
      assert(space >= segmentGap(L.speed, L.course.react) - 1e-6,
        `seed ${seed} level ${L.n}: only ${space.toFixed(1)} px after a ${a.type ?? a.kind}`);
    }
  }
});

test('world: segmentGap is a full jump plus the reaction frames', () => {
  eq(segmentGap(5, 40), 5 * (FULL_JUMP.airFrames + 40));
  eq(segmentGap(9.7, 12), 9.7 * (FULL_JUMP.airFrames + 12));
});

const pieceType = (o) => o.type ?? 'pit';

function chainsOf(w) {
  const by = new Map();
  for (const o of [...w.obstacles, ...w.gaps]) {
    if (o.chain === undefined) continue;
    if (!by.has(o.chain)) by.set(o.chain, []);
    by.get(o.chain).push(o);
  }
  return [...by.values()].map((c) => c.sort((a, b) => a.x - b.x));
}

// Levels-and-weather spec §2.2: chains now start at level 2 (CHAIN 0.3, CHAIN_MAX 2); before it, level 4.
test('world: chains start at level 2 and obey spec §3.2 at every level', () => {
  let chains = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    for (const c of chainsOf(w)) {
      chains++;
      const L = levelSpec(levelAtX(c[0].x));
      const tag = `seed ${seed} level ${L.n} chain at ${Math.round(c[0].x)}`;
      assert(L.n >= 2, `${tag}: chain in level 1`);
      assert(c.length >= 2 && c.length <= L.course.chainMax, `${tag}: ${c.length} pieces`);
      const cr = chainReact(L.course.react);
      for (let i = 0; i < c.length; i++) {
        const q = c[i];
        assert(!inGate(q.x, 0) && !inGate(q.x + q.w, 0), `${tag}: piece in a gate`);
        if (pieceType(q) === 'pit') assert(q.w <= CHAIN_PIT * maxGapWidth(widthSpeedAt(q.x)) + 1e-6, `${tag}: pit ${q.w.toFixed(1)} px too wide`);
        if (i === 0) continue;
        assert(pieceType(q) !== 'barrel', `${tag}: a barrel after another piece`);
        const p = c[i - 1];
        const prev = { type: pieceType(p), x: p.x, w: p.w };
        assert(q.x >= chainNextX(prev, pieceType(q), q.w, L.speed, cr) - 1e-6, `${tag}: piece ${i} (${pieceType(q)}) too close after ${prev.type}`);
        if (prev.type === 'pit' && pieceType(q) === 'pit') {
          assert(q.x - (p.x + p.w) >= PIP_W + L.speed * cr - 1e-6, `${tag}: island too short`);
        }
      }
    }
  }
  assert(chains > 100, `only ${chains} chains in 12 runs`);
});

test('world: chainNextX leaves landing-plus-reaction room, and punch room before walls', () => {
  const s = 8; const cr = 10; const air = s * FULL_JUMP.airFrames;
  const pit = { type: 'pit', x: 1000, w: 100 };
  const landing = 1000 + 50 + air / 2;
  const nx = chainNextX(pit, 'spikes', 60, s, cr);
  eq(nx + 30 - air / 2, landing + s * cr, 'spikes take-off is exactly landing + reaction');
  eq(chainNextX(pit, 'wall', 64, s, cr), landing + s * (cr + 15) + PIP_W / 2);
  const wall = { type: 'wall', x: 1000, w: 64 };
  eq(chainNextX(wall, 'grumble', 56, s, cr), 1000 + 64 + PIP_W / 2 + s * (cr + 15) + PIP_W / 2);
  eq([chainReact(40), chainReact(18), chainReact(12)], [30, 8, 8]);
});

test('world: a chain never runs into the next level gate', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    for (const c of chainsOf(w)) {
      const last = c[c.length - 1];
      const L = levelAtX(c[0].x);
      assert(levelAtX(last.x + last.w) === L && !inGate(last.x + last.w, 0), `seed ${seed}: chain at ${Math.round(c[0].x)} reaches the gate`);
    }
  }
});

test('world: barrels only ever lead a chain', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    for (const c of chainsOf(w)) c.slice(1).forEach((q) => assert(q.type !== 'barrel', `seed ${seed}: barrel inside a chain`));
  }
});

test('world: clearHazardsBeyond drops chain pits past the arena but keeps plain pits', () => {
  const w = createWorld(mulberry32(1), { leveled: true });
  w.gaps.push({ x: 5000, w: 100, kind: 'pit', chain: 1 }, { x: 8000, w: 100, kind: 'pit' });
  clearHazardsBeyond(w, 4000);
  assert(!w.gaps.some((g) => g.chain === 1), 'chain pit past the arena survived');
  assert(w.gaps.some((g) => g.x === 8000 && g.chain === undefined), 'plain pit past the arena was removed');
});
