// Spec §5: on touch screens the left thumb moves (◀ ▶ ▼ Jump), the right thumb acts (Punch, Shield).
import { test, assert } from './harness.js';

const SIZES = [[960, 540], [812, 375], [667, 375], [1024, 768]];
const IDS = ['t-left', 't-right', 't-crouch', 't-jump', 't-action', 't-shield'];

function frame(w, h) {
  return new Promise((resolve) => {
    const f = document.createElement('iframe');
    f.style.cssText = `position:absolute;left:-5000px;top:0;width:${w}px;height:${h}px;border:0`;
    f.src = '../index.html';
    f.onload = () => resolve(f);
    document.body.appendChild(f);
  });
}
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test('layout: touch buttons — no overlaps, Jump left half, Punch right half, Pip uncovered, ≥ 44 px', async () => {
  for (const [w, h] of SIZES) {
    const f = await frame(w, h);
    const doc = f.contentDocument;
    doc.body.classList.add('touch');
    doc.getElementById('t-shield').classList.remove('hidden');
    const r = Object.fromEntries(IDS.map((id) => [id, doc.getElementById(id).getBoundingClientRect()]));
    for (let i = 0; i < IDS.length; i++) for (let j = i + 1; j < IDS.length; j++) {
      assert(!overlap(r[IDS[i]], r[IDS[j]]), `${w}x${h}: ${IDS[i]} overlaps ${IDS[j]}`);
    }
    for (const id of IDS) assert(r[id].width >= 44 && r[id].height >= 44, `${w}x${h}: ${id} smaller than 44 px`);
    assert(r['t-jump'].right <= w / 2, `${w}x${h}: Jump is not in the left half`);
    assert(r['t-action'].left >= w / 2, `${w}x${h}: Punch is not in the right half`);
    const c = doc.getElementById('game').getBoundingClientRect();
    const k = c.width / 960;
    const pip = { left: c.left + 180 * k, right: c.left + 216 * k, top: c.top + 404 * k, bottom: c.top + 460 * k };
    assert(!overlap(r['t-jump'], pip), `${w}x${h}: Jump covers Pip`);
    f.remove();
  }
});
