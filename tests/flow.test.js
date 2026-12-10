import { test, assert, eq } from './harness.js';
import { levelSpec, LEVEL_M } from '../js/levels.js';
import { headless, step } from './headless.js';

test('flow: crossing a level mark raises the level and celebrates; Pip never stops', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 10);
  let prev = r.st.scrollX;
  for (let i = 0; i < 240; i++) {
    step(r);
    assert(r.st.scrollX > prev, `Pip stopped at frame ${i}`);
    eq(r.game.phase, 'run');
    prev = r.st.scrollX;
  }
  eq(r.st.level, 2);
  assert(r.st.levelPop && r.st.levelPop.n === 2 && r.st.levelPop.name === 'Sunny Meadow', 'pop-up shows');
  step(r, 150);
  eq(r.st.levelPop, null, 'pop-up fades after 150 frames');
});

test('flow: speed eases up to the new level over 180 frames, never dropping', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 1);
  let last = r.st.speed;
  for (let i = 0; i < 260; i++) { step(r); assert(r.st.speed >= last - 1e-9, 'speed never drops'); last = r.st.speed; }
  eq(+r.st.speed.toFixed(6), levelSpec(2).speed);
});

test('flow: the backdrop crossfades only when the world changes', () => {
  const a = headless();
  a.game.debug.jumpTo(1, LEVEL_M - 1); step(a, 30);
  eq([a.st.theme, a.st.themeFrom], [0, null], 'level 1 → 2 keeps the Sunny Meadow');
  const b = headless();
  b.game.debug.jumpTo(2, LEVEL_M - 1); step(b, 30);
  eq([b.st.theme, b.st.themeFrom], [1, 0], 'level 2 → 3 fades into Sunset Hills');
  step(b, 120);
  eq(b.st.themeFrom, null, 'fade done after 120 frames');
});

test('flow: the level change waits while a fight is on', () => {
  const r = headless();
  r.game.debug.jumpTo(1, LEVEL_M - 1);
  r.st.fight = 'hold'; // anything but 'none'
  step(r, 60);
  eq(r.st.level, 1);
  r.st.fight = 'none';
  step(r);
  eq(r.st.level, 2);
});
