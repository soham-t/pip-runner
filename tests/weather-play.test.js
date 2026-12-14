import { test, assert, eq } from './harness.js';
import { headless, clearCourse, step, fightAt } from './headless.js';
import { WEATHER, ICE_SLIDE, ICE_DECAY, viewEdgeX, weatherLabel } from '../js/weather.js';
import { PIP_MIN_X, W } from '../js/constants.js';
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
  assert(/Wind/.test(st.tip.text) && /Fog/.test(st.tip.text) && /Ice/.test(st.tip.text), `tip: ${st.tip.text}`);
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

test('weather-play: wind never pushes Pip past the walk limits', () => {
  const r = at(4);
  const st = r.st;
  st.weather.wind = -1; st.weather.nextWind = null; st.weather.gustT = 1e9;
  st.pip.x = PIP_MIN_X + 1;
  jump(r);
  for (let i = 0; i < 100 && !st.pip.onGround; i++) step(r, 1);
  eq(st.pip.x, PIP_MIN_X);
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
