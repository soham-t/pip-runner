import { test, assert } from './harness.js';
import { headless, fightAt, bossFight } from './headless.js';
import { BOTTLE_FRAMES } from '../js/fight.js';

const hold = (input, a, on) => (on ? input.press(a) : input.release(a));

const ROCKET_DUCK = 6; // frames before a high rocket reaches Pip's front that the robot crouches
const ROCKET_HOP = 8; // frames before a low rocket reaches Pip's front that it hops

// A careful player: holds Fire (shield or no shield), raises the shield just before a blob or bottle
// arrives, crouches under high rockets and hops low ones (shielding if it can't), hops blobs when
// the shield is locked out, hops pits (a short tap for small arena pits, a full held jump for wide
// ones) and, unless told not to, jumps into gun capsules as they float in. fireShare < 1 fires only
// that share of each second.
function pilot(r, fireShare, takeCapsules) {
  const st = r.st;
  let frame = 0;
  let jumpHold = 0;
  return () => {
    if (!takeCapsules) st.capsules = [];
    const p = st.pip;
    const front = p.x + p.w;
    const blob = st.shots.some((sh) => (sh.kind === 'blob' && sh.x - front < 70) || (sh.kind === 'bottle' && sh.t >= BOTTLE_FRAMES - 14));
    const coming = (band, frames) => st.shots.some((sh) => sh.kind === 'rocket' && sh.band === band
      && sh.x + sh.w > p.x - 4 && sh.x - front < sh.vx * frames);
    const high = coming('high', ROCKET_DUCK);
    const low = coming('low', ROCKET_HOP);
    const ahead = st.scrollX + front + st.speed * 3;
    const pit = st.world.gaps.find((g) => ahead >= g.x && ahead <= g.x + g.w);
    if (pit && p.onGround && jumpHold === 0) jumpHold = pit.w > 120 ? 14 : 1;
    if (low && p.onGround && jumpHold === 0) jumpHold = 1;
    if (blob && st.energy.locked && p.onGround && jumpHold === 0) jumpHold = 1;
    const cap = st.capsules.find((c) => c.x - front <= 12 && c.x + c.w > p.x);
    if (cap && !blob && !high && !low && p.onGround && jumpHold === 0) jumpHold = 14;
    hold(r.input, 'jump', jumpHold > 0);
    if (jumpHold > 0) jumpHold--;
    const duck = high && p.onGround && jumpHold === 0;
    hold(r.input, 'crouch', duck);
    hold(r.input, 'shield', blob || (high && !duck) || (low && !p.onGround));
    hold(r.input, 'action', frame % 60 < 60 * fireShare);
    frame++;
  };
}

const fighting = (st) => st.apple && ['enter', 'fight', 'breather', 'crash', 'down'].includes(st.apple.state);

export function playFight(n, seed, { fireShare = 1, capsules = true } = {}) {
  const r = headless(seed);
  fightAt(r, n);
  const st = r.st;
  st.lives = 3;
  const fights = st.fights;
  const tick = pilot(r, fireShare, capsules);
  let closest = Infinity;
  let tier = 0;
  for (let i = 0; i < 60 * 120 && fighting(st) && r.game.phase === 'run'; i++) {
    tick();
    r.game.update();
    if (st.apple && st.apple.state === 'fight') closest = Math.min(closest, st.apple.gap);
    tier = Math.max(tier, st.gun);
  }
  return { won: st.fights > fights, closest, tier };
}

export function playBoss(seed) {
  const r = headless(seed);
  bossFight(r);
  const st = r.st;
  st.lives = 3;
  const tick = pilot(r, 1, true);
  let closest = Infinity;
  for (let i = 0; i < 60 * 300 && r.game.phase === 'run'; i++) {
    tick();
    r.game.update();
    if (st.apple && st.apple.state === 'fight') closest = Math.min(closest, st.apple.gap);
  }
  return { won: r.game.phase === 'victory' || st.champion, closest };
}

test('robots: a good player who takes capsules wins every level\'s fight with Apple never closer than 80 px', () => {
  for (let n = 1; n <= 20; n++) {
    for (const seed of [1, 2, 3]) {
      const res = playFight(n, seed);
      assert(res.won && res.closest >= 80, `level ${n} seed ${seed}: won=${res.won}, closest ${Math.round(res.closest)} px`);
    }
  }
});

test('robots: a good player beats the boss with Apple never closer than 80 px', () => {
  for (const seed of [1, 2, 3]) {
    const res = playBoss(seed);
    assert(res.won && res.closest >= 80, `boss seed ${seed}: won=${res.won}, closest ${Math.round(res.closest)} px`);
  }
});

test('robots: a player who never takes capsules loses most fights from level 8 on', () => {
  for (let n = 8; n <= 20; n++) {
    let losses = 0;
    for (const seed of [1, 2, 3, 4, 5]) if (!playFight(n, seed, { capsules: false }).won) losses++;
    assert(losses >= 3, `level ${n}: no-upgrade lost only ${losses} of 5`);
  }
});

test('robots: firing only half the time loses most fights from level 2 on, even with capsules', () => {
  for (let n = 2; n <= 20; n++) {
    let losses = 0;
    for (const seed of [1, 2, 3, 4, 5]) if (!playFight(n, seed, { fireShare: 0.5 }).won) losses++;
    assert(losses >= 3, `level ${n}: half-fire lost only ${losses} of 5`);
    let spare = 0;
    for (let seed = 6; seed <= 15; seed++) if (!playFight(n, seed, { fireShare: 0.5 }).won) spare++;
    assert(spare >= 7, `level ${n}: half-fire lost only ${spare} of spare seeds 6-15`);
  }
});
