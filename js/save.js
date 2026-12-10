export const FILE_NAME = 'pip-runner-highscores.csv';
export const CSV_HEADER = [
  'date', 'time', 'session_id', 'player', 'score', 'coins',
  'distance_m', 'obstacles_punched', 'fights_survived', 'banknotes',
];

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export function csvEscape(value) {
  let s = String(value ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheets treating names as formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function runToRow(sessionId, run) {
  const d = new Date(run.endedAt);
  return [
    localDate(d), localTime(d), sessionId, run.player, run.score, run.coins,
    Math.floor(run.distanceM), run.punched, run.fights, run.banknotes,
  ].map(csvEscape).join(',');
}

export function appendCsv(existing, session) {
  const text = existing ?? '';
  const base = text.trim() === '' ? `${CSV_HEADER.join(',')}\n` : (text.endsWith('\n') ? text : `${text}\n`);
  return base + session.runs.map((r) => `${runToRow(session.id, r)}\n`).join('');
}

export function fallbackFilename(d) {
  return `pip-runner-highscores_${localDate(d)}_${pad(d.getHours())}${pad(d.getMinutes())}.csv`;
}

export function singleFlight(fn) {
  let inFlight = null;
  return (...args) => {
    if (!inFlight) inFlight = Promise.resolve().then(() => fn(...args)).finally(() => { inFlight = null; });
    return inFlight;
  };
}

async function saveViaFolder(session, deps) {
  let dir = await deps.getStoredDir();
  if (!dir) {
    if (!(await deps.explain())) return null;
    dir = await deps.pickDir();
    await deps.storeDir(dir);
  }
  let perm = await dir.queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') perm = await dir.requestPermission({ mode: 'readwrite' });
  if (perm !== 'granted') return null;
  const fh = await dir.getFileHandle(FILE_NAME, { create: true });
  const existing = await (await fh.getFile()).text();
  const writable = await fh.createWritable();
  await writable.write(appendCsv(existing, session));
  await writable.close();
  return { method: 'file', filename: FILE_NAME, count: session.runs.length };
}

export async function saveSession(session, deps) {
  if (!session.runs.length) return { method: 'none', count: 0 };
  if (deps.fsSupported) {
    try {
      const result = await saveViaFolder(session, deps);
      if (result) return result;
    } catch (err) {
      deps.log?.(err);
    }
  }
  const filename = fallbackFilename(deps.now());
  deps.download(filename, appendCsv('', session));
  return { method: 'download', filename, count: session.runs.length };
}

// Safari/iOS may show an "Allow download?" sheet first; revoking the blob URL too early breaks the
// download, so keep it alive for a minute.
export const DOWNLOAD_REVOKE_MS = 60000;

export function createDownloader({ doc = document, urlApi = URL, schedule = setTimeout } = {}) {
  return (filename, text) => {
    const url = urlApi.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    schedule(() => urlApi.revokeObjectURL(url), DOWNLOAD_REVOKE_MS);
  };
}

// ---- Browser wiring (exercised manually; see Task 11) ----
const DB_NAME = 'pip-runner';
const STORE = 'handles';
const DIR_KEY = 'downloads-dir';

function idb(mode, op) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(req?.result ?? null); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  });
}

export function browserDeps(explain) {
  const fsSupported = typeof window !== 'undefined'
    && 'showDirectoryPicker' in window && window.isSecureContext && window.self === window.top;
  return {
    fsSupported,
    getStoredDir: () => idb('readonly', (s) => s.get(DIR_KEY)).catch(() => null),
    storeDir: (dir) => idb('readwrite', (s) => s.put(dir, DIR_KEY)).catch(() => {}),
    pickDir: () => window.showDirectoryPicker({ id: 'pip-runner', mode: 'readwrite', startIn: 'downloads' }),
    explain,
    download: createDownloader(),
    now: () => new Date(),
    log: (err) => console.warn('[pip-runner] folder save failed, downloading instead:', err),
  };
}
