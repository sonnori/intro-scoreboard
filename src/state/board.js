/**
 * The running match, as signals.
 *
 * Why signals and not "re-render the app": a tap on +1 has to move one number
 * on a screen somebody is pointing a camera at. The old app answered that with
 * `rosterSignature()` and `shapeSignature()` — two functions whose entire job
 * was deciding whether the hand-built DOM needed rebuilding. That is a diffing
 * cache, written by hand, 1,788 lines deep. A signal does it properly: the
 * score text node subscribes to the score, so +1 touches the score and
 * nothing else re-renders. The two signature functions are gone.
 *
 * `match` is the one source. Everything a screen needs that can be worked out
 * from it is `computed` here rather than passed down as a prop, so no two
 * components can disagree about who is winning.
 */
import { batch, computed, signal } from '@preact/signals';
import { evaluate, hydrate, rosterOf } from '../core/match.js';
import { applyTheme, themeById } from '../core/themes.js';
import * as session from '../data/session.js';

/** The match, or null while we are still asking the server for it. */
export const match = signal(null);

/** Everything else the board has to say, derived — never stored. */
export const view = computed(() => (match.value ? evaluate(match.value) : null));

export const theme = computed(() => themeById(match.value?.theme));

/** Who is at the keyboard. Mirrors data/session.js's `api`, as a signal. */
export const access = signal({ authed: false, email: '', notListed: false, degraded: false });

/** 'loading' | 'ready' | 'missing' — what the board page should be showing. */
export const phase = signal('loading');

/** The log, kept as a signal so the sheet redraws when a row lands. */
export const logRows = signal([]);

/**
 * The shared cast and the saved formats.
 *
 * Signals rather than props because the player sheet and the drawer both need
 * them and neither is a child of the other — passing them down would mean the
 * board page holding state it never looks at.
 */
export const cast = signal([]);
export const hidden = signal([]);
export const presets = signal([]);

/** Something the operator needs told. Cleared by the toast itself. */
export const notice = signal(null);

export const say = (text, tone = 'info') => {
  notice.value = text ? { text, tone, at: Date.now() } : null;
};

/* ── reading the world in ──────────────────────────────── */

const syncAccess = () => {
  access.value = {
    authed: session.api.authed,
    email: session.api.email,
    notListed: session.api.notListed,
    degraded: session.api.degraded,
  };
};

export async function openBoard() {
  /*
   * First, the board this machine already has — no network, no await.
   *
   * index.html dressed the page from the cached mirror before the first
   * pixel; this fills it from the same mirror before the first request. The
   * point of doing it here rather than after the bootstrap below is the
   * <img>: a face cannot start downloading until something has decided whose
   * face it is, and on the deployed site that decision used to wait 5.3
   * seconds for Firestore. Now it is made on the first frame and corrected
   * when the server answers. See session.resume() for the measurement.
   */
  const early = session.resume(hydrate);
  if (early) {
    batch(() => {
      match.value = early;
      logRows.value = session.logEntries();
      phase.value = 'ready';
    });
    // The one thing index.html could not decide: it has no stylesheet yet to
    // read --stage-void out of, so the browser's own chrome is still untinted.
    applyTheme(early.theme);
  }

  const data = await session.bootstrap(hydrate);
  syncAccess();

  if (session.api.missing) {
    phase.value = 'missing';
    return null;
  }

  batch(() => {
    match.value = data.match;
    logRows.value = session.logEntries();
    cast.value = data.cast || [];
    hidden.value = data.hidden || [];
    presets.value = data.presets || [];
    phase.value = 'ready';
  });

  // index.html already painted this board in its theme from the cached mirror.
  // This is the correction for a board whose look changed since, and it is a
  // no-op the rest of the time — which is the point.
  applyTheme(data.match.theme);

  session.onAccessChange(syncAccess);
  session.onSaveError((msg) => say(`บันทึกขึ้นเซิร์ฟเวอร์ไม่ได้: ${msg}`, 'bad'));
  session.subscribe({
    match: ({ match: incoming }) => {
      match.value = incoming;
      applyTheme(incoming.theme);
    },
  });

  return data;
}

/* ── changing it ───────────────────────────────────────── */

/**
 * Change the match.
 *
 * `scores` says which side of this app's one line the change falls on: true
 * means only numbers moved, and numbers never go to the network. Everything
 * that awards a point passes true; everything that edits the setup does not.
 * See data/session.js — the branch is one `if` and it is the whole app.
 */
export function commit(next, { scores = false } = {}) {
  match.value = next;
  session.saveMatch(next, scores ? {} : null);
}

/**
 * A copy of the match with one player changed.
 *
 * Reads the live signal rather than taking a state, because every caller but
 * one wants "the match as it is now" and passing it in gave two of them a
 * chance to pass a stale one.
 */
export function patchPlayer(rosterKey, id, change) {
  const list = rosterOf(match.value, rosterKey).map((p) =>
    p.id === id ? { ...p, ...change } : p,
  );
  return withRoster(match.value, rosterKey, list);
}

/** A copy of `state` with one roster replaced. */
export function withRoster(state, rosterKey, players) {
  if (rosterKey === 'solo') return { ...state, solo: { ...state.solo, players } };
  return {
    ...state,
    teams: { ...state.teams, [rosterKey]: { ...state.teams[rosterKey], players } },
  };
}

export function refreshLog() {
  logRows.value = session.logEntries();
}
