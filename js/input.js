export const KEYMAP = {
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'crouch', KeyS: 'crouch',
  KeyX: 'action', KeyJ: 'action',
  KeyC: 'shield',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};
const TYPING = new Set(['INPUT', 'TEXTAREA', 'BUTTON']);

export function keyAction(e) {
  if (TYPING.has(e.target?.tagName)) return null;
  return KEYMAP[e.code] ?? null;
}

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  return {
    press(a) { if (!held.has(a)) pressed.add(a); held.add(a); },
    release(a) { held.delete(a); },
    isHeld: (a) => held.has(a),
    consume(a) { const p = pressed.has(a); pressed.delete(a); return p; },
    clear() { held.clear(); pressed.clear(); },
  };
}

export function bindKeyboard(input, target = window) {
  target.addEventListener('keydown', (e) => {
    const a = keyAction(e);
    if (!a) return;
    e.preventDefault();
    input.press(a);
  });
  target.addEventListener('keyup', (e) => {
    const a = KEYMAP[e.code];
    if (a) input.release(a);
  });
  target.addEventListener('blur', () => input.clear());
}

export function bindTouchButton(input, el, action) {
  const down = (e) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    input.press(action);
    el.classList.add('down');
  };
  const up = (e) => {
    e.preventDefault();
    input.release(action);
    el.classList.remove('down');
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
