import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step, fightAt } from './headless.js';
import { WEATHER, ICE_SLIDE, ICE_DECAY, viewEdgeX, weatherLabel, windNow } from '../js/weather.js';
import { PIP_MIN_X, PIP_X, PIP_W, W, PX_PER_M, WIND_MIN_X } from '../js/constants.js';
import { LEVEL_M } from '../js/levels.js';

function at(n, seed = 1) {
  const r = headless(seed);
  r.game.debug.jumpTo(n, 60);
  clearCourse(r.st);
  r.st.nextFightAt = Infinity;
  return r;
}

const jump = (r) => { r.input.press('jump'); step(r, 1); r.input.release('jump'); };

test('weather-play: each level has its row; jumpTo swaps it', () => {
  for (const n of [1, 4, 11, 20]) eq(at(n).st.weather.row, WEATHER[n - 1]);
});

test('weather-play: the weather has its own rng, and a run starting at level N has level N weather, label and tips', () => {
  const r = headless(1);
  const rng = r.st.rng;
  const before = rng();
  const a = headless(1); a.st.weatherRng(); a.st.weatherRng(); a.st.weatherRng();
  eq(a.st.rng(), before, 'drawing weather numbers does not move the run rng');
  const g = headless(1);
  g.game.start('Bot', 1, 12); g.game.update();
  eq(g.game.debug.state.weather.row, WEATHER[11]);
  eq(g.game.debug.state.levelPop.label, weatherLabel(12));
  const st = g.game.debug.state;
  eq([st.tips.wind, st.tips.fog, st.tips.ice], [true, true, true]);
  eq([st.tip.text, st.tipQueue.length], ['Wind pushes your jumps: watch the arrow', 2]);
  eq(headless(1).st.tip, null, 'level 1 shows no weather tip');
});

test('weather-play: level-ups show the weather line and each tip once', () => {
  const r = at(1);
  const st = r.st;
  r.game.debug.jumpTo(1, LEVEL_M - 2); st.nextFightAt = Infinity; clearCourse(st);
  step(r, 60);
  eq(st.level, 2);
  eq(st.weather.row, WEATHER[1]);
  eq(st.levelPop.label, weatherLabel(2));
  assert(/Wind pushes your jumps/.test(st.tip.text), 'the wind tip is up');
  eq(st.tips.wind, true);
  st.tip = null;
  r.game.debug.jumpTo(3, LEVEL_M - 2); st.nextFightAt = Infinity; clearCourse(st);
  step(r, 60);
  eq(st.level, 4);
  eq(st.tip, null, 'the wind tip is not shown twice');
});

test('weather-play: wind drifts Pip in the air only, by exactly the wind each airborne frame', () => {
  const r = at(4);
  const st = r.st;
  st.weather.wind = 0.6; st.weather.nextWind = null; st.weather.gustT = 1e9;
  const x0 = st.pip.x;
  step(r, 30);
  eq(st.pip.x, x0, 'no drift on the ground');
  jump(r);
  let air = 1;
  while (!st.pip.onGround && air < 200) { step(r, 1); air++; }
  assert(Math.abs(st.pip.x - (x0 + 0.6 * air)) < 0.6 * 2, `drift ${st.pip.x - x0} over ${air} air frames`);
});

// Final review I2: a headwind stops at WIND_MIN_X (PIP_X - 40), not at the walk limit, so it never
// parks Pip under the phone Jump button. Behind that line (walked there) it pushes him no further back;
// a tailwind stops at the walk limit as before.
test('weather-play: wind never pushes Pip past the walk limits, nor a headwind behind WIND_MIN_X', () => {
  eq(WIND_MIN_X, PIP_X - 40);
  const r = at(4);
  const st = r.st;
  st.weather.wind = -1; st.weather.nextWind = null; st.weather.gustT = 1e9;
  st.pip.x = PIP_MIN_X + 1;
  jump(r);
  for (let i = 0; i < 100 && !st.pip.onGround; i++) step(r, 1);
  eq(st.pip.x, PIP_MIN_X + 1, 'behind WIND_MIN_X a headwind holds him where he is');
  st.pip.x = WIND_MIN_X + 5;
  jump(r);
  for (let i = 0; i < 100 && !st.pip.onGround; i++) step(r, 1);
  eq(st.pip.x, WIND_MIN_X, 'a headwind stops at WIND_MIN_X');
  st.weather.wind = 1;
  st.pip.x = W / 2 - PIP_W - 1;
  jump(r);
  for (let i = 0; i < 100 && !st.pip.onGround; i++) step(r, 1);
  eq(st.pip.x, W / 2 - PIP_W, 'a tailwind stops at the right walk limit');
});

