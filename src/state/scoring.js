/**
 * Awarding a point.
 *
 * Four things happen and they happen in this order: the number moves, the row
 * is written, the machine makes a noise, the floor flashes. The first two are
 * the record and must not wait on the last two — a WebAudio context that
 * refuses to start, or a 3D stage that failed to load, must never be able to
 * stop a point from being scored in front of a camera.
 */
import { signal } from '@preact/signals';
import { evaluate, rosterOf } from '../core/match.js';
import * as session from '../data/session.js';
import { sfx } from '../core/sound.js';
import { commit, match, patchPlayer, refreshLog, say } from './board.js';

/**
 * Moments, not state.
 *
 * A tap and a win are things that HAPPENED. If they were stored as values,
 * re-rendering the same score would fire the shockwave again. Each carries
 * the clock it happened at, and the stage watches that rather than the value.
 */
export const pulse = signal(null);
export const burst = signal(null);

/** Which side a roster key is, for the log and the floor. */
const sideOf = (state, key, id) => {
  if (key !== 'solo') return key;
  const at = state.solo.players.findIndex((p) => p.id === id);
  return at === -1 ? null : String(at);
};

const colorOf = (state, key, id) =>
  key === 'solo'
    ? rosterOf(state, 'solo').find((p) => p.id === id)?.color
    : state.teams[key].color;

export function award(rosterKey, id, delta) {
  const state = match.value;
  if (!state) return;

  const player = rosterOf(state, rosterKey).find((p) => p.id === id);
  if (!player) return;

  const points = Math.max(0, (player.points || 0) + delta);
  if (points === player.points) return; // already at nil, minus does nothing

  const next = patchPlayer(rosterKey, id, { points });
  const after = evaluate(next);

  // The record first, and on this machine only. See data/session.js.
  commit(next, { scores: true });
  session.logAppend({
    at: Date.now(),
    match: next.matchNo,
    team: rosterKey,
    side: sideOf(next, rosterKey, id),
    who: player.name,
    delta,
    pts: points,
    a: after.mode === 'team' ? after.a : 0,
    b: after.mode === 'team' ? after.b : 0,
  });
  refreshLog();

  // Then the show. Everything below is allowed to fail.
  try {
    if (next.sound && delta > 0) sfx.score(rosterKey === 'b' ? 'b' : 'a');
    if (next.sound && delta < 0) sfx.undo();
    if (next.sound && after.winner && !evaluate(state).winner) sfx.win();
  } catch {
    /* no audio on this machine; the point still counted */
  }

  if (delta > 0) pulse.value = { side: rosterKey === 'b' ? 'b' : 'a', at: Date.now() };
  if (after.winner && !evaluate(state).winner) {
    burst.value = { color: colorOf(next, rosterKey, id) || '#ffffff', at: Date.now() };
  }
}

/**
 * Cancel the newest row that belongs to the match and format on screen.
 *
 * What counts as undoable is the caller's business, not the log's: a row from
 * match 3 must not be cancelled while match 4 is on air, and a solo row must
 * not be cancelled by a team board. That test lives here, where both facts
 * are known.
 */
export function undo() {
  const state = match.value;
  if (!state) return;

  const fits = (e) => e.match === state.matchNo && (e.team === 'solo') === (state.mode === 'solo');
  const entry = session.logUndo(fits);
  if (!entry) return say('ไม่มีอะไรให้ย้อนแล้ว');

  const list = rosterOf(state, entry.team);
  const player = list.find((p) => p.name === entry.who);
  if (!player) {
    refreshLog();
    return say(`ย้อนแถวของ ${entry.who} แล้ว แต่คนนี้ไม่อยู่ในรายชื่อแล้ว คะแนนเลยไม่ขยับ`);
  }

  commit(patchPlayer(entry.team, player.id, { points: Math.max(0, player.points - entry.delta) }), {
    scores: true,
  });
  refreshLog();
  try {
    if (state.sound) sfx.undo();
  } catch {
    /* ignore */
  }
  return say(`ย้อน ${entry.who} แล้ว`);
}

/**
 * Start the next match.
 *
 * Only the numbers go back to nil — the line-up, the rules and the game stay,
 * because the next match of a taping is the same people playing again. The
 * match number goes up, which is what keeps the log's rows apart: undo will
 * not reach back into match 3 once match 4 has started.
 *
 * Scores only, so it never goes near the network.
 */
export function newMatch() {
  const state = match.value;
  if (!state) return;
  const zero = (list) => list.map((p) => ({ ...p, points: 0 }));

  commit(
    {
      ...state,
      matchNo: (state.matchNo || 1) + 1,
      teams: {
        ...state.teams,
        a: { ...state.teams.a, players: zero(state.teams.a.players) },
        b: { ...state.teams.b, players: zero(state.teams.b.players) },
      },
      solo: { ...state.solo, players: zero(state.solo.players) },
    },
    { scores: true },
  );
  say(`เริ่มแมตช์ ${(state.matchNo || 1) + 1}`);
}

/** Give a point by slot rather than by id — what a keyboard shortcut knows. */
export function awardSlot(rosterKey, index, delta) {
  const state = match.value;
  if (!state) return;
  const player = rosterOf(state, rosterKey)[index];
  if (player) award(rosterKey, player.id, delta);
}
