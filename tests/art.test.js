import { test, assert, eq } from './harness.js';
import * as art from '../js/art.js';

function canvas() {
  const c = document.createElement('canvas');
  c.width = 960; c.height = 540;
  return c.getContext('2d');
}
function painted(ctx, x, y, w, h) {
  const d = ctx.getImageData(x, y, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
  return false;
}

test('art: every sprite paints pixels where it is drawn', () => {
  const ctx = canvas();
  const pip = { x: 100, y: 100, w: 36, h: 56 };
  const cases = [
    ['sky door', (c) => art.drawSkyDoor(c, { x: 100, y: 100, w: 48, h: 64 }, 0)],
    ['cloud', (c) => art.drawCloud(c, { x: 100, y: 100, w: 160, h: 18 })],
    ['pip run', (c) => art.drawPip(c, pip, { pose: 'run', t: 0 })],
    ['pip idle', (c) => art.drawPip(c, pip, { pose: 'idle', t: 0 })],
    ['pip jump', (c) => art.drawPip(c, pip, { pose: 'jump', t: 0 })],
    ['pip punch', (c) => art.drawPip(c, pip, { pose: 'punch', t: 0 })],
    ['pip gun', (c) => art.drawPip(c, pip, { pose: 'gun', t: 0 })],
    ['pip poisoned', (c) => art.drawPip(c, pip, { pose: 'poisoned', t: 0 })],
    ['apple', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, raised: true })],
    ['apple fleeing', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'right', t: 3 })],
    ['poison blob', (c) => art.drawBlob(c, { x: 100, y: 100, w: 18, h: 14 }, 0)],
    ['armoured apple', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, carpet: true, armour: 1 })],
    ['capsule', (c) => art.drawCapsule(c, { x: 100, y: 100, w: 26, h: 26 }, 0)],
    ['power bullet', (c) => art.drawBullet(c, { x: 100, y: 110, w: 18, h: 9, power: true })],
    ['pip power gun', (c) => art.drawPip(c, pip, { pose: 'gun', t: 0, gun: 4 })],
    ['lobbed bottle', (c) => art.drawBottle(c, 100, 100)],
    ['shield bubble', (c) => art.drawShield(c, { x: 100, y: 100, w: 66, h: 76 }, 0)],
    ['apple aiming', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, carpet: true, glow: true })],
    ['apple on carpet', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 5, raised: true, carpet: true })],
    ['magic carpet', (c) => art.drawCarpet(c, 90, 150, 80, 7)],
    ['apple slapping', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, slap: 'hit', briefcase: false })],
    ['apple winding up', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, slap: 'windup', briefcase: false })],
    ['dizzy stars', (c) => art.drawStars(c, 118, 110, 9)],
    ['slap burst', (c) => art.drawBurst(c, 100, 110, 'SLAP!')],
    ['spikes', (c) => art.drawSpikes(c, { x: 100, y: 100, w: 60, h: 30 })],
    ['barrel', (c) => art.drawBarrel(c, { x: 100, y: 100, w: 44, h: 44 }, 0.5)],
    ['wall', (c) => art.drawWall(c, { x: 100, y: 100, w: 64, h: 170 })],
    ['grumble', (c) => art.drawGrumble(c, { x: 100, y: 100, w: 56, h: 160 }, 3)],
    ['squashed grumble', (c) => art.drawSquashedGrumble(c, { x: 100, y: 100, w: 56, h: 160 }, 0)],
    ['platform', (c) => art.drawPlatform(c, { x: 100, y: 100, w: 120, h: 16 })],
    ['log', (c) => art.drawFloat(c, { x: 100, y: 100, w: 80, h: 16 }, 'log')],
    ['lily pad', (c) => art.drawFloat(c, { x: 100, y: 100, w: 56, h: 16 }, 'pad')],
    ['pier', (c) => art.drawFloat(c, { x: 100, y: 100, w: 120, h: 16 }, 'pier')],
    ['crate float', (c) => art.drawFloat(c, { x: 100, y: 100, w: 52, h: 16 }, 'crate')],
    ['stone', (c) => art.drawFloat(c, { x: 100, y: 100, w: 56, h: 16 }, 'stone')],
    ['snowball', (c) => art.drawBarrel(c, { x: 100, y: 100, w: 44, h: 44 }, 0.3, 'snowball')],
    ['crate barrel', (c) => art.drawBarrel(c, { x: 100, y: 100, w: 44, h: 44 }, 0.3, 'crate')],
    ['coin', (c) => art.drawCoin(c, 120, 120, 0)],
    ['banknote', (c) => art.drawBanknote(c, 120, 120, 0)],
    ['magnet', (c) => art.drawPowerup(c, 115, 115, 'magnet', 0)],
    ['double coins', (c) => art.drawPowerup(c, 115, 115, 'double', 0)],
    ['star', (c) => art.drawPowerup(c, 115, 115, 'star', 0)],
    ['heart', (c) => art.drawPowerup(c, 115, 115, 'heart', 0)],
    ['bullet', (c) => art.drawBullet(c, { x: 110, y: 110, w: 12, h: 5 })],
    ['briefcase', (c) => art.drawBriefcase(c, 110, 110)],
    ['bottle', (c) => art.drawBottle(c, 110, 110)],
    ['boss on war carpet', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, carpet: true, war: true })],
    ['crashing carpet', (c) => art.drawApple(c, { x: 100, y: 100, w: 44, h: 80 }, { facing: 'left', t: 0, carpet: true, war: true, tilt: 0.4 })],
  ];
  for (const [name, draw] of cases) {
    ctx.clearRect(0, 0, 960, 540);
    draw(ctx);
    assert(painted(ctx, 80, 80, 160, 200), `${name} drew nothing`);
  }
});

