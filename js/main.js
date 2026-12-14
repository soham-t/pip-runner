import { createInput, bindKeyboard, bindTouchButton } from './input.js';
import { startLoop } from './loop.js';
import { createGame } from './game.js';
import {
  createSession, addRun, leaderboard, sanitizeName,
  saveSessionToStorage, loadSessionFromStorage, clearSessionStorage, LAST_SAVED_KEY,
  allTimeBoard, isNewAllTimeBest, mergeRuns, loadAllTime, addToAllTime, boardRow,
} from './scores.js';
import { saveSession, loadSavedRuns, browserDeps, singleFlight } from './save.js';
import { readProgress, recordLevel, pickLevel, seedProgress } from './progress.js';
import { levelSpec } from './levels.js';
import { unlockAudio, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const LAST_NAME_KEY = 'pip-runner:lastName';
const store = safeStorage();

const canvas = $('game');
const input = createInput();
bindKeyboard(input);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);
bindTouchButton(input, $('t-jump'), 'jump');
bindTouchButton(input, $('t-crouch'), 'crouch');
bindTouchButton(input, $('t-left'), 'left');
bindTouchButton(input, $('t-right'), 'right');
bindTouchButton(input, $('t-action'), 'action');
bindTouchButton(input, $('t-shield'), 'shield');
$('t-pause').addEventListener('click', togglePause);

let session = createSession();
let player = sanitizeName(store.getItem(LAST_NAME_KEY));
let chosenLevel = null; // what the player clicked in the picker; null until they pick (then the furthest is used)
let startLevel = 1; // chosenLevel clamped to the typed name's furthest
let lastRun = null;
let showingFire = false;
let showingShield = false;
let runStartedAt = 0;
let boardMode = 'alltime';
let savedRuns = loadAllTime(store); // every run saved in earlier sessions (file + browser copy)
let fileStatus = 'none'; // 'ok' once the scores file has been read, 'needs-permission' if Chrome must ask
const SKIP_GUARD_MS = 400; // ignore the key/click that started the run

const game = createGame(canvas.getContext('2d'), input, { onGameOver, onLevel: (n) => recordLevel(store, player, n) });
if (new URLSearchParams(location.search).has('debug')) window.pip = { game, session: () => session, saved: () => savedRuns };

startLoop(() => {
  if (input.consume('pause')) togglePause();
  if (input.consume('mute')) { setMuted(!isMuted()); toast(isMuted() ? 'Sound off' : 'Sound on', 1500); }
  game.update();
  const fighting = game.isFighting();
  if (fighting !== showingFire) {
    showingFire = fighting;
    $('t-action').textContent = fighting ? 'Fire' : 'Punch';
    $('t-action').classList.toggle('fire', fighting);
  }
  const shieldable = game.canShield();
  if (shieldable !== showingShield) {
    showingShield = shieldable;
    $('t-shield').classList.toggle('hidden', !shieldable);
    if (!shieldable) input.release('shield');
  }
}, () => game.render());

