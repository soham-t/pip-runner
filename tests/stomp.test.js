import { test, assert, eq } from './harness.js';
import { headless, clearCourse } from './headless.js';
import { stomps } from '../js/physics.js';
import { comboMult } from '../js/powerups.js';
import { GROUND_Y, GRUMBLE_W, GRUMBLE_H, PIP_W, PIP_H, STOMP_BOUNCE, POINTS } from '../js/constants.js';

function setUp() {
  const r = headless(1);
  r.game.debug.jumpTo(4, 100);
  const st = r.st;
  clearCourse(st);
  st.nextFightAt = Infinity;
  st.lives = 3;
  st.invuln = 0;
  return { r, st };
}

// A Grumble whose box sits at screen x `sx` once this frame's scroll has happened.
function grumbleAt(st, sx) {
  const o = { type: 'grumble', x: st.scrollX + st.speed + sx, y: GROUND_Y - GRUMBLE_H, w: GRUMBLE_W, h: GRUMBLE_H, alive: true, hitPip: false, punchable: true };
  st.world.obstacles.push(o);
  return o;
}

// Pip falling at vy with his feet `above` px over a Grumble centred under him.
function dropOnto(st, above, vy) {
  const o = grumbleAt(st, st.pip.x + PIP_W / 2 - GRUMBLE_W / 2);
  st.pip.y = o.y - PIP_H - above;
  st.pip.vy = vy;
  st.pip.onGround = false;
  return o;
}

test('stomp: the rule needs falling, feet crossing the top this frame, and the centre over the body', () => {
  const o = { x: 100, y: 300, w: 56, h: 160 };
  const pip = (x, feet, vy) => ({ x, y: feet - 56, w: 36, h: 56, vy });
  assert(stomps(296, pip(110, 303, 6), o), 'a clean stomp');
  assert(!stomps(296, pip(110, 303, -2), o), 'rising');
  assert(!stomps(296, pip(60, 303, 6), o), 'centre left of the body');
  assert(!stomps(296, pip(140, 303, 6), o), 'centre right of the body');
  assert(!stomps(320, pip(110, 330, 6), o), 'already below the top last frame');
  assert(!stomps(280, pip(110, 290, 6), o), 'not down to the top yet');
  assert(stomps(307, pip(110, 312, 5), o), 'up to 8 px below the top still counts');
});

test('stomp: falling onto a Grumble squashes it, bounces Pip and scores like a punch', () => {
  const { r, st } = setUp();
  const o = dropOnto(st, 4, 6);
  const points = st.points;
  const punched = st.punched;
  const chain = st.combo.chain;
  r.game.update();
  eq(o.alive, false, 'squashed');
  eq(st.pip.vy, STOMP_BOUNCE, 'bounced');
  eq(st.lives, 3, 'no life lost');
  eq(st.punched, punched + 1, 'counts as a punch');
  eq(st.combo.chain, chain + 1, 'counts toward the combo');
  eq(st.points - points, POINTS.punch * comboMult(st.combo.chain), 'scored like a punch');
  eq(st.squashes.length, 1, 'squash animation');
});

test('stomp: running into a Grumble from the side still costs a life', () => {
  const { r, st } = setUp();
  grumbleAt(st, st.pip.x + st.pip.w - 12);
  r.game.update();
  eq(st.lives, 2);
});

test('stomp: rising into a Grumble does not squash it, it hurts', () => {
  const { r, st } = setUp();
  const o = grumbleAt(st, st.pip.x + PIP_W / 2 - GRUMBLE_W / 2);
  st.pip.y = o.y - PIP_H + 20;
  st.pip.vy = -6;
  st.pip.onGround = false;
  const punched = st.punched;
  r.game.update();
  eq([st.lives, st.punched], [2, punched]);
});

test('stomp: with the star on, a stomp squashes once and scores once', () => {
  const { r, st } = setUp();
  st.powers.star = 100;
  dropOnto(st, 4, 6);
  const punched = st.punched;
  r.game.update();
  eq([st.punched, st.pip.vy, st.lives], [punched + 1, STOMP_BOUNCE, 3]);
});

test('stomp: the squash animation runs 30 frames and is gone', () => {
  const { r, st } = setUp();
  dropOnto(st, 4, 6);
  r.game.update();
  for (let i = 0; i < 29; i++) r.game.update();
  eq(st.squashes.length, 0);
});

// Frames of flight after a stomp until Pip is back on the ground; returns the highest rise in px.
function bounceRise(held, holdFrames) {
  const { r, st } = setUp();
  dropOnto(st, 4, 6);
  st.pip.holdFrames = holdFrames;
  if (held) r.input.press('jump');
  const startY = st.pip.y;
  r.game.update();
  let top = st.pip.y;
  for (let i = 0; i < 80 && !st.pip.onGround; i++) { r.game.update(); top = Math.min(top, st.pip.y); }
  return startY - top;
}

test('stomp: the bounce is the same height with jump held or released, however long the last jump was held', () => {
  const released = bounceRise(false, 0);
  eq(bounceRise(true, 6), released, 'held after a short tapped jump');
  eq(bounceRise(true, 0), released, 'held, holdFrames 0');
  eq(bounceRise(true, 12), released, 'held after a full hold');
});

test('stomp: two overlapping Grumbles, stomping the later one, bounce off it and hurt nothing', () => {
  const { r, st } = setUp();
  const a = dropOnto(st, 4, 6);
  const b = { ...a, x: a.x + 20 };
  st.world.obstacles.push(b);
  // Pip's centre is over both; the stomp pass squashes them before any contact check
  r.game.update();
  eq(st.lives, 3, 'no life lost');
});
