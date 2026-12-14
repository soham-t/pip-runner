// The furthest level each player name has reached in this browser (spec §3.1).
export const PROGRESS_KEY = 'pip-runner-progress';
const MAX = 20;

export const nameKey = (name) => String(name ?? '').trim().toLowerCase();

function readAll(store) {
  try {
    const v = JSON.parse(store.getItem(PROGRESS_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function readProgress(store, name) {
  const n = Number(readAll(store)[nameKey(name)]);
  return Number.isFinite(n) ? Math.min(MAX, Math.max(1, Math.floor(n))) : 1;
}

export function recordLevel(store, name, n) {
  const all = readAll(store);
  const best = Math.min(MAX, Math.max(readProgress(store, name), Math.floor(n)));
  all[nameKey(name)] = best;
  try { store.setItem(PROGRESS_KEY, JSON.stringify(all)); } catch { /* storage full or blocked: keep playing */ }
  return best;
}

// The level the picker shows for a name: the choice, clamped to that name's furthest (or the furthest).
export function pickLevel(store, name, chosen) {
  const max = readProgress(store, name);
  return chosen == null ? max : Math.min(max, Math.max(1, chosen));
}

// Final review I3: levels reached before progress was recorded are already in the runs on this device
// (saved runs and the session). Each name's furthest is the higher of its record and its best run.
// Pure: returns a new record. Runs with no name, or a level that isn't a whole number in 1-20, are skipped.
export function mergeProgress(progress, runs) {
  const out = { ...progress };
  for (const run of runs ?? []) {
    const key = nameKey(run?.player);
    const n = run?.level === null || run?.level === '' ? NaN : Number(run?.level);
    if (!key || !Number.isInteger(n) || n < 1 || n > MAX) continue;
    const have = Number(out[key]);
    if (!(Number.isFinite(have) && have >= n)) out[key] = n;
  }
  return out;
}

// Merges the runs into the stored record and writes it back once, only if a name went further.
export function seedProgress(store, runs) {
  const all = readAll(store);
  const merged = mergeProgress(all, runs);
  if (Object.keys(merged).some((k) => merged[k] !== all[k])) {
    try { store.setItem(PROGRESS_KEY, JSON.stringify(merged)); } catch { /* storage full or blocked: keep playing */ }
  }
  return merged;
}
