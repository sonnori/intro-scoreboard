/**
 * A press that has to last.
 *
 * One gesture, two ways in. A finger on a face and a finger on Q are the same
 * act — "this person scored" — and if only the touchscreen asked for a held
 * press, the guard would be half a guard: the operator who runs the show from
 * the keyboard would keep giving points by accident, and the ring that says
 * WHO is about to get one would never appear for them. So the press lives
 * here rather than inside the card, and both inputs drive the same signal.
 *
 * It holds a moment, not a mode. `holding` is what is happening right now and
 * nothing is derived from it but the ring; the point itself is awarded by the
 * timer and recorded by scoring.js exactly as a tap would record it, so
 * nothing downstream — the log, the sound, the floor, the win — can tell the
 * two apart. That is deliberate: this is an input guard, not a new way to
 * score, and a feature that reached into the record would be a new way to
 * score.
 */
import { signal } from '@preact/signals';
import { holdMs } from '../core/hold.js';
import { rosterOf } from '../core/match.js';
import { match } from './board.js';
import { award } from './scoring.js';

/**
 * `{ rosterKey, id, ms, at }` while a press is being held, else null.
 *
 * `ms` rides along so the ring can set its own duration without reading the
 * setting a second time — a ring that swept for a different length than the
 * timer would be a ring that lies, and this one's whole job is to say when
 * the point lands.
 */
export const holding = signal(null);

/** `{ id, at }` for the moment a held press completed. Clears itself. */
export const landed = signal(null);

let timer = null;
let clearPop = null;

/**
 * Begin a press.
 *
 * Starting a press on a second face while one is already running cancels the
 * first rather than running both: two rings filling at once would promise two
 * points, and only one of them is about to happen.
 */
export function beginHold(rosterKey, id, ms) {
  if (!ms) return false;
  cancelHold();
  holding.value = { rosterKey, id, ms, at: Date.now() };
  timer = setTimeout(() => {
    timer = null;
    const held = holding.value;
    holding.value = null;
    if (!held) return;
    landed.value = { id: held.id, at: Date.now() };
    clearTimeout(clearPop);
    clearPop = setTimeout(() => {
      landed.value = null;
    }, POP_MS);
    award(held.rosterKey, held.id, 1);
  }, ms);
  return true;
}

/** Let go before the ring closed. Nothing is scored and nothing is said. */
export function cancelHold() {
  clearTimeout(timer);
  timer = null;
  if (holding.value) holding.value = null;
}

/**
 * Begin a press on a seat named by POSITION rather than by id.
 *
 * What a keyboard knows is "the third key on the left", the same thing
 * awardSlot takes. Answering false when there is nothing to hold — no board,
 * no such seat, or the setting is off — is what lets useHotkeys fall through
 * to scoring at once without knowing anything about the setting.
 *
 * It reads the setting itself instead of being handed it, and that is the
 * whole point. useHotkeys binds its listener once and keeps it; whatever it
 * closed over on that render it keeps seeing. Handed the number, this read
 * the value the setting had when the board opened — which is OFF — so every
 * letter key went on scoring instantly while the faces held properly, and
 * nothing on screen said so. `match` is a signal: asking it is always asking
 * now.
 */
export function holdSlot(rosterKey, index) {
  const state = match.value;
  if (!state) return false;
  const player = rosterOf(state, rosterKey)[index];
  if (!player) return false;
  return beginHold(rosterKey, player.id, holdMs(state.hold));
}

/** True while this exact seat is the one being held. */
export const isHolding = (id) => holding.value?.id === id;

/**
 * How long the face stays popped after a point lands.
 *
 * Exported because the stylesheet needs the same number and a comment saying
 * "keep these in step" is not a mechanism — hold.test.mjs reads both.
 */
export const POP_MS = 260;