test('art: background, ground with a visible gap, and HUD all draw', () => {
  const ctx = canvas();
  art.drawBackground(ctx, 1234, 10);
  art.drawGround(ctx, 1000, [{ x: 1300, w: 100 }]);
  const gapPx = ctx.getImageData(350, 500, 1, 1).data.join();
  const groundPx = ctx.getImageData(100, 500, 1, 1).data.join();
  assert(gapPx !== groundPx, 'gap should look different from ground');
  art.drawHud(ctx, { score: 1234, coins: 12, lives: 2, distanceM: 345.6 });
  art.drawAppleLife(ctx, 0.5);
  art.drawBanner(ctx, 'APPLE IS BACK!', 30);
  art.drawSpeech(ctx, 200, 200, 'Stop, thief!');
  art.drawHint(ctx, 'Press any key');
  art.drawParticles(ctx, [{ x: 10, y: 10, size: 4, color: '#f00', life: 5, maxLife: 10 }]);
  art.drawPaused(ctx);
  assert(painted(ctx, 0, 0, 960, 540));
});

test('art: Apple life bar is full at the start and drains from the right', () => {
  const at = (frac) => {
    const ctx = canvas();
    art.drawAppleLife(ctx, frac);
    return [...ctx.getImageData(610, 47, 1, 1).data]; // near the right end of the bar
  };
  const full = at(1);
  const low = at(0.25);
  assert(full[1] > 150 && full[3] === 255, `full bar should be bright green at its right end, got ${full}`);
  assert(low[1] < 100, `a quarter-full bar should be empty at its right end, got ${low}`);
});

test('art: the armour bar covers the life bar in steel and shrinks as plates come off', () => {
  const full = canvas(); art.drawAppleLife(full, 1, { armour: 1 });
  const half = canvas(); art.drawAppleLife(half, 1, { armour: 0.5 });
  // the bar spans x 330..630; sample inside it (the brief's x=700 is off the bar)
  const steel = (ctx, x) => { const d = ctx.getImageData(x, 47, 1, 1).data; return d[3] > 200 && Math.abs(d[0] - d[1]) < 25 && Math.abs(d[1] - d[2]) < 25 && d[0] > 100; };
  assert(steel(full, 600), 'steel all the way at full armour');
  assert(!steel(half, 600) && steel(half, 400), 'half armour: steel only on the left');
});

test('art: a lobbed bottle casts a shadow on the ground', () => {
  const c = canvas();
  art.drawShadow(c, 115);
  assert(painted(c, 85, 440, 60, 30), 'shadow drew nothing');
});

test('art: each gun tier looks different', () => {
  const pip = { x: 100, y: 100, w: 36, h: 56 };
  const looks = [0, 1, 2, 3, 4].map((gun) => {
    const ctx = canvas();
    art.drawPip(ctx, pip, { pose: 'gun', t: 0, gun });
    return Array.from(ctx.getImageData(120, 110, 70, 40).data).join(',');
  });
  eq(new Set(looks).size, 5, 'five different guns');
});

