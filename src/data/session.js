/**
 * Where the board keeps its data.
 *
 * The split that defines this app:
 *
 *   The SETUP — who is playing, what the game is, what the rules are, what it
 *   looks like — lives in Firestore, so somebody can build a board the day
 *   before and somebody else can open it in the studio.
 *
 *   The SCORE lives in this browser's localStorage and goes nowhere else.
 *   Not once. A score that depends on a network is a score that can be lost
 *   mid-take by a wifi hiccup, and no scoreboard is worth that. The cost is
 *   that you resume a match on the machine you played it on, which is how a
 *   taping works anyway: one laptop, one HDMI cable, one screen.
 *
 *   The LOG — every tap, with the clock on it — sits beside the score, for
 *   the same reason and on the same machine. See core/log.js.
 *
 * Reading a board needs nothing at all — the studio display must never be
 * able to lock itself out. Changing one needs the crew code, which Firebase
 * checks because it is the password of one shared account. See data/auth.js
 * and firestore.rules.
 *
 * `saveMatch(match, scores)` is where that line is actually drawn, in one
 * `if`. Everything else in this app is arrangement; that branch is the app.
 */
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.js';
import * as boards from './boards.js';
import * as people from './people.js';
import { explain, isListed, signIn, signOut, watchUser } from './auth.js';
import { applyPlay, extractPlay, loadPlay, savePlay } from '../core/play.js';
import {
  appendEntry,
  blankLog,
  canUndo,
  clearLog,
  loadLog,
  saveLog,
  undoLast,
} from '../core/log.js';

/**
 * The on-disk copy of a board.
 *
 * It exists so a studio laptop can open a board through a dead network. It is
 * ALSO what index.html's boot script reads to know which theme to paint before
 * the first frame — so the key format below is load-bearing in two places now,
 * and the boot script has no way to import this constant. Change the shape of
 * this key and change it there too; test/boot.test.mjs checks they agree.
 */
const MIRROR = (id) => `scoreboard/board/${id}`;
const HIDDEN_KEY = 'hiddenPhotos';

export const api = {
  mode: 'firebase',
  authed: false,
  degraded: false,
  boardId: null,
  email: '',
  /**
   * The code was right but the shared account is not on the allowlist. That
   * is a console mistake, not a typo, and the two must not read the same or
   * somebody retypes a correct code all afternoon.
   */
  notListed: false,
  /** The URL names a board that does not exist. */
  missing: false,
};

const localGet = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const localSet = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* out of quota — the match keeps running from memory */
  }
};

/** `/b/<id>` is a board. Anything else is the front door. */
export function boardIdFromUrl(pathname = location.pathname) {
  const m = pathname.match(/^\/b\/([A-Za-z0-9_-]+)\/?$/);
  return m ? m[1] : null;
}

/* ── who is at the keyboard ────────────────────────────── */

let announce = null;
let settled = false;
let firstAnswer;

const ready = new Promise((resolve) => {
  firstAnswer = resolve;
});

watchUser(({ user, allowed }) => {
  api.authed = Boolean(allowed);
  api.email = user?.email || '';
  api.notListed = Boolean(user) && !allowed;
  if (!settled) {
    settled = true;
    firstAnswer();
  } else {
    // Signing in or out after boot: let the screen catch up.
    announce?.();
  }
});

/** Resolves once Firebase has said who, if anyone, is signed in. */
export const whenReady = () => ready;

export function onAccessChange(fn) {
  announce = fn;
}

/* ── boot ──────────────────────────────────────────────── */

/**
 * The board as this machine last saw it, with this machine's score back on
 * it — read from localStorage, with nothing at all asked of the network.
 *
 * WHY THIS EXISTS, and why the mirror now has two readers.
 *
 * index.html already reads this same key before the first frame, to know
 * which theme to paint, because a board's LOOK lives on the network and
 * waiting for it meant opening every สกอร์แบทเทิล board with a flash of
 * black. The board's FACES had exactly the same problem and nobody had
 * looked: measured on the deployed site, the first portrait did not START
 * downloading until 5.3 seconds in. Not because the file is slow — it is
 * 55 KB behind a year-long cache header — but because the app cannot know
 * whose face to draw until Firestore answers, and Firestore answers from
 * behind 671 KB of its own SDK plus an auth round trip. Five seconds of empty
 * rings, on the one screen in the building with a camera pointed at it.
 *
 * So the mirror is read twice now, for one reason: the theme at parse time,
 * the line-up at mount. Both are corrected a moment later by whatever the
 * server actually says. Dressed-and-possibly-stale beats blank, and for a
 * harder reason here than for the theme — a line-up one taping out of date
 * is wrong for the half second before the correction lands, while an empty
 * ring is wrong for five seconds and looks like the app is broken.
 *
 * Returns null when this machine has never opened this board. Then there is
 * nothing to show but the spinner, and showing it is the honest answer.
 *
 * `shape` is core/match.js's hydrate, passed in rather than imported because
 * this file knows where a board is KEPT, not what a board IS — bootstrap
 * below takes the same function for the same reason. Every read of the mirror
 * goes through it, because a copy can have been written by a version of this
 * app that kept a different shape, and hydrate is what makes reading one safe.
 */
