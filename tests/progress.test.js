import { test, eq } from './harness.js';
import { readProgress, recordLevel, nameKey, pickLevel, PROGRESS_KEY, mergeProgress, seedProgress } from '../js/progress.js';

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

// Final review I3: a returning player's furthest level is already on this device, in the runs saved
// before progress was recorded and in the session. The picker uses the higher of the two.
test('progress: mergeProgress takes each name\'s highest level from runs, case-blind, ignoring bad levels', () => {
  const before = { ana: 3, bo: 12 };
  const runs = [
    { player: '  ANA ', level: 14 }, { player: 'ana', level: 9 }, { player: 'Bo', level: 7 },
    { player: 'cy', level: 5 }, { player: 'cy', level: NaN }, { player: 'dee', level: 21 }, { player: 'dee', level: 0 },
    { player: 'eve', level: null }, { player: 'eve', level: '6' }, { player: '', level: 8 }, { player: 'fay', level: 2.5 },
  ];
  const after = mergeProgress(before, runs);
  eq(after, { ana: 14, bo: 12, cy: 5, eve: 6 });
  eq(before, { ana: 3, bo: 12 }, 'pure: the record passed in is unchanged');
  eq(mergeProgress({}, [{ player: 'gus', level: 20, champion: true }]), { gus: 20 });
});

test('progress: seedProgress writes the merge to the progress key once, so it persists', () => {
  const s = mem();
  recordLevel(s, 'ana', 3);
  let writes = 0;
  const set = s.setItem;
  s.setItem = (k, v) => { writes++; set(k, v); };
  seedProgress(s, [{ player: 'Ana', level: 11 }, { player: 'bo', level: 4 }]);
  eq(writes, 1);
  eq(JSON.parse(s.getItem(PROGRESS_KEY)), { ana: 11, bo: 4 });
  eq([readProgress(s, 'ANA'), pickLevel(s, 'bo', null)], [11, 4]);
  seedProgress(s, [{ player: 'ana', level: 2 }]);
  eq(writes, 1, 'nothing new: no write');
  eq(readProgress(s, 'ana'), 11, 'a lower saved level never lowers progress');
});