test('weather-play: at level 10 an idle Pip jumping through the headwind never drifts behind WIND_MIN_X; walking back still reaches PIP_MIN_X', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = at(10, seed);
    const st = r.st;
    let least = st.pip.x;
    for (let k = 0; k < 12; k++) { // the reviewer's drift run reached x 40 after 3-5 jumps
      jump(r);
      for (let i = 0; i < 100 && !st.pip.onGround; i++) { step(r, 1); least = Math.min(least, st.pip.x); }
      step(r, 2);
    }
    assert(windNow(st.weather) < 0, `seed ${seed}: level 10 blows a headwind`);
    assert(least >= WIND_MIN_X, `seed ${seed}: drifted back to x ${least.toFixed(1)}`);
    r.input.press('left');
    jump(r);
    step(r, 120);
    r.input.release('left');
    eq(st.pip.x, PIP_MIN_X, `seed ${seed}: walking back reaches the walk limit`);
  }
});

test('weather-play: ice slides Pip forward after landing, then stops', () => {
  const r = at(11);
  const st = r.st;
  jump(r);
  while (!st.pip.onGround) step(r, 1);
  const x0 = st.pip.x;
  step(r, 40);
  const slid = st.pip.x - x0;
  const expect = (ICE_SLIDE * ICE_SLIDE) / (2 * ICE_DECAY); // ~20.8 px
  assert(Math.abs(slid - expect) < 4, `slid ${slid.toFixed(1)} px`);
  eq(st.slide, 0);
});

test('weather-play: on ice the walk has momentum; off ice it is as before', () => {
  const r = at(11);
  const st = r.st;
  r.input.press('right');
  step(r, 1);
  assert(st.walkV > 0 && st.walkV < 0.4, `walk velocity after one frame: ${st.walkV}`);
  step(r, 40);
  assert(st.walkV > 0, 'still moving while the key is held');
  r.input.release('right');
  const x1 = st.pip.x;
  step(r, 1);
  assert(st.pip.x > x1, 'keeps sliding the frame after release');
  step(r, 60);
  eq(st.walkV, 0);
  const r2 = at(1);
  r2.input.press('right'); step(r2, 1); r2.input.release('right');
  const x2 = r2.st.pip.x; step(r2, 1);
  eq([r2.st.pip.x, r2.st.walkV], [x2, 0], 'no momentum off ice');
});

test('weather-play: effects are off in a fight from warn, mid-jump, and back after it', () => {
  const r = headless(1);
  const apple = fightAt(r, 12); // blizzard: wind, fog and ice
  const st = r.st;
  eq([st.weather.active, st.fight !== 'none'], [false, true]);
  const x0 = st.pip.x;
  st.weather.wind = 1; jump(r); step(r, 10);
  eq(st.pip.x, x0, 'no drift in a fight');
  apple.life = 0;
  for (let i = 0; i < 600 && st.fight !== 'none'; i++) step(r);
  eq(st.fight, 'none');
  step(r, 2);
  eq(st.weather.active, true);
});

test('weather-play: a fight that starts while Pip is airborne stops the drift that frame', () => {
  const r = at(4);
  const st = r.st;
  st.weather.wind = 0.8; st.weather.nextWind = null; st.weather.gustT = 1e9;
  jump(r); step(r, 3);
  assert(!st.pip.onGround && st.weather.active, 'airborne with the wind on');
  const x0 = st.pip.x;
  st.nextFightAt = 0; // the warning begins at the end of the next frame
  step(r, 1);
  eq(st.fight, 'warn');
  eq(st.weather.active, false, 'inactive as soon as the warning begins');
  const x1 = st.pip.x;
  assert(x1 > x0, 'that frame still drifted (the warning came after the move)');
  step(r, 3);
  eq(st.pip.x, x1, 'no drift once warned');
});

test('weather-play: a sky stage turns the weather off', () => {
  const r = at(12);
  const st = r.st;
  st.bonus = { x: 0, t: 0, clouds: [], coins: [] };
  r.game.update();
  eq(st.weather.active, false);
});

test('weather-play: the view edge sits vis past Pip\'s front, Infinity when clear', () => {
  const r = at(8);
  const st = r.st;
  eq(viewEdgeX(st.scrollX, st.pip, st.weather), st.scrollX + st.pip.x + st.pip.w + 560);
  eq(viewEdgeX(st.scrollX, st.pip, at(1).st.weather), Infinity);
  const t = at(14).st;
  t.weather.flash = 3;
  eq(viewEdgeX(t.scrollX, t.pip, t.weather), Infinity, 'lightning lifts the fog');
  eq(viewEdgeX(t.scrollX, t.pip, t.weather, { flash: false }), t.scrollX + t.pip.x + t.pip.w + 560, 'the robots ignore it');
  t.weather.active = false;
  eq(viewEdgeX(t.scrollX, t.pip, t.weather), Infinity, 'inactive: no edge');
});

// Levels up while airborne: Pip is mid-jump, one frame before the boundary of level `from`.
function levelUpMidJump(from, wind) {
  const r = at(from);
  const st = r.st;
  st.weather.wind = wind; st.weather.nextWind = null; st.weather.gustT = 1e9;
  jump(r); step(r, 2);
  st.scrollX = from * LEVEL_M * PX_PER_M - st.speed * 2;
  return r;
}