test('art: the life bar carries a gun tier badge, and it changes with the tier', () => {
  const region = (gun) => {
    const ctx = canvas();
    art.drawAppleLife(ctx, 1, gun === null ? {} : { gun });
    return Array.from(ctx.getImageData(180, 14, 150, 50).data).join(',');
  };
  const none = region(null);
  const double = region({ tier: 2, name: 'Double' });
  const power = region({ tier: 4, name: 'Power' });
  assert(double !== none, 'the badge is painted left of the bar');
  assert(double !== power, 'the badge shows the tier');
});

test('art: a crouched Pip is drawn squashed from his feet', () => {
  const draw = (box) => { const ctx = canvas(); art.drawPip(ctx, box, { pose: 'run', t: 0 }); return ctx; };
  const stand = draw({ x: 100, y: 100, w: 36, h: 56 });
  const crouch = draw({ x: 100, y: 122, w: 36, h: 34 });
  assert(painted(stand, 80, 96, 80, 14), 'standing: his head is up top');
  assert(!painted(crouch, 80, 90, 80, 24), 'crouched: nothing up there');
  assert(painted(crouch, 80, 122, 80, 34), 'crouched: drawn in his box');
});

test('art: the shield energy bar and the tip banner draw; a locked bar looks different', () => {
  const on = canvas(); art.drawEnergy(on, 1, false);
  const off = canvas(); art.drawEnergy(off, 1, true);
  assert(painted(on, 820, 80, 120, 16), 'energy bar drew nothing');
  const px = (ctx) => Array.from(ctx.getImageData(900, 86, 1, 1).data).join();
  assert(px(on) !== px(off), 'locked bar is grey');
  const t = canvas(); art.drawTip(t, 'Hold C to shield');
  assert(painted(t, 300, 236, 360, 40), 'tip drew nothing');
});

test('art: a rocket and its warning marker draw', () => {
  const c = canvas(); art.drawRocket(c, { x: 100, y: 120, w: 44, h: 18 }, 0);
  assert(painted(c, 90, 110, 80, 40), 'rocket drew nothing');
  const m = canvas(); art.drawRocketWarn(m, 396, 0);
  assert(painted(m, 900, 380, 60, 50), 'warning marker drew nothing');
});

test('art: every flyer draws, in every world', () => {
  for (let world = 0; world < 10; world++) {
    for (const [name, draw] of [
      ['bird', (c) => art.drawBird(c, { x: 100, y: 100, w: 34, h: 40 }, 3, world)],
      ['bat', (c) => art.drawBat(c, { x: 100, y: 100, w: 34, h: 18 }, 3, world)],
      ['swooper', (c) => art.drawSwooper(c, { x: 100, y: 100, w: 40, h: 34 }, 3)],
      ['rock', (c) => art.drawRock(c, { x: 100, y: 100, w: 40, h: 40 })],
    ]) {
      const ctx = canvas(); draw(ctx);
      assert(painted(ctx, 80, 80, 90, 80), `${name} (world ${world}) drew nothing`);
    }
  }
});

test('art: the power brick glows until cracked; the seed draws; big Pip is drawn bigger', () => {
  const row = (glow) => { const c = canvas(); art.drawBrickRow(c, { x: 100, y: 100, w: 144, h: 32 }, glow, 0); return Array.from(c.getImageData(150, 104, 40, 24).data).join(); };
  assert(row(148) !== row(null), 'the glowing brick looks different');
  const s = canvas(); art.drawSeed(s, { x: 100, y: 100, w: 24, h: 24 }, 0);
  assert(painted(s, 90, 90, 50, 50), 'seed drew nothing');
  const big = canvas(); art.drawPip(big, { x: 100, y: 64, w: 49, h: 76 }, { pose: 'run', t: 0 });
  assert(painted(big, 90, 54, 80, 16), 'big Pip reaches up to his taller box');
});

test('art: the sliding cap and the cap float draw', () => {
  const c = canvas(); art.drawCap(c, { x: 100, y: 100, w: 44, h: 22 }, 0);
  assert(painted(c, 90, 90, 70, 40), 'cap drew nothing');
  const f = canvas(); art.drawFloat(f, { x: 100, y: 100, w: 56, h: 16 }, 'cap');
  assert(painted(f, 90, 90, 80, 40), 'cap float drew nothing');
});
