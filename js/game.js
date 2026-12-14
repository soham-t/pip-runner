import * as C from './constants.js';
import { createSeed, stepSeed, createCap, CAP_VX, CAP_RANGE, CAP_FLOAT_W } from './grow.js';
import { createBody, startJump, stepBody, aabb, punchBox, stomps, setSize, ledgeContact } from './physics.js';
import { createWorld, generateUntil, prune, BRICK_W, gapAt, supportsAt, clearHazardsBeyond, clearRange, layLanding, LANDING_CLEAR } from './world.js';
import { createBonus, bonusSupports, tickBonus, BONUS_FRAMES, driftClouds } from './bonus.js';
import { groundTopAt, faceHit, bobFloats, FLOAT_TOP } from './terrain.js';
import { createAttacks, attackStep, createBlob, shieldBox, BLOB_SPEED, createEnergy, tickEnergy, spendEnergy, createBottle, stepBottle, splashBox, SPLASH_R, createCapsule, GUN_TIERS, fireVolley, CAPSULE_FIRST, CAPSULE_EVERY, BOTTLE2_AHEAD, createRocket, ROCKET_Y } from './fight.js';
import { createApple, appleUpdate, appleBox, appleHit } from './apple.js';
import { computeScore } from './scores.js';
import { mulberry32, randInt } from './rng.js';
import * as art from './art.js';
import { stepFlyer, DUCK } from './flyers.js';
import { sfx } from './audio.js';
import { levelAt, levelStartX, levelSpec, LEVEL_M, LEVEL_COUNT, FIGHT_AT_M, fightAtM, bossCfg } from './levels.js';
import { drawScene, drawTerrain, drawLevelBackdrop, drawFlash } from './themes.js';
import {
  MAGNET_R, createPowers, grantPowerup, tickPowers, createCombo, comboMult, comboAdd, comboTick, comboReset,
} from './powerups.js';
import { createWeather, stepWeather, windNow, visNow, iceOn, weatherLabel, viewEdgeX, ICE_SLIDE, ICE_DECAY, ICE_WALK_ACCEL } from './weather.js';
import { introBeat, introEvents, INTRO_FRAMES, CASE_X } from './intro.js';

export { INTRO_FRAMES };
const WARN_MIN_FRAMES = 120;
const BANNER_FRAMES = 150;
const END_FRAMES = 70;
const SPEED_EASE = 180;
const THEME_FADE = 120;
const LOOK_WIND_STEP = 0.02; // px/frame per frame
const POP_FRAMES = 150;
const BREATHER = 180;
const CRASH = 120;
const VICTORY_FRAMES = 180;
const TIP_FRAMES = 240;
const GROW_FRAMES = 20;
const toFrames = (ms) => Math.round(ms / C.FRAME_MS);
const shrink = (b, n) => ({ x: b.x + n, y: b.y + n, w: b.w - 2 * n, h: b.h - 2 * n });

