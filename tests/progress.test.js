import { test, eq } from './harness.js';
import { readProgress, recordLevel, nameKey, pickLevel, PROGRESS_KEY } from '../js/progress.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('progress: a new name starts at 1; names match trimmed and case-blind', () => {
  const s = mem();
  eq(readProgress(s, 'Ana'), 1);
  eq(recordLevel(s, '  Ana ', 4), 4);
  eq([readProgress(s, 'ana'), readProgress(s, 'ANA'), readProgress(s, 'Bo')], [4, 4, 1]);
  eq(nameKey('  Ana '), 'ana');
});

test('progress: only a further level is kept, and levels are clamped to 1-20', () => {
  const s = mem();
  recordLevel(s, 'a', 6); recordLevel(s, 'a', 3);
  eq(readProgress(s, 'a'), 6);
  recordLevel(s, 'a', 99);
  eq(readProgress(s, 'a'), 20);
});

test('progress: corrupt storage reads as level 1 and is overwritten cleanly', () => {
  const s = mem();
  s.setItem(PROGRESS_KEY, '{not json');
  eq(readProgress(s, 'a'), 1);
  eq(recordLevel(s, 'a', 2), 2);
  eq(JSON.parse(s.getItem(PROGRESS_KEY)), { a: 2 });
});

test('progress: the picker clamps the chosen level to the typed name\'s furthest', () => {
  const s = mem();
  recordLevel(s, 'ana', 9);
  eq(pickLevel(s, 'ana', 9), 9);
  eq(pickLevel(s, 'bo', 9), 1, 'a new name drops the choice to 1');
  eq(pickLevel(s, 'ana', null), 9, 'no choice yet: the furthest');
  eq(pickLevel(s, 'ana', 4), 4);
});