export function resume(shape, id = boardIdFromUrl()) {
  if (!id) return null;
  const board = localGet(MIRROR(id), null);
  if (!board) return null;

  // Both of these would otherwise be set by bootstrap(), and both have to be
  // set here too, because from this line on the board is live and scoreable
  // — seconds before bootstrap returns. Without the id, saveMatch has nowhere
  // to put a point and the first tap of the night is lost the moment the
  // server answers. Without the logbook, that tap lands in a blank log and
  // the next write flattens the real one.
  api.boardId = id;
  logbook = loadLog(id);

  return applyPlay(shape(board), loadPlay(id));
}

export async function bootstrap(shape) {
  await ready;
  const id = boardIdFromUrl();
  api.boardId = id;

  let board = null;
  try {
    board = id ? await boards.readBoard(id) : null;
    api.degraded = false;
  } catch (err) {
    // Firestore keeps its own on-disk copy, so reaching here means something
    // worse than a flaky connection. Fall back to the last board this machine
    // saw rather than opening a blank one in front of a camera.
    api.degraded = true;
    // The same mirror resume() reads, and it goes through `shape` for the
    // same reason: a copy written by an older version of this app can be a
    // shape this one no longer expects. It used to be handed over raw, which
    // was survivable while this was the rare path and nothing else read the
    // mirror. It is not the rare path any more.
    board = localGet(MIRROR(id), null);
    if (board) board = shape(board);
    console.warn('อ่านกระดานจาก Firestore ไม่ได้ ใช้สำเนาในเครื่องแทน', err);
  }

  // Told to open a board that is not there. Opening a blank one instead would
  // look like a board whose line-up somebody forgot to fill in, and the
  // operator would waste the minutes before a take wondering where it went.
  api.missing = Boolean(id) && !board && !api.degraded;
  if (board) localSet(MIRROR(id), board);

  const match = applyPlay(board || shape(null), loadPlay(id));
  logbook = id ? loadLog(id) : blankLog();

  let presets = [];
  let cast = [];
  let hidden = [];
  try {
    [presets, cast, hidden] = await Promise.all([
      people.readPresets(),
      withFaces(),
      people.readSetting(HIDDEN_KEY, []),
    ]);
  } catch (err) {
    console.warn('อ่านคลังคนกับพรีเซ็ตไม่ได้', err);
  }

  return { match, presets, cast, hidden: hidden || [] };
}

async function withFaces() {
  const cast = await people.readPeople();
  const faces = await people.readPersonPhotos(cast.map((p) => p.id));
  return cast.map((p) => ({ ...p, photo: faces.get(p.id) || '' }));
}

/* ── saving ────────────────────────────────────────────── */

let saveTimer;
let pending = null;
let onError = null;

export function onSaveError(fn) {
  onError = fn;
}

/**
 * Save the match.
 *
 * `scores` non-null means nothing but the numbers moved, and numbers never
 * leave this machine — that path does not touch the network at all. It is the
 * path taken by every tap during a game, which is why a whole taping can run
 * with the wifi off.
 *
 * A structural change — a name, a photo, a rule — is the setup, so it is also
 * written to Firestore, debounced so that dragging a slider is one write.
 */
export function saveMatch(match, scores = null) {
  const id = api.boardId;
  if (id) savePlay(id, extractPlay(match, loadPlay(id)));

  if (scores) return; // the score stays here, full stop
  if (!id) return;

  localSet(MIRROR(id), match);
  if (!api.authed) return; // a viewer's edits are theirs alone; the rules agree

  pending = match;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const payload = pending;
    pending = null;
    try {
      await boards.saveBoard(id, payload, payload.name);
    } catch (e) {
      onError?.(e.message);
    }
  }, 400);
}

/* ── the log ───────────────────────────────────────────── */

/**
 * The working copy of this board's log.
 *
 * Held here rather than handed to the view so that callers never have to carry
 * a board id around, exactly as `saveMatch` does not make them. Every change
 * is written straight through; losing the last row to a tab closing is the
 * one failure this record cannot afford.
 */
