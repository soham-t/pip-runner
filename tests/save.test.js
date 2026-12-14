import { test, assert, eq } from './harness.js';
import {
  csvEscape, appendCsv, CSV_HEADER, LEGACY_HEADER, FILE_NAME, fallbackFilename, saveSession, singleFlight, runToRow, createDownloader,
  parseCsv, loadSavedRuns,
} from '../js/save.js';

const LEGACY = 'date,time,session_id,player,score,coins,distance_m,obstacles_punched,fights_survived,banknotes';
const HEADER12 = `${LEGACY},level,champion`;
const HEADER = `${HEADER12},start_level`;
const session = () => ({
  id: '20261210-090000',
  startedAt: '2026-12-10T03:30:00.000Z',
  runs: [
    { player: 'Asha', score: 512, coins: 20, distanceM: 211.7, punched: 3, fights: 1, banknotes: 4, level: 3, champion: false, startLevel: 1, endedAt: new Date(2026, 11, 10, 9, 15, 30).toISOString() },
    { player: 'Ravi, Jr', score: 90, coins: 2, distanceM: 50, punched: 0, fights: 0, banknotes: 0, level: 20, champion: true, endedAt: new Date(2026, 11, 10, 9, 20, 1).toISOString() },
  ],
});

function fakeDir(initial = '', perm = 'granted') {
  const file = { content: initial, writes: 0 };
  return {
    file,
    queryPermission: async () => perm,
    requestPermission: async () => perm,
    getFileHandle: async (name, opts) => {
      assert(name === FILE_NAME && opts.create, 'opens the shared CSV with create:true');
      return {
        getFile: async () => ({ text: async () => file.content }),
        createWritable: async () => {
          let buf = '';
          return { write: async (t) => { buf += t; }, close: async () => { file.content = buf; file.writes++; } };
        },
      };
    },
  };
}

function deps(over = {}) {
  const downloads = [];
  return {
    downloads,
    fsSupported: true,
    getStoredDir: async () => null,
    storeDir: async () => {},
    pickDir: async () => fakeDir(),
    explain: async () => true,
    download: (filename, text) => downloads.push({ filename, text }),
    now: () => new Date(2026, 11, 10, 9, 30, 0),
    ...over,
  };
}

test('save: header matches the spec exactly', () => {
  eq(CSV_HEADER.join(','), HEADER);
});

test('save: csvEscape quotes commas/quotes/newlines and defuses formulas', () => {
  eq(csvEscape('Asha'), 'Asha');
  eq(csvEscape(512), '512');
  eq(csvEscape('Ravi, Jr'), '"Ravi, Jr"');
  eq(csvEscape('Say "hi"'), '"Say ""hi"""');
  eq(csvEscape('a\nb'), '"a\nb"');
  eq(csvEscape('=SUM(A1)'), "'=SUM(A1)");
  eq(csvEscape('+1'), "'+1");
  eq(csvEscape('@x'), "'@x");
});

test('save: a run becomes one row in local date/time', () => {
  eq(runToRow('20261210-090000', session().runs[0]), '2026-12-10,09:15:30,20261210-090000,Asha,512,20,211,3,1,4,3,,1');
});

test('save: appendCsv writes the header once', () => {
  const first = appendCsv('', session());
  assert(first.startsWith(`${HEADER}\n`));
  eq(first.trim().split('\n').length, 3);
  const second = appendCsv(first, session());
  eq(second.split(HEADER).length - 1, 1, 'header appears once');
  eq(second.trim().split('\n').length, 5);
  const noNewline = appendCsv(first.trimEnd(), session());
  eq(noNewline.trim().split('\n').length, 5, 'adds the missing newline');
});

test('save: fallback filename has date and time', () => {
  eq(fallbackFilename(new Date(2026, 11, 10, 9, 5)), 'pip-runner-highscores_2026-12-10_0905.csv');
});

test('save: first save asks, picks the folder, stores it and writes the file', async () => {
  const dir = fakeDir();
  let stored = null; let explained = 0;
  const d = deps({ pickDir: async () => dir, storeDir: async (h) => { stored = h; }, explain: async () => { explained++; return true; } });
  const r = await saveSession(session(), d);
  eq(r, { method: 'file', filename: FILE_NAME, count: 2 });
  assert(stored === dir && explained === 1);
  assert(dir.file.content.startsWith(HEADER));
  eq(d.downloads.length, 0);
});

test('save: later saves reuse the stored folder and append', async () => {
  const dir = fakeDir(`${HEADER}\nold,row\n`);
  let picked = 0;
  const d = deps({ getStoredDir: async () => dir, pickDir: async () => { picked++; return dir; }, explain: async () => { throw new Error('should not ask'); } });
  await saveSession(session(), d);
  eq(picked, 0);
  assert(dir.file.content.startsWith(`${HEADER}\nold,row\n2026-12-10`));
});

