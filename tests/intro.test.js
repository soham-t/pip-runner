import { test, assert, eq } from './harness.js';
import { introBeat, introEvents, INTRO_FRAMES, SLAP_FRAME, GRAB_FRAME } from '../js/intro.js';
import { W, APPLE_W } from '../js/constants.js';

const frames = Array.from({ length: INTRO_FRAMES + 1 }, (_, t) => t);

test('intro: Apple is on screen from the very first frame, next to the briefcase', () => {
  const b = introBeat(0);
  assert(b.apple.x >= 0 && b.apple.x + APPLE_W <= W, `Apple at x=${b.apple.x} is off screen`);
  eq([b.apple.carrying, b.briefcaseOnGround, b.apple.facing], [false, true, 'left']);
  eq(b.speech?.who, 'apple');
});

test('intro: Apple slaps Pip, who staggers back seeing stars', () => {
  const before = introBeat(SLAP_FRAME - 1);
  const at = introBeat(SLAP_FRAME);
  eq(before.apple.slap, 'windup', 'Apple raises his hand just before the slap');
  eq(at.apple.slap, 'hit', 'the hand lands on the slap frame');
  eq(introBeat(SLAP_FRAME - 20).apple.slap, null);
  eq(at.burst, 'SLAP!');
  const after = introBeat(SLAP_FRAME + 15);
  assert(after.pip.dx < 0, 'Pip is knocked back');
  assert(after.pip.dazed, 'Pip sees stars');
  eq(introBeat(SLAP_FRAME - 20).burst, null);
});

test('intro: the briefcase is only taken after the slap, then Apple runs off to the right', () => {
  for (const t of frames) {
    const b = introBeat(t);
    assert(b.apple.carrying === (t >= GRAB_FRAME), `carrying wrong at frame ${t}`);
    assert(b.briefcaseOnGround === !b.apple.carrying, `briefcase drawn twice or not at all at frame ${t}`);
  }
  assert(GRAB_FRAME > SLAP_FRAME);
  const end = introBeat(INTRO_FRAMES);
  assert(!end.apple.visible && end.apple.x > W, 'Apple has left the screen by the end');
  eq(end.apple.facing, 'right');
  eq([end.speech?.who, end.speech?.text], ['pip', 'Stop, thief!']);
  eq([end.pip.dx, end.pip.dazed], [0, false], 'Pip has recovered');
});

test('intro: the slap and the laugh each sound exactly once, slap first', () => {
  const heard = frames.flatMap((t) => introEvents(t).map((e) => [e, t]));
  eq(heard.map(([e]) => e), ['slap', 'laugh']);
  assert(heard[0][1] === SLAP_FRAME && heard[1][1] >= GRAB_FRAME);
});
