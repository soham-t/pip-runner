// Flyers (spec §5.2): birds and swoopers at head height (crouch), bats low (jump), rocks from above (move).
import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step } from './headless.js';
import { mulberry32 } from '../js/rng.js';
import { aabb } from '../js/physics.js';
import { FLYER_FROM, flyerKinds, makeFlyer, stepFlyer, swoopY, rockY, ROCK_WARN, ROCK_FALL, DUCK } from '../js/flyers.js';
import { createWorld, generateUntil, chainNextX, jumpLanding, inGate } from '../js/world.js';
import { levelSpec, levelAtX } from '../js/levels.js';
import { GROUND_Y, PIP_W, PIP_H, CROUCH_H, PX_PER_M, HEAD_TOP, HEAD_BOTTOM, LOW_TOP } from '../js/constants.js';

const shrink = (b) => ({ x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - 8 });
const pipBox = (h, feet = GROUND_Y, w = PIP_W) => ({ x: 0, y: feet - h, w, h });
const touches = (pip, o) => aabb(shrink(pip), shrink({ ...o, x: 0 }));

test('flyers: kinds unlock at levels 2, 4, 10 and 13; rocks never sit in a chain', () => {
  eq(FLYER_FROM, { bird: 2, bat: 4, swooper: 10, rock: 13 });
  eq(flyerKinds(1), []);
  eq(flyerKinds(2), ['bird']);
  eq(flyerKinds(4), ['bird', 'bat']);
  eq(flyerKinds(10), ['bird', 'bat', 'swooper']);
  eq(flyerKinds(13), ['bird', 'bat', 'swooper', 'rock']);
  eq(flyerKinds(13, true), ['bird', 'bat', 'swooper']);
});

test('flyers: a bird hits a standing Pip and misses a crouched one, small or big', () => {
  const bird = makeFlyer('bird', 0, 6);
  eq([bird.y, bird.y + bird.h], [HEAD_TOP, HEAD_BOTTOM]);
  assert(touches(pipBox(PIP_H), bird), 'small, standing');
  assert(!touches(pipBox(CROUCH_H), bird), 'small, crouched');
  assert(touches(pipBox(76, GROUND_Y, 49), bird), 'big, standing');
  assert(!touches(pipBox(40, GROUND_Y, 49), bird), 'big, crouched');
});

test('flyers: a bat hits a crouched Pip and misses one whose feet are up at y 436', () => {
  const bat = makeFlyer('bat', 0, 6);
  eq([bat.y, bat.y + bat.h], [LOW_TOP, 450]);
  assert(touches(pipBox(CROUCH_H), bat), 'crouched');
  assert(!touches(pipBox(PIP_H, 436), bat), 'jumping');
});

test('flyers: birds and bats fly left at 1.5 px a frame once on screen; chain ones hover', () => {
  const b = makeFlyer('bird', 2000, 6);
  stepFlyer(b, 0, 200, 6);
  eq(b.x, 2000, 'off screen: still waiting');
  stepFlyer(b, 1100, 1300, 6);
  eq(b.x, 1998.5);
  const h = makeFlyer('bat', 1500, 6, true);
  stepFlyer(h, 1000, 1200, 6);
  eq(h.x, 1500);
});

test('flyers: a swooper is in the head band for 20 frames as Pip runs under it', () => {
  const speed = 7;
  const o = makeFlyer('swooper', 5000, speed);
  let low = 0;
  for (let mid = 4400; mid < 5600; mid += speed) {
    stepFlyer(o, mid - 500, mid, speed);
    if (o.y + o.h === HEAD_BOTTOM) low++; // at the bottom of its dive
    if (Math.abs(o.x + o.w / 2 - mid) > 400) assert(o.y + o.h < HEAD_TOP - 100, 'well up while far away');
  }
  assert(low >= 20 && low <= 22, `low for ${low} frames`);
  eq(swoopY(o, o.x + o.w / 2), HEAD_BOTTOM - o.h);
});

test('flyers: a rock\'s shadow comes 60 frames before impact, where an unsteered Pip will be', () => {
  const speed = 8;
  const o = makeFlyer('rock', 3000, speed);
  let mid = 1000;
  let shadowAt = -1;
  let impactAt = -1;
  let midAtImpact = 0;
  for (let f = 0; f < 400 && o.alive; f++) {
    mid += speed;
    stepFlyer(o, mid - 200, mid, speed);
    if (o.t !== null && shadowAt < 0) shadowAt = f;
    if (o.t === ROCK_WARN && impactAt < 0) { impactAt = f; midAtImpact = mid; eq(o.y + o.h, GROUND_Y, 'on the ground at impact'); }
    if (o.t !== null && o.t <= ROCK_WARN - ROCK_FALL) assert(o.y + o.h < 0, 'off the top until it falls');
  }
  eq(impactAt - shadowAt, ROCK_WARN, 'impact 60 frames after the shadow');
  assert(!o.alive, 'shattered after landing');
  assert(Math.abs(midAtImpact - (o.x + o.w / 2)) <= speed, 'right where Pip is');
  eq(rockY(ROCK_WARN, 40), GROUND_Y - 40);
});

