import { POINTS } from './constants.js';

const pad = (n) => String(n).padStart(2, '0');

export function computeScore(r) {
  return Math.floor(r.distanceM)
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