test('weather-play: a level-up in the air keeps the old wind until Pip lands (wind to none)', () => {
  const r = levelUpMidJump(16, 0.7);
  const st = r.st;
  let x = st.pip.x; let n = 0;
  while (st.level === 16) { step(r, 1); x = st.pip.x; n++; }
  assert(!st.pip.onGround, 'airborne at the level boundary');
  eq(st.level, 17);
  eq(st.weather.row, WEATHER[16]);
  eq(windNow(st.weather), 0.7, 'wind unchanged by the level-up');
  step(r, 1);
  assert(Math.abs(st.pip.x - (x + 0.7)) < 1e-9 || st.pip.onGround, `drift continues: ${st.pip.x - x}`);
  for (let i = 0; i < 200 && !st.pip.onGround; i++) { eq(windNow(st.weather), 0.7); step(r, 1); }
  assert(st.pip.onGround, 'landed');
  step(r, 2);
  eq(windNow(st.weather), 0, 'level 17 has no wind once Pip is down');
});

test('weather-play: a level-up in the air keeps the old wind until Pip lands (none to wind)', () => {
  const r = levelUpMidJump(17, 0);
  const st = r.st;
  while (st.level === 17) step(r, 1);
  assert(!st.pip.onGround, 'airborne at the level boundary');
  eq(st.level, 18);
  const pending = st.weather.nextWind;
  assert(pending !== null && pending !== 0, `the new level's wind waits (${pending})`);
  const x0 = st.pip.x;
  for (let i = 0; i < 200 && !st.pip.onGround; i++) { eq(windNow(st.weather), 0); step(r, 1); }
  assert(st.pip.onGround, 'landed');
  eq(st.pip.x, x0, 'no drift while the old (zero) wind held');
  step(r, 2);
  eq(windNow(st.weather), pending, 'the new wind applies after landing');
});

test('weather-play: a level-up on the ground takes the new wind at once', () => {
  const r = at(16);
  r.st.weather.wind = 0.7; r.st.weather.nextWind = null;
  r.st.scrollX = 16 * LEVEL_M * PX_PER_M - r.st.speed * 2;
  step(r, 6);
  eq(r.st.level, 17);
  eq(windNow(r.st.weather), 0);
});

test('weather-play: several tips at a level show one after another, each for its full time, each short enough for the canvas', () => {
  const g = headless(1);
  g.game.start('Bot', 1, 12); g.game.update();
  const st = g.game.debug.state;
  clearCourse(st); st.nextFightAt = Infinity; st.lives = 99;
  const seen = [];
  for (let i = 0; i < 1100; i++) {
    step(g, 1);
    if (st.tip && !st.levelPop && seen[seen.length - 1]?.text !== st.tip.text) seen.push({ text: st.tip.text, at: i });
    if (st.tip) assert(st.tip.text.length <= 45, `tip too long for the canvas: ${st.tip.text}`);
  }
  eq(seen.map((t) => t.text), ['Wind pushes your jumps: watch the arrow', 'Fog: hazards appear late', 'Ice: you slide when you land']);
  eq(st.tip, null, 'all three have run their course');
  assert(seen[1].at - seen[0].at >= 240, `the first tip lasted ${seen[1].at - seen[0].at} frames`);
});

test('weather-play: after a level-up the tip is on screen for its full 240 frames once the pop is gone', () => {
  const r = at(1);
  const st = r.st;
  r.game.debug.jumpTo(1, LEVEL_M - 2); clearCourse(st); st.nextFightAt = Infinity;
  let shown = 0;
  for (let i = 0; i < 600; i++) { step(r, 1); if (st.tip && !st.levelPop) shown++; }
  assert(shown >= 235 && shown <= 245, `tip visible for ${shown} frames`);
});

// Final review I1: in a run from level 1 the first bird and the first wind both come at level 2. On
// seeds 4 and 8 the bird arrives while the wind tip waits out the level pop. Every tip goes through
// one queue, and its time runs only while it is visible (the pop hides tips), so both get it all.
test('weather-play: from level 1, the wind tip and the crouch tip each show for their full time at level 2', () => {
  for (const seed of [4, 8]) {
    const r = headless(seed);
    const st = r.st;
    for (let n = 0; st.level < 2 && n < 20000; n++) { st.nextFightAt = Infinity; step(r, 1); }
    eq(st.level, 2, `seed ${seed}: reached level 2`);
    const shown = new Map();
    for (let i = 0; i < 1200; i++) {
      st.nextFightAt = Infinity;
      step(r, 1);
      if (st.tip && !st.levelPop) shown.set(st.tip.text, (shown.get(st.tip.text) ?? 0) + 1);
    }
    assert(st.tips.crouch, `seed ${seed}: no bird came, so the test proves nothing`);
    const wind = shown.get('Wind pushes your jumps: watch the arrow') ?? 0;
    const crouch = shown.get('↓ to crouch') ?? 0;
    assert(wind >= 238 && wind <= 242, `seed ${seed}: the wind tip was visible ${wind} frames`);
    assert(crouch >= 238 && crouch <= 242, `seed ${seed}: the crouch tip was visible ${crouch} frames`);
  }
});