test('flyers: levels add them at their flyer share; none in level 1', () => {
  eq(levelSpec(1).course.flyerShare, 0);
  eq(levelSpec(2).course.flyerShare, 0.12); // levels-and-weather spec §2.2 (was 0.08)
  assert(levelSpec(15).course.flyerShare >= 0.3, 'about a third by level 15');
  eq(levelSpec(20).course.flyerShare, 0.35);
  const count = Array(21).fill(0);
  for (let seed = 1; seed <= 6; seed++) {
    const w = createWorld(mulberry32(seed), { leveled: true });
    generateUntil(w, 20 * 500 * PX_PER_M);
    for (const o of w.obstacles) {
      if (!o.flyer) continue;
      const n = levelAtX(o.x);
      count[n]++;
      assert(FLYER_FROM[o.type] <= n, `seed ${seed}: ${o.type} at level ${n}`);
      assert(!inGate(o.x, 0), `seed ${seed}: flyer in a gate`);
      if (o.chain !== undefined) {
        assert(o.type !== 'rock', 'no rock in a chain');
        assert(!o.vx, 'chain flyers hover');
      }
    }
  }
  eq(count[1], 0, 'none in level 1');
  assert(count.slice(2).every((c) => c > 0), `every level from 2 has flyers: ${count.join(' ')}`);
});

test('flyers: chainNextX gives a duck its reaction room on the ground, a bat a jump\'s', () => {
  const s = 8; const cr = 10;
  const pit = { type: 'pit', x: 1000, w: 100 };
  const landing = jumpLanding(pit.x, pit.w, s);
  eq(chainNextX(pit, 'bird', 34, s, cr), landing + s * cr + PIP_W / 2);
  eq(chainNextX(pit, 'bat', 34, s, cr), chainNextX(pit, 'spikes', 34, s, cr));
  const bird = { type: 'bird', x: 2000, w: 34 };
  eq(chainNextX(bird, 'wall', 64, s, cr), 2000 + 34 + PIP_W / 2 + s * (cr + 15) + PIP_W / 2);
  assert(DUCK.has('bird') && DUCK.has('swooper') && !DUCK.has('bat'));
});

function setUp() {
  const r = headless(1);
  r.game.debug.jumpTo(13, 100);
  clearCourse(r.st);
  r.st.nextFightAt = Infinity;
  r.st.lives = 3; r.st.invuln = 0;
  return { r, st: r.st };
}
const live = (r, frames) => { for (let i = 0; i < frames; i++) r.game.update(); };

test('flyers: in the game a bird passes over a crouched Pip and hits a standing one; a punch knocks it out', () => {
  const duck = setUp();
  duck.st.world.obstacles.push(makeFlyer('bird', duck.st.scrollX + 600, duck.st.speed, true));
  duck.r.input.press('crouch');
  live(duck.r, 150);
  eq(duck.st.lives, 3);
  const stand = setUp();
  stand.st.world.obstacles.push(makeFlyer('bird', stand.st.scrollX + 600, stand.st.speed, true));
  live(stand.r, 150);
  eq(stand.st.lives, 2);
  const punch = setUp();
  const b = makeFlyer('bird', punch.st.scrollX + punch.st.pip.x + punch.st.pip.w + 12, punch.st.speed, true);
  punch.st.world.obstacles.push(b);
  const n = punch.st.punched;
  punch.r.input.press('action'); live(punch.r, 1);
  eq([b.alive, punch.st.punched], [false, n + 1]);
});

test('flyers: a falling rock hits an unsteered Pip; walking back dodges it', () => {
  const sit = setUp();
  sit.st.world.obstacles.push(makeFlyer('rock', sit.st.scrollX + sit.st.pip.x + 900, sit.st.speed));
  live(sit.r, 300);
  eq(sit.st.lives, 2);
  const back = setUp();
  const rock = makeFlyer('rock', back.st.scrollX + back.st.pip.x + 900, back.st.speed);
  back.st.world.obstacles.push(rock);
  for (let i = 0; i < 300 && rock.t === null; i++) back.r.game.update();
  back.r.input.press('left');
  live(back.r, 80);
  eq(back.st.lives, 3);
});

test('flyers: the crouch tip shows the first time a bird or swooper comes on screen', () => {
  const { r, st } = setUp();
  st.world.obstacles.push(makeFlyer('bird', st.scrollX + 1100, st.speed, true));
  step(r, 40);
  assert(st.tip && /crouch/.test(st.tip.text), 'tip is up');
});

test('flyers: a standing Pip is hit by a bat, and a crouched Pip does not dodge a rock', () => {
  const bat = setUp();
  bat.st.world.obstacles.push(makeFlyer('bat', bat.st.scrollX + 600, bat.st.speed, true));
  live(bat.r, 150);
  eq(bat.st.lives, 2);
  const rock = setUp();
  const o = makeFlyer('rock', rock.st.scrollX + rock.st.pip.x + 900, rock.st.speed);
  rock.st.world.obstacles.push(o);
  rock.r.input.press('crouch');
  live(rock.r, 300);
  eq(rock.st.lives, 2);
  assert(!o.alive, 'the rock shattered');
});

test('flyers: a fight warning waits for a solid ledge ahead to scroll past', () => {
  const { r, st } = setUp();
  st.world.obstacles = [];
  const q = { x: st.scrollX + st.pip.x + 900, y: 350, w: 200, h: 16, solid: true };
  st.world.platforms.push(q);
  st.nextFightAt = 0;
  let early = false;
  for (let i = 0; i < 2000 && st.fight !== 'fight'; i++) {
    live(r, 1);
    if (st.fight === 'fight' && st.scrollX + st.pip.x - 10 < q.x + q.w) early = true;
  }
  eq(early, false, 'no fight with the ledge still ahead');
  eq(st.fight, 'fight', 'then the fight starts');
});