test('save: unsupported browser downloads a file', async () => {
  const d = deps({ fsSupported: false });
  const r = await saveSession(session(), d);
  eq(r.method, 'download'); eq(r.filename, 'pip-runner-highscores_2026-12-10_0930.csv');
  assert(d.downloads[0].text.startsWith(HEADER));
});

test('save: declining, cancelling or denying permission all fall back to download', async () => {
  const declined = deps({ explain: async () => false });
  eq((await saveSession(session(), declined)).method, 'download');
  const cancelled = deps({ pickDir: async () => { const e = new Error('cancel'); e.name = 'AbortError'; throw e; } });
  eq((await saveSession(session(), cancelled)).method, 'download');
  const denied = deps({ getStoredDir: async () => fakeDir('', 'denied') });
  eq((await saveSession(session(), denied)).method, 'download');
  for (const d of [declined, cancelled, denied]) eq(d.downloads.length, 1);
});

test('save: an empty session saves nothing', async () => {
  const d = deps();
  eq(await saveSession({ id: 'x', runs: [] }, d), { method: 'none', count: 0 });
  eq(d.downloads.length, 0);
});

test('save: singleFlight runs once for overlapping calls, then allows another', async () => {
  let calls = 0;
  const f = singleFlight(async () => { calls++; await new Promise((r) => setTimeout(r, 10)); return calls; });
  const [a, b] = await Promise.all([f(), f()]);
  eq([a, b, calls], [1, 1, 1]);
  await f();
  eq(calls, 2);
});

test('save: the download link stays alive long enough for slow "Allow download?" prompts', () => {
  const calls = { clicked: 0, revoked: [], scheduled: [] };
  const anchor = { click() { calls.clicked++; }, remove() {} };
  const doc = { createElement: () => anchor, body: { appendChild() {} } };
  const urlApi = { createObjectURL: () => 'blob:x', revokeObjectURL: (u) => calls.revoked.push(u) };
  const schedule = (fn, ms) => calls.scheduled.push({ fn, ms });
  createDownloader({ doc, urlApi, schedule })('scores.csv', 'a,b\n');
  eq(anchor.download, 'scores.csv'); eq(anchor.href, 'blob:x'); eq(calls.clicked, 1);
  eq(calls.revoked.length, 0, 'not revoked straight away');
  assert(calls.scheduled[0].ms >= 30000, `revoked after only ${calls.scheduled[0].ms} ms`);
  calls.scheduled[0].fn();
  eq(calls.revoked, ['blob:x']);
});

test('save: parseCsv reads back exactly what appendCsv wrote, tricky names included', () => {
  const s = session();
  s.runs.push({ player: '=SUM(A1)', score: 7, coins: 0, distanceM: 3, punched: 0, fights: 0, banknotes: 0, endedAt: new Date(2026, 11, 10, 9, 21, 0).toISOString() });
  s.runs.push({ player: 'Say "hi"', score: 8, coins: 1, distanceM: 4.9, punched: 1, fights: 0, banknotes: 2, endedAt: new Date(2026, 11, 10, 9, 22, 0).toISOString() });
  const runs = parseCsv(appendCsv('', s));
  eq(runs.map((r) => r.player), ['Asha', 'Ravi, Jr', '=SUM(A1)', 'Say "hi"']);
  eq(runs[0], {
    sessionId: '20261210-090000', player: 'Asha', score: 512, coins: 20, distanceM: 211,
    punched: 3, fights: 1, banknotes: 4, level: 3, champion: false, startLevel: 1, endedAt: new Date(2026, 11, 10, 9, 15, 30).toISOString(),
  });
});

test('save: parseCsv skips blank, short and non-numeric rows and survives Windows line endings', () => {
  const text = `${HEADER}\r\n2026-12-10,09:15:30,s1,Asha,512,20,211,3,1,4\r\n\r\nold,row\r\n2026-12-10,09:16:00,s1,Bo,abc,1,1,0,0,0\r\n`;
  const runs = parseCsv(text);
  eq(runs.length, 1);
  eq(runs[0].player, 'Asha');
  eq(parseCsv(''), []);
  eq(parseCsv(null), []);
});

function readDir({ content = null, perm = 'granted', after = perm } = {}) {
  const calls = { requested: 0 };
  let state = perm;
  return {
    calls,
    queryPermission: async () => state,
    requestPermission: async () => { calls.requested++; state = after; return state; },
    getFileHandle: async (name, opts) => {
      assert(name === FILE_NAME && !opts?.create, 'reads without creating the file');
      if (content === null) { const e = new Error('missing'); e.name = 'NotFoundError'; throw e; }
      return { getFile: async () => ({ text: async () => content }) };
    },
  };
}
const SAVED = `${HEADER}\n2026-12-09,20:00:00,s0,Asha,900,30,400,5,2,6\n`;

