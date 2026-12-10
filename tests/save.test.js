import { test, assert, eq } from './harness.js';
import {
  csvEscape, appendCsv, CSV_HEADER, FILE_NAME, fallbackFilename, saveSession, singleFlight, runToRow, createDownloader,
} from '../js/save.js';

const HEADER = 'date,time,session_id,player,score,coins,distance_m,obstacles_punched,fights_survived,banknotes';
const session = () => ({
  id: '20261210-090000',
  startedAt: '2026-12-10T03:30:00.000Z',
  runs: [
    { player: 'Asha', score: 512, coins: 20, distanceM: 211.7, punched: 3, fights: 1, banknotes: 4, endedAt: new Date(2026, 11, 10, 9, 15, 30).toISOString() },
    { player: 'Ravi, Jr', score: 90, coins: 2, distanceM: 50, punched: 0, fights: 0, banknotes: 0, endedAt: new Date(2026, 11, 10, 9, 20, 1).toISOString() },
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
  eq(runToRow('20261210-090000', session().runs[0]), '2026-12-10,09:15:30,20261210-090000,Asha,512,20,211,3,1,4');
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
