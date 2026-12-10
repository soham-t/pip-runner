import { FRAME_MS } from './constants.js';

export function stepsForElapsed(acc, elapsedMs, stepMs = FRAME_MS, maxSteps = 5) {
  let total = acc + Math.min(elapsedMs, 250);
  let steps = Math.floor(total / stepMs);
  total -= steps * stepMs;
  if (steps > maxSteps) { steps = maxSteps; total = 0; }
  return { steps, acc: total };
}

export function startLoop(update, render) {
  let last = performance.now();
  let acc = 0;
  let running = true;
  function frame(now) {
    if (!running) return;
    const r = stepsForElapsed(acc, now - last);
    last = now;
    acc = r.acc;
    for (let i = 0; i < r.steps; i++) update();
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return () => { running = false; };
}
