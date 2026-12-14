import { test, assert, eq } from './harness.js';
import {
  computeScore, sessionId, createSession, sanitizeName, addRun, leaderboard,
  saveSessionToStorage, loadSessionFromStorage, clearSessionStorage, STORAGE_KEY, LAST_SAVED_KEY,
  mergeRuns, allTimeBoard, isNewAllTimeBest, loadAllTime, addToAllTime, ALL_TIME_KEY, boardRow,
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

const savedRun = (player, score, sessionId = 's0') =>
  ({ sessionId, player, score, coins: 1, distanceM: 10, punched: 0, fights: 0, banknotes: 0, endedAt: '2026-12-09T10:00:00.000Z' });

test('scores: mergeRuns drops the same run seen in both the file and the browser copy', () => {
  const a = [savedRun('Asha', 900), savedRun('Bo', 50)];
  const b = [{ ...savedRun('Asha', 900), endedAt: '2026-12-09T10:00:00.123Z', distanceM: 10.6 }, savedRun('Cy', 70)];
  eq(mergeRuns(a, b).map((r) => r.player), ['Asha', 'Bo', 'Cy']);
});

test('scores: all-time board mixes saved runs with this session, best first, top 10', () => {
  const saved = Array.from({ length: 12 }, (_, i) => savedRun(`P${i}`, i * 10));
  const s = createSession(new Date(2026, 11, 10, 9, 0, 0));
  addRun(s, run('Asha', 95));
  const board = allTimeBoard(saved, s);
  eq(board.length, 10);
  eq(board[0].player, 'P11'); eq(board[1].player, 'P10'); eq(board[2].player, 'Asha');
  eq(board[2].sessionId, s.id, 'session runs carry the session id');
  eq(allTimeBoard([], createSession()).length, 0);
});

test('scores: all-time board stars each player best across all sessions', () => {
  const s = createSession();
  addRun(s, run('Asha', 300));
  const board = allTimeBoard([savedRun('Asha', 900), savedRun('Bo', 100)], s);
  eq(board.map((r) => [r.player, r.score, r.isPlayerBest]), [['Asha', 900, true], ['Asha', 300, false], ['Bo', 100, true]]);
});

test('scores: a new all-time best needs to beat every other run', () => {
  const s = createSession();
  addRun(s, run('Asha', 950));
  const mine = s.runs[0];
  assert(isNewAllTimeBest([savedRun('Bo', 900)], s, mine));
  assert(!isNewAllTimeBest([savedRun('Bo', 950)], s, mine), 'a tie is not a new best');
  assert(!isNewAllTimeBest([], s, mine), 'the very first run has beaten nobody');
  addRun(s, run('Cy', 10));
  assert(!isNewAllTimeBest([], s, s.runs[1]));
  assert(isNewAllTimeBest([], s, mine), 'beating an earlier run this session counts');
});

test('scores: every saved session is added to the browser copy once', () => {
  const st = fakeStorage();
  eq(loadAllTime(st), []);
  const s = createSession(new Date(2026, 11, 10, 9, 0, 0));
  addRun(s, run('Asha', 42));
  addToAllTime(st, s);
  addToAllTime(st, s);
  const kept = loadAllTime(st);
  eq(kept.length, 1);
  eq([kept[0].player, kept[0].score, kept[0].sessionId], ['Asha', 42, s.id]);
  st.setItem(ALL_TIME_KEY, '{oops');
  eq(loadAllTime(st), []);
});

test('scores: with points, the score is floor(metres) + points', () => {
  eq(computeScore({ distanceM: 1234.9, points: 560, coins: 4, punched: 2, banknotes: 3, fights: 1 }), 1234 + 560);
});

test('scores: board rows show the level and a crown for champions', () => {
  eq(boardRow({ player: 'Asha', score: 25000, coins: 300, distanceM: 20012.4, level: 20, champion: true }, 0), [1, '👑 Asha', 25000, 20, 300, '20012 m']);
  eq(boardRow({ player: 'Bo', score: 90, coins: 2, distanceM: 50, level: null, champion: false }, 4), [5, 'Bo', 90, '–', 2, '50 m']);
});

test('scores: a run that started past level 1 shows where it began', () => {
  const base = { player: 'Bo', score: 90, coins: 2, distanceM: 50, champion: false };
  eq(boardRow({ ...base, level: 7, startLevel: 5 }, 0)[3], '7 (from L5)');
  eq(boardRow({ ...base, level: 7, startLevel: 1 }, 0)[3], 7);
  eq(boardRow({ ...base, level: 7 }, 0)[3], 7);
});