export function createGame(ctx, input, { onGameOver, onLevel }) {
  let s = null;

  const game = {
    paused: false,
    get phase() { return s ? s.phase : 'idle'; },
    debug: {
      get ctx() { return ctx; },
      get state() { return s; },
      score: () => runScore(),
      // Tests only: put Pip at `intoM` metres into level n, on a clear screen.
      jumpTo(n, intoM = 0) {
        const spec = levelSpec(n);
        s.level = n;
        s.scrollX = ((n - 1) * LEVEL_M + intoM) * C.PX_PER_M;
        s.speed = s.speedFrom = s.speedTo = spec.speed;
        s.speedT = SPEED_EASE;
        s.theme = spec.world; s.themeFrom = null;
        s.look = n; s.lookFrom = null; s.lookT = 0;
        s.fight = 'none'; s.apple = null; s.bullets = []; s.boss = null;
        s.weather = createWeather(s.weatherRng, n); s.slide = 0; s.walkV = 0;
        s.lookWind = windNow(s.weather) || 0;
        s.nextFightAt = nextFight(intoM < FIGHT_AT_M[0] ? n : n + 1);
        const w = s.world;
        for (const k of ['gaps', 'steps', 'obstacles', 'coins', 'platforms', 'items', 'doors']) w[k] = [];
        w.spawnHazards = true;
        w.nextX = s.scrollX + C.W;
      },
    },
    start(player, seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0, startLevel = 1) {
      s = newRun(player, seed, startLevel);
      game.paused = false;
      onLevel?.(startLevel);
    },
    skipIntro() { if (s && s.phase === 'intro') s.skip = true; },
    isFighting,
    canShield,
    update() {
      if (!s || game.paused) return;
      s.clock++;
      if (s.phase === 'intro') tickIntro();
      else if (s.phase === 'run') tickRun();
      else if (s.phase === 'dying' || s.phase === 'poisoned' || s.phase === 'victory') tickEnding();
    },
    render() { draw(); },
  };

  function newRun(player, seed, startLevel = 1) {
    const rng = mulberry32(seed);
    const n = startLevel;
    const spec = levelSpec(n); // the per-level fields below are all set from level n
    const st = {
      phase: n === 1 ? 'intro' : 'run', t: 0, clock: 0, skip: false, player, rng,
      world: createWorld(rng, { leveled: true, startLevel: n }),
      scrollX: levelStartX(n), speed: spec.speed,
      level: n, startLevel: n, theme: spec.world, themeFrom: null, themeT: 0, look: n, lookFrom: null, lookT: 0, lookWind: 0,
      speedFrom: spec.speed, speedTo: spec.speed, speedT: SPEED_EASE,
      levelPop: n === 1 ? null : { n, name: spec.worldName, t: 0 },
      pip: createBody(C.PIP_X, C.GROUND_Y - C.PIP_H, C.PIP_W, C.PIP_H),
      shots: [], capsules: [], gun: 0, capCd: Infinity, shielding: false, lives: C.LIVES, invuln: 0, punchT: 0, punchCd: 0, shotCd: 0, fireQueued: false,
      coins: 0, punched: 0, banknotes: 0, fights: 0,
      points: 0, powers: createPowers(), combo: createCombo(), comboPop: null,
      fight: 'none', fightT: 0, apple: null, fightLevel: n, boss: null, champion: false,
      bonus: null, bullets: [], notes: [], particles: [], banner: null, cause: null,
      prevFeet: C.GROUND_Y, squashes: [],
      crouching: false, slide: 0, walkV: 0,
      weatherRng: mulberry32((seed ^ 0x9e3779b9) >>> 0),
      energy: createEnergy(), tips: { shield: false, crouch: false, wind: false, fog: false, ice: false }, tip: null, tipQueue: [], big: false, growT: 0, seeds: [], caps: [],
    };
    st.nextFightAt = fightAtM(rng, n);
    st.weather = createWeather(st.weatherRng, n);
    st.lookWind = windNow(st.weather) || 0;
    if (n > 1) { st.levelPop.label = weatherLabel(n); weatherTips(st); }
    return st;
  }

  // The first time wind, fog or ice turns up in a run, say what it does (one at a time; a level with several queues them).
  function weatherTips(st) {
    const row = st.weather.row;
    const texts = [];
    for (const [key, on, text] of [
      ['wind', !!row.wind, 'Wind pushes your jumps: watch the arrow'],
      ['fog', !!row.vis, 'Fog: hazards appear late'],
      ['ice', row.ice, 'Ice: you slide when you land'],
    ]) {
      if (!on || st.tips[key]) continue;
      st.tips[key] = true;
      texts.push(text);
    }
    for (const text of texts) addTip(st, text); // one after another, so each fits the canvas
  }
  // Every tip, weather or move, goes through one queue: shown now, or after the one showing. A tip's
  // time runs only while it is visible, and the level pop hides tips, so a pop still up adds its frames.
  const popLeft = (st) => (st.levelPop ? POP_FRAMES - st.levelPop.t : 0);
  function addTip(st, text) {
    if (st.tip) st.tipQueue.push(text);
    else st.tip = { text, until: st.clock + popLeft(st) + TIP_FRAMES };
  }
  const clampX = (x) => Math.min(C.W / 2 - s.pip.w, Math.max(C.PIP_MIN_X, x));
  // Wind drift: a headwind never takes Pip behind WIND_MIN_X (nor further back if he walked there).
  const driftX = (x, wind) => clampX(wind < 0 ? Math.max(x + wind, Math.min(x, C.WIND_MIN_X)) : x + wind);
  // Effects run only in the run proper: never in a fight (from its warning on), a sky stage or the intro.
  const syncWeather = () => { s.weather.active = s.fight === 'none' && !s.bonus; };

  const distanceM = () => s.scrollX / C.PX_PER_M;
  // Books the fight of level n; there is none after the last level, where the boss takes over.
  const nextFight = (n) => (n <= LEVEL_COUNT ? fightAtM(s.rng, n) : Infinity);
  const pipBox = () => ({ x: s.pip.x, y: s.pip.y, w: s.pip.w, h: s.pip.h });
  // Score counts the distance run in this run, not the offset a later start level begins at.
  const runScore = () => computeScore({ ...totals(), distanceM: totals().distanceM - levelStartX(s.startLevel) / C.PX_PER_M });
  const totals = () => ({ coins: s.coins, punched: s.punched, banknotes: s.banknotes, fights: s.fights, points: s.points, distanceM: s.scrollX / C.PX_PER_M });

  function canShield() {
    return isFighting() && !!s.apple.cfg.shoots;
  }

  function isFighting() {
    return !!(s && s.fight === 'fight' && s.apple && (s.apple.state === 'enter' || s.apple.state === 'fight'));
  }

  // ---------- phases ----------
  function tickIntro() {
    s.t++;
    for (const e of introEvents(s.t)) sfx[e]?.();
    const pressed = input.consume('jump') || input.consume('action');
    if (pressed || s.skip || s.t >= INTRO_FRAMES) {
      s.phase = 'run';
      s.t = 0;
      input.clear();
    }
  }

  function tickRun() {
    s.t++;
    syncWeather();
    if (s.bonus) { tickBonusRun(); return; }
    stepWeather(s.weather, s.pip.onGround);
    const w = s.world;
    const p = s.pip;
    const prevBox = { x: s.scrollX + p.x, y: p.y, w: p.w, h: p.h }; // before this frame's move (ledges)
    easeSpeed();
    s.scrollX += s.speed;
    generateUntil(w, s.scrollX + C.W + 400);
    prune(w, s.scrollX - 200);

    const fighting = isFighting();
    if (input.consume('jump') && startJump(p, s.big ? C.BIG_JUMP_V : C.JUMP_V)) sfx.jump();
    const tapped = input.consume('action');
    if (s.punchT > 0) s.punchT--;
    if (s.punchCd > 0) s.punchCd--;
    if (s.shotCd > 0) s.shotCd--;
    s.shielding = tickEnergy(s.energy, canShield() && input.isHeld('shield'));
    if (fighting) { // Pip fires with or without the shield up (spec §4.2)
      if (tapped) s.fireQueued = true;
      if (s.shotCd === 0 && (s.fireQueued || input.isHeld('action'))) { fire(); s.fireQueued = false; }
    } else if (tapped && s.punchCd === 0) {
      s.punchT = toFrames(C.PUNCH_ACTIVE_MS);
      s.punchCd = toFrames(C.PUNCH_COOLDOWN_MS);
      sfx.punch();
    }

    walk((input.isHeld('right') ? 1 : 0) - (input.isHeld('left') ? 1 : 0));
    pushFromFaces();
    if (s.phase !== 'run') return;
    const left = s.scrollX + p.x;
    bobFloats(w, s.clock, p, left);
    s.prevFeet = p.y + p.h;
    const wasGround = p.onGround;
    stepBody(p, input.isHeld('jump'), supportsAt(w, left, left + p.w));
    const wind = windNow(s.weather);
    if (wind && !p.onGround) moveTo(driftX(p.x, wind));
    if (iceOn(s.weather)) {
      if (p.onGround && !wasGround) s.slide = ICE_SLIDE;
      if (s.slide > 0) { moveTo(clampX(p.x + s.slide)); s.slide = Math.max(0, s.slide - ICE_DECAY); }
    } else s.slide = 0;
    applyCrouch();
    solidLedges(prevBox);
    if (s.phase !== 'run') return;
    if (p.y > C.H) {
      liquidFx(gapAt(w, left + p.w / 2));
      if (!w.calm) { // once the boss is beaten a fall costs nothing
        loseLife(true);
        if (s.phase !== 'run') return;
      }
      respawn();
    }
    if (s.invuln > 0) s.invuln--;
    if (s.growT > 0) s.growT--;

    moveFlyers();
    collideObstacles();
    collectCoins();
    collectItems();
    updateSeeds();
    updateCaps();
    enterDoors();
    updateNotes();
    updateBullets();
    updateShots();
    updateCapsules();
    tickParticles();
    checkLevel();
    tickLevelFx();
    tickPowers(s.powers);
    comboTick(s.combo);
    if (s.comboPop && ++s.comboPop.t > 60) s.comboPop = null;
    checkBoss();
    updateFight();
    syncWeather(); // a fight that began this frame switches the weather off now, not next frame
    if (s.banner && s.banner.until !== null && s.clock > s.banner.until) s.banner = null;
    if (s.tip && s.clock > s.tip.until) { s.tip = null; if (s.tipQueue.length) addTip(s, s.tipQueue.shift()); }
  }

  function tickEnding() {
    tickParticles();
    if (s.phase === 'dying') {
      s.pip.vy = Math.min(s.pip.vy + 0.6, 14);
      s.pip.y += s.pip.vy;
    }
    s.t++;
    if (s.t >= (s.phase === 'victory' ? VICTORY_FRAMES : END_FRAMES)) {
      const cause = s.phase === 'victory' ? 'victory' : s.cause;
      s.phase = 'over';
      onGameOver({
        player: s.player, ...totals(), score: runScore(), level: s.level, startLevel: s.startLevel, champion: s.champion, endedAt: new Date().toISOString(),
      }, cause);
    }
  }

  // ---------- levels ----------
  function easeSpeed() {
    if (s.speedT < SPEED_EASE) {
      s.speedT++;
      s.speed = s.speedFrom + (s.speedTo - s.speedFrom) * (s.speedT / SPEED_EASE);
    } else s.speed = s.speedTo;
  }

  function checkLevel() {
    const target = levelAt(distanceM());
    if (target > s.level && s.fight === 'none' && !s.bonus) levelUp(target);
  }

  // At the last level mark (10 km) the course becomes the fortress arena for good, and the boss comes.
  function checkBoss() {
    if (s.boss || s.fight !== 'none' || distanceM() < LEVEL_COUNT * LEVEL_M) return;
    s.boss = { phase: 1 };
    const w = s.world;
    w.spawnHazards = false;
    clearHazardsBeyond(w, s.scrollX + C.W);
    s.fight = 'warn';
    s.fightT = 0;
    s.fightLevel = LEVEL_COUNT;
    s.banner = { text: "⚠ APPLE'S LAST STAND!", until: null };
    sfx.warn();
  }

  function startPhase(a, phase) {
    const cfg = bossCfg(phase);
    Object.assign(a, { state: 'fight', cfg, life: cfg.life, maxLife: cfg.life, armour: cfg.armour, maxArmour: cfg.armour, elapsed: 0 });
    a.atk = createAttacks(s.rng, cfg);
  }

  // The boss is beaten, so nothing may cost Pip the win: hazards that start ahead of his feet go,
  // no new ones are laid, and a fall into a pit he is already over respawns him for free.
  function calmCourse() {
    const w = s.world;
    const feet = s.scrollX + s.pip.x;
    w.calm = true;
    w.gaps = w.gaps.filter((g) => g.x <= feet);
    w.steps = []; w.obstacles = [];
    w.platforms = w.platforms.filter((p) => !p.pool || w.gaps.includes(p.pool));
  }

  function victory() {
    respawn(); // back at his usual spot, past any pit he was over...
    const p = s.pip;
    p.y = C.GROUND_Y - p.h; // ...standing on the ground with the briefcase
    p.vy = 0;
    p.onGround = true;
    s.points += C.POINTS.boss;
    s.champion = true;
    s.phase = 'victory';
    s.t = 0;
    s.shots = [];
    s.banner = { text: 'You got the briefcase back!  +5000', until: null };
    confetti();
    sfx.victory();
  }

  function levelUp(n) {
    const spec = levelSpec(n);
    s.level = n;
    s.speedFrom = s.speed;
    s.speedTo = spec.speed;
    s.speedT = 0;
    if (spec.world !== s.theme) { s.themeFrom = s.theme; s.theme = spec.world; s.themeT = 0; }
    if (n !== s.look) { s.lookFrom = s.look; s.look = n; s.lookT = 0; }
    s.weather = createWeather(s.weatherRng, n, s.weather); // the old wind holds until Pip lands
    s.levelPop = { n, name: spec.worldName, t: 0, label: weatherLabel(n) };
    if (s.tip) s.tip.until += POP_FRAMES; // the pop hides the tip showing now: it keeps its full time
    weatherTips(s);
    confetti();
    sfx.levelUp();
    onLevel?.(n);
  }

  function tickLevelFx() {
    if (s.levelPop && ++s.levelPop.t >= POP_FRAMES) s.levelPop = null;
    if (s.themeFrom !== null && ++s.themeT >= THEME_FADE) s.themeFrom = null;
    const lw = windNow(s.weather) || 0; // the drawn wind eases, so particles never jump at a gust or a fight
    s.lookWind += Math.max(-LOOK_WIND_STEP, Math.min(LOOK_WIND_STEP, lw - s.lookWind));
    if (s.lookFrom !== null && ++s.lookT >= THEME_FADE) s.lookFrom = null;
  }

  function confetti() {
    const colors = ['#ffd23f', '#ff5c8a', '#4ad7ff', '#7cff6b', '#ffffff'];
    for (let i = 0; i < 60; i++) {
      s.particles.push({ x: Math.random() * C.W, y: -10 - Math.random() * 60, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, life: 120, maxLife: 120, size: 6, color: colors[i % colors.length] });
    }
  }

  // ---------- run helpers ----------
  function loseLife(force) {
    if (!force && s.invuln > 0) return;
    if (s.big) setBig(false); // a fall into a pit or a pool costs a life and the size
    comboReset(s.combo);
    s.lives--;
    s.invuln = toFrames(C.INVULN_MS);
    sfx.hurt();
    if (s.lives <= 0) {
      s.phase = 'dying';
      s.t = 0;
      s.cause = force ? 'fall' : 'hit';
      s.pip.vy = -8;
      sfx.over();
    }
  }

  // One hit from the course or from Apple (spec §6.2): Big Pip shrinks back instead of losing a life.
  function hurt() {
    if (!s.big) { loseLife(false); return; }
    if (s.invuln > 0) return;
    setBig(false);
    s.invuln = toFrames(C.INVULN_MS);
    comboReset(s.combo);
    sfx.shrink();
  }

  // Move Pip along the screen. Apple's gap is measured from Pip, so shift it to keep Apple in place.
  function moveTo(x) {
    const dx = x - s.pip.x;
    s.pip.x = x;
    if (s.apple) s.apple.gap -= dx;
  }

  function walk(dir) {
    if (iceOn(s.weather)) { // on ice Pip's walk has momentum: it eases towards the key's speed
      const target = dir * C.PIP_WALK;
      s.walkV += Math.max(-ICE_WALK_ACCEL, Math.min(ICE_WALK_ACCEL, target - s.walkV));
      const x = clampX(s.pip.x + s.walkV);
      if (x !== s.pip.x + s.walkV) s.walkV = 0; // stopped by a walk limit
      moveTo(x);
    } else {
      s.walkV = 0;
      if (dir) moveTo(clampX(s.pip.x + dir * C.PIP_WALK));
    }
  }

  // Pip's box size for the pose he is in (spec §3).
  function pipSize(crouch) {
    if (s.big) return { w: C.BIG_W, h: crouch ? C.BIG_CROUCH_H : C.BIG_H };
    return { w: C.PIP_W, h: crouch ? C.CROUCH_H : C.PIP_H };
  }

  // Grows or shrinks Pip with his feet planted, with a flicker while it happens.
  function setBig(big) {
    s.big = big;
    s.growT = GROW_FRAMES;
    const { w, h } = pipSize(s.crouching);
    const dw = w - s.pip.w;
    setSize(s.pip, w, h);
    if (s.apple) s.apple.gap -= dw; // Apple stays where he is; his gap is measured from Pip's front
    if (s.pip.x > C.W / 2 - w) moveTo(C.W / 2 - w); // growing at the walk limit: pull back inside it
  }

  // Crouch while ↓ is held and Pip stands on something; stand up otherwise. Runs after the body
  // step, so landing with ↓ held crouches on that frame and a jump stands him up as he leaves.
  function applyCrouch() {
    const p = s.pip;
    s.crouching = input.isHeld('crouch') && p.onGround;
    const { w, h } = pipSize(s.crouching);
    if (p.w !== w || p.h !== h) setSize(p, w, h);
  }

  // ---------- points, combo, power-ups ----------
  function addPoints(base) { s.points += base * comboMult(s.combo.chain); }

  function comboStep() {
    if (!comboAdd(s.combo)) return;
    s.comboPop = { text: `×${comboMult(s.combo.chain)}!`, t: 0 };
    sfx.combo();
  }

  // A one-time help line (spec §3): shown the first time its moment comes in a run.
  function showTip(key, text) {
    if (s.tips[key]) return;
    s.tips[key] = true;
    addTip(s, text);
  }

  function addCoins(n) {
    s.coins += n;
    comboStep();
    addPoints(C.POINTS.coin * n);
  }

  function scorePunch(box, color) {
    s.punched++;
    comboStep();
    addPoints(C.POINTS.punch);
    burst(box, color);
    sfx.smash();
  }

  function collectItems() {
    const p = pipBox();
    for (const it of s.world.items) {
      if (it.taken || !aabb(p, { x: it.x - s.scrollX, y: it.y, w: it.w, h: it.h })) continue;
      it.taken = true;
      const got = grantPowerup(s.powers, it.kind, s.lives);
      s.lives = got.lives;
      if (got.coins) { s.coins += got.coins; s.points += got.coins * C.POINTS.coin; }
      sfx.powerup();
      sparkle(it.x - s.scrollX + 15, it.y + 15, '#ffffff');
    }
  }

  // ---------- bonus stage ----------
  function enterDoors() {
    if (s.fight !== 'none') return; // a door glimpsed mid-fight waits; the fight owns the screen
    const p = pipBox();
    const door = s.world.doors.find((d) => !d.used && aabb(p, { x: d.x - s.scrollX, y: d.y, w: d.w, h: d.h }));
    if (!door) return;
    door.used = true;
    s.bonus = createBonus(s.rng, s.speed, levelSpec(s.level).bonus);
    s.bullets = [];
    s.seeds = []; s.caps = [];
    s.punchT = 0;
    moveTo(C.PIP_X);
    s.pip.y = s.bonus.clouds[0].y - s.pip.h;
    s.pip.vy = 0;
    s.pip.onGround = true;
    sfx.door();
  }

  function tickBonusRun() {
    const b = s.bonus;
    const p = s.pip;
    easeSpeed();
    s.scrollX += s.speed; // distance keeps counting while Pip is up in the sky
    if (input.consume('jump') && startJump(p, s.big ? C.BIG_JUMP_V : C.JUMP_V)) sfx.jump();
    input.consume('action');
    walk((input.isHeld('right') ? 1 : 0) - (input.isHeld('left') ? 1 : 0));
    const left = b.x + p.x;
    driftClouds(b, p, left);
    stepBody(p, input.isHeld('jump'), bonusSupports(b, left, left + p.w));
    applyCrouch();
    const box = pipBox();
    for (const c of b.coins) {
      const sx = c.x - b.x;
      if (c.taken || sx < -20 || sx > C.W + 20) continue;
      if (aabb(box, { x: sx - C.COIN_R, y: c.y - C.COIN_R, w: C.COIN_R * 2, h: C.COIN_R * 2 })) {
        c.taken = true;
        addCoins(s.powers.double > 0 ? 2 : 1);
        sfx.coin();
        sparkle(sx, c.y, '#ffd23f');
      }
    }
    tickParticles();
    tickPowers(s.powers);
    comboTick(s.combo);
    tickLevelFx();
    if (s.comboPop && ++s.comboPop.t > 60) s.comboPop = null;
    if (tickBonus(b, s.speed) || p.y > C.H) endBonus();
  }

  // Back to the level at the matching distance: Pip drops from the top of the screen onto the
  // level's landing set (spec §5.2), with clear ground after it.
  function endBonus() {
    s.bonus = null;
    const w = s.world;
    moveTo(C.PIP_X);
    s.pip.y = -s.pip.h;
    s.pip.vy = 0;
    s.pip.onGround = false;
    const end = layLanding(w, s.scrollX + C.PIP_X, s.level, s.speed);
    // Everything that isn't the landing set goes, all the way to the end of the clear ground.
    clearRange(w, s.scrollX - 200, end + LANDING_CLEAR, (o) => o.landing);
    w.nextX = Math.max(w.nextX, s.scrollX + C.W + 200, end + LANDING_CLEAR);
  }

  // Step faces are solid: running into one shoves Pip back along the screen. Shoved off the left
  // edge, he loses a life and stands up again on top of that step at his usual spot.
  function pushFromFaces() {
    const p = s.pip;
    const left = s.scrollX + p.x;
    const face = faceHit(s.world, left, left + p.w, p.y + p.h);
    if (face === null) return;
    moveTo(face - s.scrollX - p.w);
    if (p.x >= -p.w / 2) return;
    loseLife(true);
    if (s.phase !== 'run') return;
    moveTo(C.PIP_X);
    p.y = groundTopAt(s.world, s.scrollX + p.x + p.w / 2) - p.h;
    p.vy = 0;
    p.onGround = true;
    if (s.apple && s.apple.state === 'fight') s.apple.gap = C.APPLE_START_GAP;
  }

  // Brick ledges are solid (spec §5.1): a head coming up under one stops there and falls back; a
  // body run into its front face is a hit and gets pushed back until it drops clear.
  function solidLedges(prev) {
    const p = s.pip;
    const ledges = s.world.platforms.filter((q) => q.solid && q.x - s.scrollX < C.W && q.x + q.w > s.scrollX);
    if (!ledges.length) return;
    const { bonk, face } = ledgeContact(ledges, prev, { x: s.scrollX + p.x, y: p.y, w: p.w, h: p.h });
    if (bonk) {
      p.y = bonk.y + bonk.h;
      p.vy = 0;
      p.holdFrames = C.MAX_JUMP_HOLD_FRAMES;
      sfx.hit();
      onBonk(bonk);
    }
    if (!face) return;
    moveTo(face.x - s.scrollX - p.w);
    if (p.vy < 0) p.vy = 0;
    hurt();
    if (s.phase !== 'run' || p.x >= -p.w / 2) return;
    loseLife(true); // shoved off the left edge, as with step faces
    if (s.phase !== 'run') return;
    moveTo(C.PIP_X);
    p.y = groundTopAt(s.world, s.scrollX + p.x + p.w / 2) - p.h;
    p.vy = 0;
    p.onGround = true;
  }

  // A brick row bonked from below anywhere: the glowing brick shatters, leaving a hole, and gives up
  // its seed (spec §6). Once it is gone the row is plain bricks and a bonk does nothing more.
  function onBonk(L) {
    if (!L.glow) return;
    const g = L.glow;
    s.seeds.push(createSeed(g.x + g.w / 2, L.y));
    const w = s.world;
    const i = w.platforms.indexOf(L);
    const piece = (x) => ({ x, y: L.y, w: BRICK_W, h: L.h, solid: L.solid, brick: true, glow: null });
    w.platforms.splice(i, 1, piece(L.x), piece(L.x + 2 * BRICK_W));
    sfx.powerup();
    for (let k = 0; k < 10; k++) {
      s.particles.push({ x: g.x + g.w / 2 - s.scrollX, y: L.y + L.h / 2, vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 3, life: 40, maxLife: 40, size: 7, color: k % 2 ? '#f2b632' : '#9a4a3a' });
    }
    sparkle(g.x + g.w / 2 - s.scrollX, L.y, '#ffe14a');
  }

  function updateSeeds() {
    const p = pipBox();
    for (const sd of s.seeds) {
      stepSeed(sd, supportsAt(s.world, sd.x, sd.x + sd.w), s.speed);
      if (sd.x + sd.w - s.scrollX < -20) sd.lost = true;
      if (sd.lost || !aabb(p, { x: sd.x - s.scrollX, y: sd.y, w: sd.w, h: sd.h })) continue;
      sd.lost = true;
      if (s.big) { s.points += C.POINTS.seed; sfx.powerup(); s.banner = { text: '+1000', until: s.clock + 60 }; continue; }
      setBig(true);
      sfx.grow();
      sparkle(s.pip.x + s.pip.w / 2, s.pip.y, '#7cff6b');
    }
    s.seeds = s.seeds.filter((sd) => !sd.lost);
  }

  // Sliding caps (spec 6.3): along the ground and over steps, knocking out Grumbles and barrels,
  // broken by walls and spikes, lost in pits, and a float in the first stretch of a pool.
  // The course scrolls, so the cap moves s.speed + CAP_VX in the world: CAP_VX ahead of Pip on screen.
  function updateCaps() {
    const w = s.world;
    for (const c of s.caps) {
      c.x += s.speed + CAP_VX;
      c.travel += CAP_VX;
      if (c.travel > CAP_RANGE) { c.gone = true; continue; }
      const g = gapAt(w, c.x + c.w / 2);
      if (g) {
        c.gone = true;
        if (g.kind === 'water' || g.kind === 'lava') capFloat(g);
        continue;
      }
      c.y = groundTopAt(w, c.x + c.w / 2) - c.h;
      for (const o of w.obstacles) {
        if (!o.alive || o.flyer || !aabb(c, o)) continue;
        if (o.type === 'grumble' || o.type === 'barrel') {
          o.alive = false;
          scorePunch({ x: o.x - s.scrollX, y: o.y, w: o.w, h: o.h }, '#8e44ad');
        } else { c.gone = true; break; }
      }
    }
    s.caps = s.caps.filter((c) => !c.gone);
  }

  // A cap reaching a pool floats between the bank and the first float, unless one already does.
  // Floats are fixed in the world like every other float, so Pip meets it as the course scrolls.
  function capFloat(pool) {
    const own = s.world.platforms.filter((q) => q.pool === pool);
    if (own.some((q) => q.kind === 'cap')) { sfx.splash(); return; }
    const first = Math.min(pool.x + pool.w, ...own.map((q) => q.x));
    const fw = Math.min(CAP_FLOAT_W, first - pool.x - 8);
    if (fw < 20) { sfx.splash(); return; }
    s.world.platforms.push({ x: pool.x + (first - pool.x - fw) / 2, y: FLOAT_TOP, w: fw, h: C.PLATFORM_H, kind: 'cap', bob: true, baseY: FLOAT_TOP, phase: 0, pool });
    sfx.splash();
  }

  function respawn() {
    const p = s.pip;
    const fellAt = s.scrollX + p.x + p.w / 2; // find the pit where he actually fell...
    const g = gapAt(s.world, fellAt) || s.world.gaps.filter((q) => q.x < fellAt).pop();
    moveTo(C.PIP_X); // ...then put him back at his usual spot, past that pit
    const center = s.scrollX + p.x + p.w / 2;
    if (g) s.scrollX += Math.max(0, g.x + g.w + 40 - center);
    p.y = groundTopAt(s.world, s.scrollX + p.x + p.w / 2) - p.h;
    p.vy = 0;
    p.onGround = true;
    if (s.apple && s.apple.state === 'fight') s.apple.gap = C.APPLE_START_GAP;
  }

  function liquidFx(g) {
    if (!g || !g.kind || g.kind === 'pit') return;
    const water = g.kind === 'water';
    burst({ x: s.pip.x, y: C.GROUND_Y - 20, w: s.pip.w, h: 20 }, water ? '#7fd3ff' : '#ff8a1a');
    (water ? sfx.splash : sfx.sizzle)();
  }

  function collideObstacles() {
    const fist = s.punchT > 0 ? punchBox(s.pip) : null;
    const boxOf = (o) => ({ x: o.x - s.scrollX, y: o.y, w: o.w, h: o.h });
    // Pass 1: barrels roll, punches and stomps land. A stomp moves Pip, so contacts come after it.
    for (const o of s.world.obstacles) {
      if (!o.alive) continue;
      if (o.type === 'barrel') {
        if (o.x - s.scrollX < C.W + 20) o.active = true;
        if (o.active) { o.x += o.vx; o.rot -= (s.speed + C.BARREL_ROLL) / C.BARREL_R; }
        if (groundTopAt(s.world, o.x) < C.GROUND_Y) { o.alive = false; continue; }
      }
      const box = boxOf(o);
      if (box.x > C.W || box.x + box.w < 0) continue;
      if (fist && o.punchable && aabb(fist, box)) {
        o.alive = false;
        scorePunch(box, o.type === 'wall' ? '#b5552b' : '#8e44ad');
        continue;
      }
      if (o.type === 'grumble' && stomps(s.prevFeet, { ...pipBox(), vy: s.pip.vy }, box)) {
        o.alive = false;
        s.squashes.push({ x: o.x, y: o.y, w: o.w, h: o.h, t: 0 });
        if (s.big) s.caps.push(createCap(o)); // Big Pip knocks its cap off
        s.pip.y = box.y - s.pip.h;
        s.pip.vy = C.STOMP_BOUNCE;
        s.pip.holdFrames = C.MAX_JUMP_HOLD_FRAMES; // a held jump must not stretch the bounce
        s.pip.onGround = false;
        scorePunch(box, '#8e44ad');
      }
    }
    // Pass 2: contacts, with Pip's box after any stomp.
    const p = pipBox();
    for (const o of s.world.obstacles) {
      if (!o.alive) continue;
      const box = boxOf(o);
      if (box.x > C.W || box.x + box.w < 0) continue;
      if (s.powers.star > 0 && aabb(shrink(p, 4), shrink(box, 4))) {
        o.alive = false;
        scorePunch(box, '#ffd23f');
        continue;
      }
      if (!o.hitPip && aabb(shrink(p, 4), shrink(box, 4))) {
        o.hitPip = true;
        if (o.punchable) { o.alive = false; burst(box, '#777777'); }
        hurt();
      }
    }
  }

  // Flyers move on their own (spec §5.2); the contact pass then treats them like any obstacle.
  function moveFlyers() {
    const mid = s.scrollX + s.pip.x + s.pip.w / 2;
    for (const o of s.world.obstacles) {
      if (!o.alive || !o.flyer) continue;
      stepFlyer(o, s.scrollX, mid, s.speed);
      if (o.type === 'rock' && !o.alive) { burst({ x: o.x - s.scrollX, y: o.y, w: o.w, h: o.h }, '#8a8070'); sfx.hit && sfx.hit(); }
      if (DUCK.has(o.type) && o.x - s.scrollX < C.W) showTip('crouch', '↓ to crouch');
    }
  }

  function collectCoins() {
    const p = pipBox();
    const cx = s.scrollX + p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    for (const c of s.world.coins) {
      if (c.taken) continue;
      if (s.powers.magnet > 0 && Math.hypot(c.x - cx, c.y - cy) < MAGNET_R) {
        const d = Math.hypot(c.x - cx, c.y - cy) || 1;
        const pull = Math.min(d, 12 + s.speed);
        c.x += ((cx - c.x) / d) * pull;
        c.y += ((cy - c.y) / d) * pull;
      }
      const sx = c.x - s.scrollX;
      if (sx < -20 || sx > C.W + 20) continue;
      if (aabb(p, { x: sx - C.COIN_R, y: c.y - C.COIN_R, w: C.COIN_R * 2, h: C.COIN_R * 2 })) {
        c.taken = true;
        addCoins(s.powers.double > 0 ? 2 : 1);
        sfx.coin();
        sparkle(sx, c.y, '#ffd23f');
      }
    }
  }

  function updateNotes() {
    const p = pipBox();
    for (const n of s.notes) {
      if (!n.landed) {
        n.vy += 0.4;
        n.x += n.vx;
        n.y += n.vy;
        if (!n.lost && n.y >= C.GROUND_Y - 8) {
          if (gapAt(s.world, n.x)) n.lost = true;
          else { n.y = C.GROUND_Y - 8; n.landed = true; }
        }
      }
      if (aabb(p, { x: n.x - s.scrollX - 11, y: n.y - 6, w: 22, h: 12 })) {
        n.taken = true;
        s.banknotes++;
        addPoints(C.POINTS.banknote);
        sfx.note();
        sparkle(n.x - s.scrollX, n.y, '#6fcf97');
      }
    }
    s.notes = s.notes.filter((n) => !n.taken && n.y < C.H + 20 && n.x - s.scrollX > -40);
  }

  function fire() {
    s.bullets.push(...fireVolley(s.gun, s.pip));
    s.shotCd = GUN_TIERS[s.gun].cd; // same rate whether tapping or holding
    sfx.shot();
  }

  function updateBullets() {
    for (const b of s.bullets) { b.x += C.BULLET_SPEED; if (b.vy) b.y += b.vy; }
    for (const b of s.bullets) { // the high Spread bullet can shoot a lobbed bottle out of the air
      if (!b.high || b.dead) continue;
      const hit = s.shots.find((sh) => sh.kind === 'bottle' && !sh.dead && aabb(b, sh));
      if (hit) { hit.dead = true; b.dead = true; sfx.clang(); sparkle(hit.x, hit.y, '#9fd8ff'); }
    }
    if (s.apple && s.apple.state === 'fight') {
      const ab = appleBox(s.apple, s.pip.x, s.pip.w);
      for (const b of s.bullets) {
        const res = !b.dead && aabb(b, ab) ? appleHit(s.apple, b.dmg ?? 1, b.push ?? 1) : false;
        if (res) {
          b.dead = true;
          if (res !== 'hit') plates(ab, res === 'armourBroken');
          s.notes.push({ x: s.scrollX + ab.x + ab.w / 2, y: ab.y + 40, vx: -1.5, vy: -6, landed: false, lost: false, taken: false });
          sfx.hit();
          sparkle(ab.x, b.y, '#ffd23f');
        }
      }
    }
    s.bullets = s.bullets.filter((b) => !b.dead && b.x < C.W);
  }

  // Steel plates fly off an armoured Apple; the last one breaks the armour for +50.
  function plates(ab, broken) {
    for (let i = 0; i < (broken ? 16 : 3); i++) {
      s.particles.push({ x: ab.x + 10, y: ab.y + 20 + Math.random() * 30, vx: 1 + Math.random() * 4, vy: -3 - Math.random() * 4, life: 40, maxLife: 40, size: 7, color: '#b8c0cc' });
    }
    if (!broken) return;
    s.points += C.POINTS.armour;
    s.banner = { text: 'Armour broken!  +50', until: s.clock + 90 };
    sfx.crack();
  }

  function throwShot(kind) {
    const ab = appleBox(s.apple, s.pip.x, s.pip.w);
    const at = s.pip.x + s.pip.w / 2;
    if (kind === 'blob') s.shots.push(createBlob(ab, s.apple.cfg.blobSpeed));
    else if (kind === 'bottle2') s.shots.push(createBottle(ab, at), createBottle(ab, at + BOTTLE2_AHEAD));
    else if (kind === 'rocketHigh' || kind === 'rocketLow') s.shots.push(createRocket(ab, kind === 'rocketHigh' ? 'high' : 'low'));
    else s.shots.push(createBottle(ab, at + randInt(s.rng, -20, 20)));
    sfx.appleShot();
  }

  // A hit from Apple's shots: a life or Big Pip's size (unless invulnerable) and, with it, a gun tier.
  function hurtByApple() {
    const lives = s.lives;
    const big = s.big;
    hurt();
    if (s.lives < lives || (big && !s.big)) s.gun = Math.max(0, s.gun - 1);
  }

  function updateShots() {
    const p = pipBox();
    const shield = s.shielding ? shieldBox(s.pip) : null;
    const block = (sh) => { sh.dead = true; sfx.clang(); sparkle(sh.x, sh.y, '#9fd8ff'); };
    for (const sh of s.shots) {
      if (sh.dead) continue; // popped by a bullet this frame
      if (sh.kind === 'rocket') {
        sh.x -= sh.vx;
        // The shield takes only a rocket that would also have hit Pip: a crouch dodges a high one.
        if (shield && aabb(shield, sh) && aabb(shrink(p, 4), sh)) { block(sh); spendEnergy(s.energy, C.ROCKET_SHIELD_COST); }
        else if (aabb(shrink(p, 4), sh)) { sh.dead = true; burst(sh, '#ff7a1a'); hurtByApple(); }
        continue;
      }
      if (sh.kind === 'blob') {
        sh.x -= sh.vx ?? BLOB_SPEED;
        if (shield && aabb(shield, sh)) block(sh);
        else if (aabb(shrink(p, 4), sh)) { sh.dead = true; burst(sh, '#2ecc71'); hurtByApple(); }
        continue;
      }
      const landed = stepBottle(sh);
      if (shield && aabb(shield, sh)) { block(sh); continue; }
      if (!landed) continue;
      sh.dead = true;
      const pipCx = p.x + p.w / 2;
      if (shield && Math.abs(sh.tx - pipCx) <= SPLASH_R + 30) { block(sh); continue; }
      burst({ x: sh.tx - 20, y: C.GROUND_Y - 30, w: 40, h: 20 }, '#2ecc71');
      sfx.splat();
      if (aabb(shrink(p, 4), splashBox(sh.tx))) hurtByApple();
    }
    s.shots = s.shots.filter((sh) => !sh.dead && sh.x + sh.w > -20);
  }

  function updateCapsules() {
    const p = pipBox();
    const cap = s.apple ? s.apple.cfg.gunCap ?? 0 : 0;
    for (const c of s.capsules) {
      c.x -= 3;
      if (!c.taken && aabb(p, c)) {
        c.taken = true;
        s.gun = Math.min(s.gun + 1, cap);
        sfx.power();
        sparkle(c.x, c.y, '#ffb347');
      }
    }
    s.capsules = s.capsules.filter((c) => !c.taken && c.x + c.w > -30);
  }

  function updateFight() {
    const w = s.world;
    if (s.fight === 'none') {
      if (distanceM() >= s.nextFightAt) {
        s.fightLevel = s.level;
        s.fight = 'warn';
        s.fightT = 0;
        w.spawnHazards = false;
        clearHazardsBeyond(w, s.scrollX + C.W);
        s.banner = { text: '⚠ APPLE IS BACK!', until: null };
        sfx.warn();
      }
    } else if (s.fight === 'warn') {
      s.fightT++;
      const pipFront = s.scrollX + s.pip.x - 10;
      const ahead = w.obstacles.some((o) => o.alive && o.x + o.w > pipFront)
        || w.platforms.some((p) => p.solid && p.x + p.w > pipFront) // a brick ledge would bonk every capsule jump
        || w.steps.some((q) => q.x + q.w > pipFront)
        || w.gaps.some((g) => (g.kind === 'water' || g.kind === 'lava') && g.x + g.w > pipFront);
      if (s.fightT >= WARN_MIN_FRAMES && !ahead) {
        s.fight = 'fight';
        s.apple = createApple(s.rng, s.boss ? bossCfg(s.boss.phase) : levelSpec(s.fightLevel).apple);
        if (s.apple.cfg.shoots) s.apple.atk = createAttacks(s.rng, s.apple.cfg);
        s.gun = 0; // every fight starts with the Blaster
        s.energy = createEnergy(); // a full shield for every fight; boss phases keep what is left
        if (s.apple.cfg.shoots) showTip('shield', 'Hold C to shield — you can still fire');
        s.capCd = s.apple.cfg.gunCap > 0 ? CAPSULE_FIRST : Infinity;
        s.banner = null;
      }
    } else if (s.fight === 'fight') {
      const a = s.apple;
      if (a.state === 'fight' && s.gun < (a.cfg.gunCap ?? 0) && --s.capCd <= 0) {
        s.capsules.push(createCapsule());
        s.capCd = randInt(s.rng, CAPSULE_EVERY[0], CAPSULE_EVERY[1]);
      }
      if (a.atk && a.state === 'fight') for (const kind of attackStep(a.atk, a.cfg, s.rng)) throwShot(kind);
      const ev = appleUpdate(a, s.pip.x, s.pip.w);
      if (ev.includes('reached')) {
        s.phase = 'poisoned';
        s.t = 0;
        s.cause = 'apple';
        burst(pipBox(), '#2ecc71');
        sfx.over();
        return;
      }
      if (ev.includes('flee')) {
        if (a.atk) { a.atk.aiming = false; a.atk.queue = []; }
        s.shots = [];
        s.fights++;
        s.points += C.POINTS.fight;
        sfx.laugh();
        s.banner = { text: 'Apple got away!  +100', until: s.clock + BANNER_FRAMES };
      }
      if (ev.includes('gone')) {
        s.fight = 'none';
        s.apple = null;
        s.bullets = [];
        s.shots = [];
        s.capsules = []; s.capCd = Infinity; s.gun = 0;
        w.spawnHazards = true;
        s.nextFightAt = nextFight(s.fightLevel + 1);
      }
      if (ev.includes('down')) { // the boss loses a phase: a breather and a capsule, or the crash
        s.shots = [];
        if (a.atk) { a.atk.queue = []; a.atk.aiming = false; }
        if (s.boss.phase < 3) {
          a.state = 'breather';
          a.breatherT = BREATHER;
          s.capsules.push(createCapsule());
          s.banner = { text: `Phase ${s.boss.phase + 1}!`, until: s.clock + 120 };
          sfx.laugh();
        } else {
          a.state = 'crash';
          a.crashT = CRASH;
          calmCourse();
          sfx.crash();
        }
      }
      if (ev.includes('ready')) { s.boss.phase++; startPhase(a, s.boss.phase); }
      if (ev.includes('crashed')) victory();
    }
  }

  function burst(box, color) {
    for (let i = 0; i < 14; i++) {
      s.particles.push({ x: box.x + box.w / 2, y: box.y + box.h / 2, vx: (Math.random() - 0.5) * 8, vy: -Math.random() * 7, life: 40, maxLife: 40, size: 6, color });
    }
  }

  function sparkle(x, y, color) {
    for (let i = 0; i < 6; i++) {
      s.particles.push({ x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 3, life: 20, maxLife: 20, size: 3, color });
    }
  }

  function tickParticles() {
    for (const q of s.particles) { q.x += q.vx; q.y += q.vy; q.vy += 0.3; q.life--; }
    s.particles = s.particles.filter((q) => q.life > 0);
    for (const q of s.squashes) q.t++;
    s.squashes = s.squashes.filter((q) => q.t < 30);
  }

  // ---------- drawing ----------
  function pipPose() {
    if (s.phase === 'poisoned') return 'poisoned';
    if (isFighting()) return 'gun';
    if (s.punchT > 0) return 'punch';
    if (!s.pip.onGround) return 'jump';
    return 'run';
  }

  function drawIntro() {
    const beat = introBeat(s.t);
    const { apple, pip } = beat;
    if (beat.briefcaseOnGround) art.drawBriefcase(ctx, CASE_X, C.GROUND_Y - 18);
    const box = { ...pipBox(), x: s.pip.x + pip.dx };
    art.drawPip(ctx, box, { pose: 'idle', t: s.clock });
    if (apple.visible) { // drawn after Pip so the slapping hand lands on his cheek
      art.drawApple(ctx, { x: apple.x, y: C.GROUND_Y - C.APPLE_H, w: C.APPLE_W, h: C.APPLE_H },
        { facing: apple.facing, t: apple.carrying ? s.clock : 0, briefcase: apple.carrying, slap: apple.slap });
    }
    if (pip.dazed) art.drawStars(ctx, box.x + box.w / 2, box.y - 6, s.clock);
    if (beat.burst) art.drawBurst(ctx, box.x - 10, box.y - 34, beat.burst);
    if (beat.speech?.who === 'apple') art.drawSpeech(ctx, apple.x - 10, C.GROUND_Y - C.APPLE_H - 10, beat.speech.text);
    if (beat.speech?.who === 'pip') art.drawSpeech(ctx, box.x + 10, box.y - 14, beat.speech.text);
    art.drawHint(ctx, 'Press any key or tap to skip');
  }

  function drawBonus() {
    const b = s.bonus;
    art.drawBonusSky(ctx, s.clock);
    for (const c of b.clouds) if (c.x - b.x + c.w > 0 && c.x - b.x < C.W) art.drawCloud(ctx, { x: c.x - b.x, y: c.y, w: c.w, h: c.h });
    for (const c of b.coins) if (!c.taken && c.x - b.x > -20 && c.x - b.x < C.W + 20) art.drawCoin(ctx, c.x - b.x, c.y, s.clock + c.x * 0.05);
    art.drawPip(ctx, pipBox(), { pose: s.pip.onGround ? 'run' : 'jump', t: s.clock, rainbow: s.powers.star > 0 });
    art.drawParticles(ctx, s.particles);
    art.drawHud(ctx, {
      score: runScore(), coins: s.coins, lives: Math.max(0, s.lives), distanceM: s.scrollX / C.PX_PER_M, level: s.level,
      combo: { chain: s.combo.chain, mult: comboMult(s.combo.chain) }, powers: s.powers,
    });
    if (s.comboPop) art.drawBanner(ctx, s.comboPop.text, s.clock);
    art.drawBonusTimer(ctx, 1 - b.t / BONUS_FRAMES);
    if (game.paused) art.drawPaused(ctx);
  }

  function draw() {
    if (!s) {
      drawLevelBackdrop(ctx, 1, 0, 0);
      drawTerrain(ctx, { gaps: [], steps: [], platforms: [] }, 0, 0, 0);
      return;
    }
    const sx = s.scrollX;
    const arena = s.fight !== 'none';
    const fade = s.themeFrom === null ? 1 : Math.min(1, s.themeT / THEME_FADE);
    const lookFade = s.lookFrom === null ? 1 : Math.min(1, s.lookT / THEME_FADE);
    drawScene(ctx, s.lookFrom, s.look, lookFade, sx, s.clock, s.lookWind);
    if (s.weather.active && s.weather.row.lightning && s.weather.flash > 0) drawFlash(ctx, s.weather.flash);
    if (fade < 1) {
      drawTerrain(ctx, s.world, sx, s.themeFrom, s.clock, arena);
      ctx.save(); ctx.globalAlpha = fade; drawTerrain(ctx, s.world, sx, s.theme, s.clock, arena); ctx.restore();
    } else drawTerrain(ctx, s.world, sx, s.theme, s.clock, arena);
    if (s.phase === 'intro') { drawIntro(); return; }
    if (s.bonus) { drawBonus(); return; }
    const onScreen = (x, w) => x + w > -40 && x < C.W + 40;
    for (const p of s.world.platforms) {
      if (!onScreen(p.x - sx, p.w)) continue;
      const box = { x: p.x - sx, y: p.y, w: p.w, h: p.h };
      if (p.brick) art.drawBrickRow(ctx, box, p.glow ? p.glow.x - sx : null, s.clock);
      else if (p.kind) art.drawFloat(ctx, box, p.kind); else art.drawPlatform(ctx, box);
    }
    for (const c of s.world.coins) {
      if (!c.taken && onScreen(c.x - sx, 0)) art.drawCoin(ctx, c.x - sx, c.y, s.clock + c.x * 0.05);
    }
    for (const it of s.world.items) {
      if (!it.taken && onScreen(it.x - sx, it.w)) art.drawPowerup(ctx, it.x - sx + it.w / 2, it.y + it.h / 2, it.kind, s.clock);
    }
    for (const sd of s.seeds) if (onScreen(sd.x - sx, sd.w)) art.drawSeed(ctx, { x: sd.x - sx, y: sd.y, w: sd.w, h: sd.h }, s.clock);
    for (const d of s.world.doors) if (!d.used && onScreen(d.x - sx, d.w)) art.drawSkyDoor(ctx, { x: d.x - sx, y: d.y, w: d.w, h: d.h }, s.clock);
    for (const o of s.world.obstacles) {
      if (!o.alive || !onScreen(o.x - sx, o.w)) continue;
      const b = { x: o.x - sx, y: o.y, w: o.w, h: o.h };
      if (o.type === 'spikes') art.drawSpikes(ctx, b);
      else if (o.type === 'barrel') art.drawBarrel(ctx, b, o.rot, o.skin);
      else if (o.type === 'wall') art.drawWall(ctx, b);
      else if (o.type === 'bird') art.drawBird(ctx, b, s.clock, s.theme);
      else if (o.type === 'bat') art.drawBat(ctx, b, s.clock, s.theme);
      else if (o.type === 'swooper') { art.drawDiveMark(ctx, b.x + b.w / 2); art.drawSwooper(ctx, b, s.clock, s.theme); }
      else if (o.type === 'rock') { if (o.t !== null) { art.drawShadow(ctx, b.x + b.w / 2); art.drawRock(ctx, b, s.theme); } }
      else art.drawGrumble(ctx, b, s.clock);
    }
    for (const q of s.squashes) if (onScreen(q.x - sx, q.w)) art.drawSquashedGrumble(ctx, { x: q.x - sx, y: q.y, w: q.w, h: q.h }, q.t);
    for (const c of s.caps) if (onScreen(c.x - sx, c.w)) art.drawCap(ctx, { x: c.x - sx, y: c.y, w: c.w, h: c.h }, s.clock);
    for (const n of s.notes) art.drawBanknote(ctx, n.x - sx, n.y, s.clock);
    for (const b of s.bullets) art.drawBullet(ctx, b);
    for (const sh of s.shots) {
      if (sh.kind === 'blob') art.drawBlob(ctx, sh, s.clock);
      else if (sh.kind === 'rocket') art.drawRocket(ctx, sh, s.clock);
      else { art.drawShadow(ctx, sh.tx); art.drawBottle(ctx, sh.x, sh.y); }
    }
    const next = s.apple && s.apple.atk && s.apple.atk.queue[0]; // a rocket on its way: warn at its height
    if (next && next.kind.startsWith('rocket')) art.drawRocketWarn(ctx, ROCKET_Y[next.kind === 'rocketHigh' ? 'high' : 'low'], s.clock);
    for (const c of s.capsules) art.drawCapsule(ctx, c, s.clock);
    if (s.apple) {
      art.drawApple(ctx, appleBox(s.apple, s.pip.x, s.pip.w), {
        facing: s.apple.state === 'flee' ? 'right' : 'left',
        t: s.clock,
        raised: s.apple.state === 'fight',
        carpet: true,
        glow: !!(s.apple.atk && s.apple.atk.aiming),
        armour: s.apple.maxArmour ? s.apple.armour / s.apple.maxArmour : 0,
        war: !!(s.apple.cfg && s.apple.cfg.boss),
        tilt: s.apple.tilt,
        briefcase: s.phase !== 'victory', // it fell out in the crash; Pip has it now
      });
    }
    const edge = viewEdgeX(sx, s.pip, s.weather);
    if (edge !== Infinity) art.drawFog(ctx, edge - sx, s.weather.row.look);
    let pbox = pipBox();
    if (s.growT > 0 && Math.floor(s.growT / 3) % 2) { // flicker between the two sizes while growing or shrinking
      const w = s.big ? C.PIP_W : C.BIG_W; const h = s.big ? C.PIP_H : C.BIG_H;
      pbox = { x: pbox.x, y: pbox.y + pbox.h - h, w, h };
    }
    art.drawPip(ctx, pbox, { pose: pipPose(), t: s.clock, flashing: s.invuln > 0 && s.phase === 'run', rainbow: s.powers.star > 0, gun: s.gun });
    if (s.phase === 'victory') art.drawBriefcase(ctx, s.pip.x + s.pip.w - 4, s.pip.y + 24);
    if (s.shielding) art.drawShield(ctx, shieldBox(s.pip), s.clock);
    art.drawParticles(ctx, s.particles);
    art.drawHud(ctx, {
      score: runScore(), coins: s.coins, lives: Math.max(0, s.lives), distanceM: sx / C.PX_PER_M, level: s.level,
      combo: { chain: s.combo.chain, mult: comboMult(s.combo.chain) }, powers: s.powers,
    }, {
      wind: windNow(s.weather), fog: visNow(s.weather) !== Infinity || (s.weather.active && !!s.weather.row.vis), ice: iceOn(s.weather),
    });
    if (canShield()) art.drawEnergy(ctx, s.energy.e / C.SHIELD_MAX, s.energy.locked);
    if (s.comboPop) art.drawBanner(ctx, s.comboPop.text, s.clock);
    if (isFighting() && s.apple.state === 'fight') {
      const a = s.apple;
      art.drawAppleLife(ctx, a.life / a.maxLife, {
        armour: a.maxArmour ? a.armour / a.maxArmour : null, phase: s.boss ? s.boss.phase : 0,
        gun: { tier: s.gun, name: GUN_TIERS[s.gun].name },
      });
    }
    if (s.banner) art.drawBanner(ctx, s.banner.text, s.clock);
    if (s.tip && !s.levelPop) art.drawTip(ctx, s.tip.text); // the level pop's weather line covers the tip's spot
    if (s.levelPop) art.drawLevelPop(ctx, s.levelPop.n, s.levelPop.name, s.levelPop.t, s.levelPop.label);
    if (game.paused) art.drawPaused(ctx);
  }

  return game;
}
