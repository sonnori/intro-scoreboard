/**
 * What happened, in order, with the clock on it.
 *
 * The board has always known the score. It has never known how the score got
 * there — a tap moved a number and the moment was gone, and the undo stack
 * that remembered it lived in a variable that a page refresh emptied. So the
 * question an operator actually asks between takes, "hang on, who got that
 * one, and which question were we on?", had no answer anywhere.
 *
 * This is that answer: one row per tap, appended and never rewritten.
 *
 * It lives where the score lives — this machine's localStorage, keyed by
 * board, going nowhere near the network. Same reasoning as play.js: a record
 * of a taping that depends on studio wifi is a record that can be lost
 * mid-take, and the whole point of it is to be there afterwards.
 *
 * Three things are deliberate:
 *
 *   It stores the names, not just the ids. A log records what was true at the
 *   time. If somebody is renamed next week, last week's rows must still say
 *   who scored, so the name is copied in rather than looked up on the way out.
 *
 *   It stores the score each tap arrived at. That is derivable by replaying,
 *   but only if nothing was ever trimmed — and this list is capped, because
 *   localStorage is a few megabytes for everything. Writing the number down
 *   costs a dozen bytes and survives the trim.
 *
 *   It does not store question numbers. Those shift when a row is cancelled,
 *   so deriving them on the way to the screen is the only way they cannot
 *   drift out of step with the rows they number. See `numberEntries`.
 */

const KEY = (boardId) => `scoreboard/log/${boardId}`;
const PREFIX = 'scoreboard/log/';

/**
 * How much history to keep.
 *
 * A taping runs perhaps a hundred questions, so CAP holds several of them —
 * far enough back that nobody reaches the edge during a shoot. KEEP is lower
 * than play.js's fifty boards on purpose: if storage ever gets tight, the
 * scores are what must survive and the logs are what can go.
 */
const CAP = 500;
const KEEP = 20;

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export function blankLog() {
  return { entries: [], seq: 0, updatedAt: 0 };
}

/**
 * Drop the least recently touched boards' logs once there are too many.
 *
 * `mine` is never the one just written, whatever the clock says. Two boards
 * saved inside the same millisecond tie on `updatedAt`, and a tie leaves the
 * sort holding them in whatever order storage enumerated — which could put
 * the board that is on air right now at the wrong end of the list and delete
 * the take in progress. Naming the exemption is cheaper than trusting a clock
 * with millisecond resolution to break the tie.
 */
function prune(keep) {
  try {
    const mine = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX) && key !== keep) mine.push([key, read(key, {}).updatedAt || 0]);
    }
    if (mine.length < KEEP) return;
    mine.sort((a, b) => b[1] - a[1]);
    for (const [key] of mine.slice(KEEP - 1)) localStorage.removeItem(key);
  } catch {
    /* nothing here is worth failing a save over */
  }
}

export function loadLog(boardId) {
  const saved = read(KEY(boardId), null);
  if (!saved || !Array.isArray(saved.entries)) return blankLog();
  // `seq` was added after the first rows existed; derive it rather than hand
  // out a number some row is already wearing.
  const seq = Number.isFinite(saved.seq)
    ? saved.seq
    : saved.entries.reduce((top, e) => Math.max(top, e.seq || 0), 0);
  return { entries: saved.entries, seq, updatedAt: saved.updatedAt || 0 };
}

export function saveLog(boardId, log) {
  const next = { ...log, updatedAt: Date.now() };
  try {
    localStorage.setItem(KEY(boardId), JSON.stringify(next));
    prune(KEY(boardId));
  } catch {
    // Out of quota, or storage disabled. The match keeps running and the log
    // keeps filling in memory; refusing to score because a record could not be
    // written would be very much the worse failure.
  }
  return next;
}

export function clearLog(boardId) {
  try {
    localStorage.removeItem(KEY(boardId));
  } catch {
    /* ignore */
  }
}

/**
 * Add a row.
 *
 * `seq` only ever goes up, including across a trim, so two rows can never
 * share one even after the oldest have been dropped.
 */
export function appendEntry(log, entry) {
  const seq = log.seq + 1;
  const entries = [...log.entries, { ...entry, seq, undone: false }];
  return { ...log, seq, entries: entries.length > CAP ? entries.slice(-CAP) : entries };
}

/**
 * Cancel the most recent row that `fits`, and say which one that was.
 *
 * The row stays in the list, marked. Deleting it would be tidier to read and
 * dishonest to keep: the point of a record is that it still shows the board
 * briefly said something else. `numberEntries` skips cancelled rows, so the
 * question numbering closes over the gap and only the row itself remembers.
 *
 * `fits` is the caller's, because what is undoable depends on the match and
 * the format showing right now, which this module has no business knowing.
 */
export function undoLast(log, fits = () => true) {
  for (let i = log.entries.length - 1; i >= 0; i--) {
    const entry = log.entries[i];
    if (entry.undone || !fits(entry)) continue;
    const entries = log.entries.slice();
    entries[i] = { ...entry, undone: true, undoneAt: Date.now() };
    return { log: { ...log, entries }, entry };
  }
  return { log, entry: null };
}

/** Is there anything left to cancel? Answers the undo button. */
export function canUndo(log, fits = () => true) {
  return log.entries.some((e) => !e.undone && fits(e));
}

/**
 * Hand each row the question number it was.
 *
 * Counted, not stored. One point is one question, so the running count of a
 * match's standing rows is the question they were on — which also means it
 * agrees with the `played` figure the board itself derives, because both are
 * the same sum. A cancelled row takes no number and the rows after it move
 * down; a minus-one correction takes no number either and puts the count
 * back, exactly as it put the score back.
 *
 * Rows must arrive oldest first. Returns copies — the stored rows are left
 * alone, so a number can never be written back into the record.
 */
export function numberEntries(entries) {
  const count = new Map();
  return entries.map((e) => {
    if (e.undone) return { ...e, no: 0 };
    const at = Math.max(0, (count.get(e.match) || 0) + e.delta);
    count.set(e.match, at);
    return { ...e, no: e.delta > 0 ? Math.max(1, at) : 0 };
  });
}

/**
 * The log as a spreadsheet, for the edit suite.
 *
 * Every row carries the wall clock it happened at, which is the one thing the
 * board knows and an editor scrubbing three hours of rushes does not: match
 * the timestamps against the camera's and the moment a score flipped is found
 * without watching for it.
 *
 * Both a readable local time and the full ISO instant go in — the first for
 * the person reading, the second so a machine reading it knows the timezone.
 */
export function toCsv(entries, { unit = 'แต้ม' } = {}) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const clock = (ms) =>
    new Date(ms).toLocaleTimeString('th-TH', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const head = ['ลำดับ', 'แมตช์', `ข้อที่ (${unit})`, 'เวลา', 'เวลาเต็ม', 'ผู้เล่น', 'ฝั่ง', 'แต้ม', 'รวมของคนนี้', 'คะแนนหลังจากนี้', 'สถานะ'];
  const rows = numberEntries(entries).map((e) => [
    e.seq,
    e.match,
    e.no || '',
    clock(e.at),
    new Date(e.at).toISOString(),
    e.who,
    e.side || '',
    e.delta > 0 ? `+${e.delta}` : String(e.delta),
    e.pts,
    e.team === 'solo' ? e.pts : `${e.a}-${e.b}`,
    e.undone ? 'ยกเลิกแล้ว' : '',
  ]);

  // Excel on a Thai Windows opens a UTF-8 CSV as mojibake without the BOM.
  return `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