let logbook = blankLog();

export const logEntries = () => logbook.entries;

export function logAppend(entry) {
  logbook = appendEntry(logbook, entry);
  if (api.boardId) saveLog(api.boardId, logbook);
  return logbook.entries;
}

/** Cancel the newest row the caller accepts, and say which it was. */
export function logUndo(fits) {
  const { log, entry } = undoLast(logbook, fits);
  logbook = log;
  if (entry && api.boardId) saveLog(api.boardId, logbook);
  return entry;
}

export const logCanUndo = (fits) => canUndo(logbook, fits);

export function logClear() {
  logbook = blankLog();
  if (api.boardId) clearLog(api.boardId);
}

/* ── live updates from other machines ──────────────────── */

export function subscribe(handlers) {
  const id = api.boardId;
  if (!id) return;

  onSnapshot(
    doc(db, 'boards', id),
    (snap) => {
      // Our own write, echoed back before the server has acknowledged it.
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      boards
        .readBoard(id)
        .then((board) => {
          if (!board) return;
          localSet(MIRROR(id), board);
          // Re-apply this machine's score on top: the setup came from the
          // network, the numbers did not and must not be overwritten by it.
          handlers.match?.({ match: applyPlay(board, loadPlay(id)) });
        })
        .catch(() => {});
    },
    (err) => console.warn('ติดตามกระดานไม่ได้', err),
  );
}

/* ── control access ────────────────────────────────────── */

/**
 * Unlock with the crew code.
 *
 * Throws with something worth reading on screen: `explain` turns Firebase's
 * own error codes into a sentence, and a right code against a missing
 * allowlist entry gets its own, because retyping will never fix that one.
 */
export async function login(code) {
  let user;
  try {
    ({ user } = await signIn(code));
  } catch (err) {
    throw new Error(explain(err));
  }
  // Ask the allowlist here rather than waiting for the auth watcher to write
  // the answer down. The watcher has a network round trip to make first, so
  // anything this function waits for it is a race — and the way that race
  // loses is by telling somebody who typed the right code that the console
  // is set up wrong. The watcher still runs and still agrees; it is just no
  // longer what the screen is waiting on.
  const allowed = await isListed(user.email);
  api.authed = allowed;
  api.email = user.email || '';
  api.notListed = !allowed;
  if (!allowed) {
    throw new Error(
      'รหัสถูก แต่บัญชีกลางยังไม่อยู่ในรายชื่อที่แก้กระดานได้ — ต้องเพิ่มใน allowlist ที่ Firebase Console',
    );
  }
  return true;
}

export async function logout() {
  await signOut();
  api.authed = false;
  api.notListed = false;
}

/* ── the player database ───────────────────────────────── */

export async function library(action, payload, current) {
  let { cast, hidden } = current;

  if (action === 'add') {
    const name = payload.name.trim();
    const at = cast.findIndex((p) => p.name === name);
    const person =
      at === -1
        ? { name, photo: payload.photo || '', addedAt: Date.now() }
        : { ...cast[at], photo: payload.photo || cast[at].photo };
    const id = await people.writePerson(person);
    cast =
      at === -1 ? [...cast, { ...person, id }] : cast.map((p, i) => (i === at ? { ...person, id } : p));
    hidden = hidden.filter((h) => h !== name);
    await people.writeSetting(HIDDEN_KEY, hidden);
  } else if (action === 'remove') {
    await people.deletePerson(payload.id);
    cast = cast.filter((p) => p.id !== payload.id);
  } else if (action === 'hide') {
    hidden = hidden.includes(payload.name) ? hidden : [...hidden, payload.name];
    await people.writeSetting(HIDDEN_KEY, hidden);
  } else if (action === 'unhideAll') {
    hidden = [];
    await people.writeSetting(HIDDEN_KEY, hidden);
  }

  return { cast, hidden };
}

/* ── presets ───────────────────────────────────────────── */

export async function savePreset(preset, presets) {
  const id = await people.writePreset(preset);
  return [...presets, { ...preset, id, createdAt: Date.now() }];
}

export async function deletePreset(id, presets) {
  await people.deletePreset(id);
  return presets.filter((p) => p.id !== id);
}

/* ── the front door's list ─────────────────────────────── */

export const watchBoards = boards.watchBoards;
export const createBoard = boards.createBoard;
export const importBoard = boards.importBoard;
export const deleteBoard = boards.deleteBoard;
export const setArchived = boards.setArchived;
