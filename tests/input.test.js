import { test, assert, eq } from './harness.js';
import { createInput, keyAction } from '../js/input.js';
import { stepsForElapsed } from '../js/loop.js';
import { FRAME_MS } from '../js/constants.js';

test('input: a press is held until released and consumed once', () => {
  const i = createInput();
  i.press('jump');
  assert(i.isHeld('jump'));
  assert(i.consume('jump'));
  assert(!i.consume('jump'));
  i.release('jump');
  assert(!i.isHeld('jump'));
});

test('input: key auto-repeat while held does not create new presses', () => {
  const i = createInput();
  i.press('jump'); i.consume('jump');
  i.press('jump'); i.press('jump');
  assert(!i.consume('jump'));
  i.release('jump'); i.press('jump');
  assert(i.consume('jump'));
});

test('input: jump and fire can be held together (multi-touch)', () => {
  const i = createInput();
  i.press('jump'); i.press('action');
  assert(i.isHeld('jump') && i.isHeld('action'));
  assert(i.consume('action') && i.consume('jump'));
});

test('input: clear drops held and pending presses (window blur)', () => {
  const i = createInput();
  i.press('jump'); i.clear();
  assert(!i.isHeld('jump') && !i.consume('jump'));
});

test('input: keys map to actions; typing in a text box or on a button is ignored', () => {
  eq(keyAction({ code: 'Space', target: { tagName: 'CANVAS' } }), 'jump');
  eq(keyAction({ code: 'ArrowUp', target: null }), 'jump');
  eq(keyAction({ code: 'KeyW', target: {} }), 'jump');
  eq(keyAction({ code: 'KeyX', target: { tagName: 'BODY' } }), 'action');
  eq(keyAction({ code: 'KeyJ', target: {} }), 'action');
  eq(keyAction({ code: 'KeyP', target: {} }), 'pause');
  eq(keyAction({ code: 'Escape', target: {} }), 'pause');
  eq(keyAction({ code: 'KeyM', target: {} }), 'mute');
  eq(keyAction({ code: 'KeyQ', target: {} }), null);
  eq(keyAction({ code: 'Space', target: { tagName: 'INPUT' } }), null);
  eq(keyAction({ code: 'Space', target: { tagName: 'BUTTON' } }), null);
});

test('loop: one frame of time gives one step', () => {
  eq(stepsForElapsed(0, FRAME_MS).steps, 1);
});

test('loop: short frames accumulate', () => {
  let r = stepsForElapsed(0, 10);
  eq(r.steps, 0);
  r = stepsForElapsed(r.acc, 10);
  eq(r.steps, 1);
  assert(Math.abs(r.acc - (20 - FRAME_MS)) < 1e-9);
});

test('loop: a long pause (hidden tab) never fast-forwards more than 5 steps', () => {
  const r = stepsForElapsed(0, 30000);
  eq(r.steps, 5);
  eq(r.acc, 0);
});

test('input: arrow keys and A/D walk left and right', () => {
  const key = (code) => keyAction({ code, target: { tagName: 'CANVAS' } });
  eq([key('ArrowLeft'), key('KeyA'), key('ArrowRight'), key('KeyD')], ['left', 'left', 'right', 'right']);
});

test('input: C is the shield', () => {
  eq(keyAction({ code: 'KeyC', target: { tagName: 'CANVAS' } }), 'shield');
});

test('input: ↓ and S crouch', () => {
  eq(keyAction({ code: 'ArrowDown', target: { tagName: 'CANVAS' } }), 'crouch');
  eq(keyAction({ code: 'KeyS', target: { tagName: 'CANVAS' } }), 'crouch');
});