test('save: loadSavedRuns reads the scores file from the remembered folder', async () => {
  const r = await loadSavedRuns(deps({ getStoredDir: async () => readDir({ content: SAVED }) }));
  eq(r.status, 'ok');
  eq(r.runs.map((x) => [x.player, x.score]), [['Asha', 900]]);
});

test('save: loadSavedRuns never pops a permission prompt unless asked to', async () => {
  const dir = readDir({ content: SAVED, perm: 'prompt', after: 'granted' });
  const quiet = await loadSavedRuns(deps({ getStoredDir: async () => dir }));
  eq(quiet, { status: 'needs-permission', runs: [] });
  eq(dir.calls.requested, 0);
  const asked = await loadSavedRuns(deps({ getStoredDir: async () => dir }), { ask: true });
  eq(dir.calls.requested, 1);
  eq(asked.status, 'ok'); eq(asked.runs.length, 1);
});

test('save: loadSavedRuns handles no folder, no file, refused permission and unsupported browsers', async () => {
  eq(await loadSavedRuns(deps()), { status: 'none', runs: [] });
  eq(await loadSavedRuns(deps({ fsSupported: false, getStoredDir: async () => readDir({ content: SAVED }) })), { status: 'none', runs: [] });
  eq(await loadSavedRuns(deps({ getStoredDir: async () => readDir() })), { status: 'ok', runs: [] });
  const refused = readDir({ content: SAVED, perm: 'prompt', after: 'denied' });
  eq(await loadSavedRuns(deps({ getStoredDir: async () => refused }), { ask: true }), { status: 'needs-permission', runs: [] });
  const broken = { queryPermission: async () => { throw new Error('stale handle'); } };
  eq(await loadSavedRuns(deps({ getStoredDir: async () => broken })), { status: 'none', runs: [] });
});

test('save: the champion column says yes for a victory', () => {
  eq(runToRow('s', session().runs[1]).split(',').slice(-3, -1), ['20', 'yes']);
});

test('save: an old 10-column file still loads, with level and champion blank', () => {
  const old = `${LEGACY}\n2026-12-09,20:00:00,s0,Asha,900,30,400,5,2,6\n`;
  const [r] = parseCsv(old);
  eq([r.player, r.score, r.level, r.champion], ['Asha', 900, null, false]);
  eq(LEGACY_HEADER.join(','), LEGACY);
});

test('save: saving into an old file swaps in the new header once and keeps every old row', () => {
  for (const nl of ['\n', '\r\n']) {
    const old = `${LEGACY}${nl}2026-12-09,20:00:00,s0,Asha,900,30,400,5,2,6${nl}`;
    const text = appendCsv(old, session());
    assert(text.startsWith(`${HEADER}${nl}`), `new header first (${JSON.stringify(nl)})`);
    eq(text.split(LEGACY).length - 1, 1, 'the old header text appears only inside the new one');
    eq(parseCsv(text).map((r) => r.player), ['Asha', 'Asha', 'Ravi, Jr']);
  }
  eq(appendCsv(LEGACY, session()).split('\n')[0], HEADER, 'a header-only old file');
});

test('save: a run that started at level 5 writes start_level as the 13th field', () => {
  const run = { player: 'Asha', score: 1, coins: 0, distanceM: 1, punched: 0, fights: 0, banknotes: 0, level: 7, champion: false, startLevel: 5, endedAt: new Date(2026, 11, 10, 9, 15, 30).toISOString() };
  const f = runToRow('s', run).split(',');
  eq([f.length, f[12]], [13, '5']);
  eq(runToRow('s', { ...run, startLevel: undefined }).split(',')[12], '1');
  assert(CSV_HEADER.join(',').endsWith(',level,champion,start_level'), 'header ends with start_level');
});

test('save: 10- and 12-column files load with start level 1; 13-column keeps it', () => {
  const row10 = '2026-12-10,09:15:30,s,Asha,512,20,211,3,1,4';
  const row12 = `${row10},3,`;
  const row13 = `${row10},7,,5`;
  eq(parseCsv(`${LEGACY}\n${row10}\n`).map((r) => r.startLevel), [1]);
  eq(parseCsv(`${HEADER12}\n${row12}\n`).map((r) => r.startLevel), [1]);
  eq(parseCsv(`${HEADER}\n${row13}\n`).map((r) => [r.level, r.startLevel]), [[7, 5]]);
});

test('save: appendCsv on a 12-column file upgrades the header once and keeps every row', () => {
  const old = `${HEADER12}\n2026-12-10,09:15:30,s,Asha,512,20,211,3,1,4,3,\n`;
  const text = appendCsv(old, session());
  const lines = text.trimEnd().split('\n');
  eq(lines[0], HEADER);
  eq(lines.filter((l) => l.startsWith('date,')).length, 1);
  eq(lines.length, 1 + 1 + 2);
  eq(lines[1], '2026-12-10,09:15:30,s,Asha,512,20,211,3,1,4,3,');
  eq(appendCsv(text, session()).split('\n')[0], HEADER);
});
