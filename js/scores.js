import { POINTS } from './constants.js';

const pad = (n) => String(n).padStart(2, '0');

export function computeScore(r) {
  if (Number.isFinite(r.points)) return Math.floor(r.distanceM) + r.points;
  return Math.floor(r.distanceM) // runs saved before points existed
    + POINTS.coin * r.coins
    + POINTS.punch * r.punched
    + POINTS.banknote * r.banknotes
    + POINTS.fight * r.fights;
}

export function sessionId(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function createSession(now = new Date()) {
  return { id: sessionId(now), startedAt: now.toISOString(), runs: [] };
}

export function sanitizeName(raw) {
  // eslint-disable-next-line no-control-regex
  const clean = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const capped = [...clean].slice(0, 16).join('').trim();
  return capped || 'Player';
}

export function addRun(session, run) {
  session.runs.push({ ...run, player: sanitizeName(run.player) });
  return session;
}

export function leaderboard(session) {
  const best = new Map();
  for (const r of session.runs) {
    if (!best.has(r.player) || r.score > best.get(r.player).score) best.set(r.player, r);
  }
  return [...session.runs]
    .sort((a, b) => b.score - a.score || a.endedAt.localeCompare(b.endedAt))
    .map((r) => ({ ...r, isPlayerBest: best.get(r.player) === r }));
}

export const STORAGE_KEY = 'pip-runner:session';
export const LAST_SAVED_KEY = 'pip-runner:lastSaved'; // last session sent as a download, kept for re-download

export function saveSessionToStorage(storage, session, key = STORAGE_KEY) {
  storage.setItem(key, JSON.stringify(session));
}

export function loadSessionFromStorage(storage, key = STORAGE_KEY) {
  try {
    const s = JSON.parse(storage.getItem(key));
    return s && typeof s.id === 'string' && Array.isArray(s.runs) ? s : null;
  } catch {
    return null;
  }
}

export function clearSessionStorage(storage, key = STORAGE_KEY) {
  storage.removeItem(key);
}

// ---- All-time high scores: runs saved in earlier sessions plus this session's runs ----
export const ALL_TIME_KEY = 'pip-runner:allTime'; // browser copy of every saved run

const runKey = (r) => [r.sessionId, r.player, r.score, r.coins, Math.floor(r.distanceM)].join('|');

export function mergeRuns(...lists) {
  const seen = new Map();
  for (const list of lists) for (const r of list) if (!seen.has(runKey(r))) seen.set(runKey(r), r);
  return [...seen.values()];
}

const withSession = (session) => session.runs.map((r) => ({ ...r, sessionId: session.id }));
const byScore = (a, b) => b.score - a.score || String(a.endedAt).localeCompare(String(b.endedAt));

export function allTimeBoard(saved, session, limit = 10) {
  const all = mergeRuns(saved, withSession(session)).sort(byScore);
  const best = new Map();
  for (const r of all) if (!best.has(r.player)) best.set(r.player, r);
  return all.slice(0, limit).map((r) => ({ ...r, isPlayerBest: best.get(r.player) === r }));
}

export function isNewAllTimeBest(saved, session, run) {
  const others = mergeRuns(saved, withSession(session)).filter((r) => !(r.sessionId === session.id && r.endedAt === run.endedAt && r.player === run.player));
  return others.length > 0 && others.every((r) => run.score > r.score);
}

export function loadAllTime(storage) {
  try {
    const list = JSON.parse(storage.getItem(ALL_TIME_KEY));
    return Array.isArray(list) ? list.filter((r) => r && typeof r.player === 'string' && Number.isFinite(r.score)) : [];
  } catch {
    return [];
  }
}

export function addToAllTime(storage, session) {
  const list = mergeRuns(loadAllTime(storage), withSession(session));
  storage.setItem(ALL_TIME_KEY, JSON.stringify(list));
  return list;
}

// One leaderboard row: rank, player (👑 for runs that beat the boss), score, level, coins, distance.
export function boardRow(r, i) {
  return [i + 1, `${r.champion ? '👑 ' : ''}${r.player}`, r.score, r.startLevel > 1 ? `${r.level} (from L${r.startLevel})` : (r.level ?? '–'), r.coins, `${Math.floor(r.distanceM)} m`];
}
