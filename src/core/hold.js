/**
 * How long a face must be held before it scores.
 *
 * WHY THIS IS A SETTING AND NOT A NUMBER. On a touchscreen a point is given
 * by stabbing at a face, and a sleeve, a passing thumb or a steadying hand on
 * the bezel gives one too. Requiring the press to last makes the accident
 * impossible to have by accident. It also costs something real: the operator
 * is scoring to the rhythm of the show, and every millisecond here is a
 * millisecond the board looks frozen. There is no duration that is right for
 * every room, so the room picks.
 *
 * WHERE THE CHOICE LIVES, and why it is not in the settings drawer with the
 * rest. Everything in that drawer is SETUP: it goes to the server and it
 * needs the crew code, because it changes the board for every machine that
 * opens it. This is neither. It describes the person holding the laptop —
 * a studio touchscreen wants a long press, a producer reviewing on a mouse
 * wants none — and it has to be changeable mid-taping without anybody
 * fetching a password. So it travels with `sound` and the scores, in
 * localStorage, per machine. The rail carries it for the same reason.
 *
 * OFF IS THE DEFAULT, deliberately, even though the feature exists because
 * somebody wanted it. A board that suddenly stopped responding to a tap would
 * read as broken to every operator who had not been told, and this is the one
 * screen where "is it broken?" is asked with a camera running.
 */

/** Milliseconds. 0 means a tap scores, which is how the board has always worked. */
export const HOLDS = [0, 500, 1000, 2000];

export const DEFAULT_HOLD = 0;

/**
 * A stored value made safe to use.
 *
 * Anything that is not one of the offered durations becomes OFF rather than
 * the nearest match. A machine that read a number this build does not offer
 * is a machine whose copy was written by a different version of the app, and
 * guessing what somebody meant is how a board ends up needing a two-second
 * press that nobody chose.
 */
export const holdMs = (value) => (HOLDS.includes(Number(value)) ? Number(value) : DEFAULT_HOLD);

/** What the rail says. Whole seconds lose the decimal: "1 วิ", not "1.0 วิ". */
export const holdLabel = (ms) =>
  holdMs(ms) === 0 ? 'ปิด' : `${String(holdMs(ms) / 1000).replace(/\.0$/, '')} วิ`;

/** The next duration in the ring, for a chip that cycles rather than a menu. */
export const nextHold = (ms) => HOLDS[(HOLDS.indexOf(holdMs(ms)) + 1) % HOLDS.length];