// ---------- helpers ----------
function safeStorage() {
  try {
    const k = '__pip_runner_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  }
}

function show(id) {
  document.querySelectorAll('.overlay').forEach((el) => el.classList.toggle('hidden', el.id !== id));
}

function visibleOverlay() {
  return [...document.querySelectorAll('.overlay')].find((el) => !el.classList.contains('hidden'))?.id ?? null;
}

let toastTimer = 0;
function toast(msg, ms = 3500) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function togglePause() {
  if (game.phase !== 'run') return;
  game.paused = !game.paused;
  input.clear();
}

// ---------- screens ----------
function openNameScreen() {
  chosenLevel = null; // a fresh visit starts from the furthest level again
  $('player-name').value = store.getItem(LAST_NAME_KEY) || '';
  const n = session.runs.length;
  $('session-info').textContent = n
    ? `This session: ${plural(n, 'run')} so far. Save from the game-over screen.`
    : 'A new session starts now. Scores are saved when you end the session.';
  $('btn-redownload').classList.toggle('hidden', !loadSessionFromStorage(store, LAST_SAVED_KEY));
  seedProgress(store, [...savedRuns, ...session.runs]); // levels reached before progress was recorded
  renderPicker();
  show('screen-name');
  if (!isTouch) $('player-name').focus();
}

// The 20 level buttons for the typed name: only levels that name has reached can be picked.
function renderPicker() {
  const name = sanitizeName($('player-name').value); // the same key the run is recorded under
  startLevel = pickLevel(store, name, chosenLevel);
  const max = readProgress(store, name);
  const box = $('level-pick');
  box.replaceChildren();
  for (let n = 1; n <= 20; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.textContent = String(n);
    b.title = levelSpec(n).worldName;
    b.disabled = n > max;
    b.setAttribute('aria-checked', String(n === startLevel));
    b.classList.toggle('on', n === startLevel);
    b.addEventListener('click', () => { chosenLevel = n; renderPicker(); $('level-pick').children[n - 1].focus(); });
    box.appendChild(b);
  }
}

function beginRun() {
  unlockAudio();
  show(null);
  input.clear();
  document.activeElement?.blur?.();
  runStartedAt = performance.now();
  game.start(player, undefined, startLevel);
}

function startFromNameScreen() {
  player = sanitizeName($('player-name').value);
  store.setItem(LAST_NAME_KEY, player);
  beginRun();
}

function onGameOver(run, cause) {
  addRun(session, run);
  lastRun = session.runs[session.runs.length - 1];
  saveSessionToStorage(store, session);
  const titles = { apple: 'Apple got you!', victory: 'You got the briefcase back!' };
  $('over-title').textContent = titles[cause] ?? 'Game over';
  $('over-detail').textContent = `${lastRun.player} scored ${lastRun.score} · level ${lastRun.level ?? 1} · ${plural(lastRun.coins, 'coin')} · `
    + `${Math.floor(lastRun.distanceM)} m · ${lastRun.punched} punched · ${plural(lastRun.fights, 'Apple fight')} survived`;
  $('new-best').classList.toggle('hidden', !isNewAllTimeBest(savedRuns, session, lastRun));
  renderBoard();
  show('screen-over');
  $('btn-again').focus();
}

function renderBoard() {
  const allTime = boardMode === 'alltime';
  $('tab-alltime').classList.toggle('active', allTime);
  $('tab-session').classList.toggle('active', !allTime);
  $('tab-alltime').setAttribute('aria-selected', String(allTime));
  $('tab-session').setAttribute('aria-selected', String(!allTime));
  $('btn-load-scores').classList.toggle('hidden', !(allTime && fileStatus === 'needs-permission'));
  const note = allTime && !savedRuns.length && fileStatus !== 'needs-permission'
    ? 'No saved scores yet. Runs show up here for good once you end and save a session.' : '';
  $('board-note').textContent = note;
  $('board-note').classList.toggle('hidden', !note);
  const rows = allTime ? allTimeBoard(savedRuns, session) : leaderboard(session);
  const body = $('board-body');
  body.replaceChildren();
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (lastRun && r.endedAt === lastRun.endedAt && r.player === lastRun.player) tr.className = 'current';
    boardRow(r, i).forEach((v, col) => {
      const td = document.createElement('td');
      td.textContent = String(v);
      if (col === 1 && r.isPlayerBest) td.className = 'best';
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

function setBoardMode(mode) {
  boardMode = mode;
  renderBoard();
}

// Read the scores file from the remembered folder. `ask` only straight after a click.
async function refreshSavedRuns(ask = false) {
  const result = await loadSavedRuns(browserDeps(explainFolderPick), { ask });
  if (result.status !== 'none') fileStatus = result.status;
  if (result.status === 'ok') {
    savedRuns = mergeRuns(result.runs, loadAllTime(store));
    seedProgress(store, savedRuns); // the scores file may know levels this browser's record doesn't
    if (visibleOverlay() === 'screen-name') renderPicker();
  }
  if (visibleOverlay() === 'screen-over') renderBoard();
  return result;
}

// ---------- saving ----------
function explainFolderPick() {
  return new Promise((resolve) => {
    const prev = visibleOverlay();
    show('dialog-folder');
    const done = (ok) => {
      $('btn-pick').onclick = null;
      $('btn-justdl').onclick = null;
      show(prev);
      resolve(ok);
    };
    $('btn-pick').onclick = () => done(true);
    $('btn-justdl').onclick = () => done(false);
  });
}

function describe(result) {
  if (result.method === 'file') return `Saved ${plural(result.count, 'run')} to ${result.filename} in your chosen folder.`;
  if (result.method === 'download') return `Downloading ${result.filename} (${plural(result.count, 'run')}). If it doesn't arrive, use "Download again" on the start screen.`;
  return 'Nothing to save yet.';
}

const persist = singleFlight(async (target) => {
  const result = await saveSession(target, browserDeps(explainFolderPick));
  if (result.method === 'file' || result.method === 'download') {
    savedRuns = mergeRuns(savedRuns, addToAllTime(store, target));
  }
  if (result.method === 'file') await refreshSavedRuns(false); // permission is granted now: pick up older runs too
  // A browser download can't be confirmed, so keep a copy that can be downloaded again.
  if (result.method === 'download') saveSessionToStorage(store, target, LAST_SAVED_KEY);
  else if (result.method === 'file') clearSessionStorage(store, LAST_SAVED_KEY);
  toast(describe(result), 6000);
  return result;
});

async function endSession() {
  $('btn-end').disabled = true;
  try {
    await persist(session);
    clearSessionStorage(store);
    session = createSession();
    lastRun = null;
    openNameScreen();
  } catch (err) {
    console.error(err);
    toast('Could not save. Your scores are kept, so please try again.', 5000);
  } finally {
    $('btn-end').disabled = false;
  }
}

// ---------- wiring ----------
$('btn-play').addEventListener('click', startFromNameScreen);
$('player-name').addEventListener('input', renderPicker);
// Radiogroup: arrows step between the enabled level buttons (the name field keeps its own arrows).
$('level-pick').addEventListener('keydown', (e) => {
  const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!dir) return;
  const list = [...$('level-pick').children];
  for (let i = list.indexOf(document.activeElement) + dir; i >= 0 && i < list.length; i += dir) {
    if (!list[i].disabled) { e.preventDefault(); e.stopPropagation(); chosenLevel = i + 1; renderPicker(); $('level-pick').children[i].focus(); return; }
  }
  e.preventDefault();
});
$('level-pick').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  e.stopPropagation(); // starts the run, as in the name field
  startFromNameScreen();
});
$('player-name').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  e.stopPropagation(); // don't let the same Enter reach the skip-intro listener
  startFromNameScreen();
});
$('btn-again').addEventListener('click', beginRun);
$('btn-switch').addEventListener('click', openNameScreen);
$('btn-end').addEventListener('click', endSession);
$('tab-alltime').addEventListener('click', () => setBoardMode('alltime'));
$('tab-session').addEventListener('click', () => setBoardMode('session'));
$('btn-load-scores').addEventListener('click', async () => {
  $('btn-load-scores').disabled = true;
  try {
    const r = await refreshSavedRuns(true);
    if (r.status === 'ok') toast(`Loaded ${plural(r.runs.length, 'saved run')} from your folder.`, 3000);
    else toast('Chrome did not allow access, so only scores saved in this browser are shown.', 5000);
  } finally {
    $('btn-load-scores').disabled = false;
  }
});
$('btn-redownload').addEventListener('click', async () => {
  const last = loadSessionFromStorage(store, LAST_SAVED_KEY);
  if (!last) return;
  $('btn-redownload').disabled = true;
  try { await persist(last); } catch (err) { console.error(err); toast('Could not save. Please try again.', 5000); }
  finally { $('btn-redownload').disabled = false; openNameScreen(); }
});
const canSkipIntro = () => game.phase === 'intro' && performance.now() - runStartedAt > SKIP_GUARD_MS;
window.addEventListener('keydown', () => { if (canSkipIntro()) game.skipIntro(); });
canvas.addEventListener('pointerdown', () => { if (canSkipIntro()) game.skipIntro(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'run' && !game.paused) togglePause();
});

function boot() {
  refreshSavedRuns(false); // silent: loads straight away if Chrome already allows the folder
  const stored = loadSessionFromStorage(store);
  if (!stored || !stored.runs.length) { openNameScreen(); return; }
  const n = stored.runs.length;
  $('recover-detail').textContent = `${plural(n, 'run')} from ${new Date(stored.startedAt).toLocaleString()} `
    + `${n === 1 ? "hasn't" : "haven't"} been saved yet.`;
  show('dialog-recover');
  $('btn-recover-save').onclick = async () => {
    $('btn-recover-save').disabled = true;
    try {
      await persist(stored);
      clearSessionStorage(store);
      openNameScreen();
    } catch (err) {
      console.error(err);
      toast('Could not save. Please try again.', 5000);
    } finally {
      $('btn-recover-save').disabled = false;
    }
  };
  $('btn-recover-continue').onclick = () => { session = stored; openNameScreen(); };
}

boot();
