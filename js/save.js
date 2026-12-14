export const FILE_NAME = 'pip-runner-highscores.csv';
export const LEGACY_HEADER = [
  'date', 'time', 'session_id', 'player', 'score', 'coins',
  'distance_m', 'obstacles_punched', 'fights_survived', 'banknotes',
];
const HEADER_12 = [...LEGACY_HEADER, 'level', 'champion'];
export const CSV_HEADER = [...HEADER_12, 'start_level'];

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
    run.level ?? '', run.champion ? 'yes' : '', run.startLevel ?? 1,
  ].map(csvEscape).join(',');
}

// A file with an older header (10 or 12 columns): swap in the new one, keep every row.
function upgradeHeader(text) {
  const nl = text.search(/\r?\n/);
  const first = nl === -1 ? text : text.slice(0, nl);
  const old = first.trim();
  return old === LEGACY_HEADER.join(',') || old === HEADER_12.join(',') ? CSV_HEADER.join(',') + (nl === -1 ? '' : text.slice(nl)) : text;
}

export function appendCsv(existing, session) {
  const text = upgradeHeader(existing ?? '');
  const base = text.trim() === '' ? `${CSV_HEADER.join(',')}\n` : (text.endsWith('\n') ? text : `${text}\n`);
  return base + session.runs.map((r) => `${runToRow(session.id, r)}\n`).join('');
}

// Split CSV text into rows of fields (quotes, doubled quotes, commas and newlines inside quotes).
function csvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const unDefuse = (s) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

export function parseCsv(text) {
  const runs = [];
  for (const f of csvRows(String(text ?? ''))) {
    if (f.length < LEGACY_HEADER.length || f[0] === 'date') continue;
    const [date, time, sessionId, player, ...rest] = f;
    const nums = rest.slice(0, 6).map(Number);
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const tm = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time);
    if (!dm || !tm || nums.some((n) => !Number.isFinite(n))) continue;
    const [score, coins, distanceM, punched, fights, banknotes] = nums;
    const endedAt = new Date(+dm[1], dm[2] - 1, +dm[3], +tm[1], +tm[2], +tm[3]).toISOString();
    const level = f[10] !== undefined && f[10] !== '' && Number.isFinite(Number(f[10])) ? Number(f[10]) : null;
    const sl = Number(f[12]);
    const startLevel = f[12] !== undefined && f[12] !== '' && Number.isFinite(sl) && sl >= 1 ? sl : 1;
    runs.push({ sessionId, player: unDefuse(player), score, coins, distanceM, punched, fights, banknotes, level, champion: f[11] === 'yes', startLevel, endedAt });
  }
  return runs;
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

// Read every run saved so far from the remembered folder. Only asks for permission when `ask` is
// true, because browsers allow that prompt only straight after a click.
export async function loadSavedRuns(deps, { ask = false } = {}) {
  const none = { status: 'none', runs: [] };
  if (!deps.fsSupported) return none;
  try {
    const dir = await deps.getStoredDir();
    if (!dir) return none;
    let perm = await dir.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && ask) perm = await dir.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return { status: 'needs-permission', runs: [] };
    let fh;
    try { fh = await dir.getFileHandle(FILE_NAME); } catch (err) {
      if (err?.name === 'NotFoundError') return { status: 'ok', runs: [] };
      throw err;
    }
    return { status: 'ok', runs: parseCsv(await (await fh.getFile()).text()) };
  } catch (err) {
    deps.log?.(err);
    return none;
  }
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
