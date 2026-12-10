import { test, assert, eq } from './harness.js';
import {
  computeScore, sessionId, createSession, sanitizeName, addRun, leaderboard,
  saveSessionToStorage, loadSessionFromStorage, clearSessionStorage, STORAGE_KEY, LAST_SAVED_KEY,
} from '../js/scores.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const run = (player, score, endedAt = '2026-12-10T10:00:00.000Z') =>
  ({ player, score, coins: 1, distanceM: 10, punched: 0, fights: 0, banknotes: 0, endedAt });

test('scores: formula matches the spec', () => {
  eq(computeScore({ distanceM: 123.9, coins: 4, punched: 2, banknotes: 3, fights: 1 }), 123 + 40 + 50 + 15 + 100);
  eq(computeScore({ distanceM: 0, coins: 0, punched: 0, banknotes: 0, fights: 0 }), 0);
});

test('scores: session id is YYYYMMDD-HHMMSS in local time', () => {
  eq(sessionId(new Date(2026, 11, 10, 9, 5, 7)), '20261210-090507');
  const s = createSession(new Date(2026, 0, 2, 3, 4, 5));
  eq(s.id, '20260102-030405'); eq(s.runs, []);
});

test('scores: names are trimmed, capped at 16, never blank, control chars removed', () => {
  eq(sanitizeName('  Asha  '), 'Asha');
  eq(sanitizeName('   '), 'Player');
  eq(sanitizeName(null), 'Player');
  eq(sanitizeName('ABCDEFGHIJKLMNOPQRST'), 'ABCDEFGHIJKLMNOP');
  eq(sanitizeName('Ra\u0000vi\n'), 'Ravi');
  eq(sanitizeName('<b>Bo</b>'), '<b>Bo</b>', 'kept as text; UI renders with textContent');
});

test('scores: leaderboard sorts by score and flags each player best', () => {
  const s = createSession();
  addRun(s, run('Asha', 300, '2026-12-10T10:00:00.000Z'));
  addRun(s, run('Ravi', 500, '2026-12-10T10:01:00.000Z'));
  addRun(s, run('Asha', 450, '2026-12-10T10:02:00.000Z'));
  const b = leaderboard(s);
  eq(b.map((r) => r.score), [500, 450, 300]);
  eq(b.map((r) => r.isPlayerBest), [true, true, false]);
  eq(s.runs.length, 3, 'leaderboard does not mutate');
});

test('scores: addRun sanitizes the player name', () => {
  const s = createSession();
  addRun(s, run('   ', 10));
  eq(s.runs[0].player, 'Player');
});

test('scores: session survives a storage round trip; bad data loads as null', () => {
  const st = fakeStorage();
  const s = createSession();
  addRun(s, run('Asha', 42));
  saveSessionToStorage(st, s);
  eq(loadSessionFromStorage(st), s);
  clearSessionStorage(st);
  eq(loadSessionFromStorage(st), null);
  st.setItem(STORAGE_KEY, '{not json');
  eq(loadSessionFromStorage(st), null);
  st.setItem(STORAGE_KEY, '{"id":"x"}');
  eq(loadSessionFromStorage(st), null);
});

test('scores: a downloaded session is kept under its own key so it can be downloaded again', () => {
  const st = fakeStorage();
  const s = createSession();
  addRun(s, run('Asha', 42));
  saveSessionToStorage(st, s, LAST_SAVED_KEY);
  eq(loadSessionFromStorage(st, LAST_SAVED_KEY), s);
  eq(loadSessionFromStorage(st), null, 'the live session key is untouched');
  clearSessionStorage(st, LAST_SAVED_KEY);
  eq(loadSessionFromStorage(st, LAST_SAVED_KEY), null);
});
