/**
 * Storage for a board collection, as opposed to the single board in _store.mjs.
 *
 * The old shape kept the whole app in one Redis key: the match, every saved
 * preset, and the player library with its avatars inlined as base64. That is
 * what ran the Upstash plan out of bandwidth in November — the board's "has
 * anything changed?" poll was dragging a megabyte across the wire every 1.2
 * seconds to find out an integer.
 *
 * With many boards and a player library shared across every production, one
 * document would only grow. So it is split along the lines things are actually
 * read on:
 *
 *   scoreboard:boards          index for the home page — no scores, no photos
 *   scoreboard:board:<id>      one board: its match, its game, its line-up
 *   scoreboard:board:<id>:v    that board's version counter
 *   scoreboard:library         people and their photos, shared by every board
 *   scoreboard:templates       per-show starting points
 *   scoreboard:meta:v          bumped when the index, library or templates move
 *
 * Opening the home page reads the index alone. Opening a board reads that
 * board. Nothing reads a photo it is not about to show.
 *
 * Nothing here touches `scoreboard:db`. The old key keeps the board that is
 * being used for shoots right now, and it stays untouched until the new shape
 * has been proved on real tapings.
 */

import { redis, hasStore } from './_store.mjs';

const INDEX = 'scoreboard:boards';
const LIBRARY = 'scoreboard:library';
const TEMPLATES = 'scoreboard:templates';
// One counter for everything that is not a board. The index, the library and
// the templates all change rarely and always together with somebody looking at
// the screen, so splitting them into three counters would buy nothing and cost
// a round trip.
const META_V = 'scoreboard:meta:v';

const boardKey = (id) => `scoreboard:board:${id}`;
const boardVersionKey = (id) => `scoreboard:board:${id}:v`;

/** Short, sortable, and readable in a URL — `/b/B-m4x8q2k-7f3a`. */
export const newId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** In-process fallback, so a board still runs with no store configured. */
const memory = { index: [], boards: new Map(), library: null, templates: [], metaV: 0 };

export function blankBoard(name = 'กระดานใหม่') {
  return {
    name,
    version: 0,
    matchNo: 1,
    sound: true,
    mode: 'team',
    game: { name: '', unit: 'แต้ม' },
    rules: { target: 15, deuce: true, cap: 0, track: false },
    teams: {
      a: { name: 'ทีมซ้าย', color: '#3B6BFF', players: [] },
      b: { name: 'ทีมขวา', color: '#FF4438', players: [] },
    },
    solo: { players: [] },
  };
}

export const blankLibrary = () => ({ players: [], hidden: [] });

async function getJSON(key, fallback) {
  try {
    const raw = await redis(['GET', key]);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// ── the home page ───────────────────────────────────────────────────────────

/**
 * Every board, without the weight of any of them.
 *
 * An entry carries only what the home page draws: who it is and when it last
 * moved. Scores and photos stay in the board itself, so this list stays small
 * however many tapings pile up behind it.
 */
export async function listBoards() {
  if (!hasStore) return memory.index;
  return getJSON(INDEX, []);
}

const indexEntry = (board, id) => ({
  id,
  name: board.name,
  game: board.game?.name || '',
  mode: board.mode,
  players:
    board.mode === 'solo'
      ? board.solo?.players?.length || 0
      : (board.teams?.a?.players?.length || 0) + (board.teams?.b?.players?.length || 0),
  updatedAt: Date.now(),
});

// ── one board ───────────────────────────────────────────────────────────────

export async function readBoard(id) {
  if (!hasStore) return memory.boards.get(id) || null;
  return getJSON(boardKey(id), null);
}

/**
 * Save a board and keep the index in step with it.
 *
 * The board, its counter and the index go in one MSET. Written separately, a
 * failure between them would leave the home page describing a board that no
 * longer looks like that — and on a shoot day the home page is how an operator
 * finds the right board in the first place.
 */
export async function writeBoard(id, board) {
  const next = { ...board, version: (board.version || 0) + 1 };
  if (!hasStore) {
    memory.boards.set(id, next);
    const rest = memory.index.filter((b) => b.id !== id);
    memory.index = [indexEntry(next, id), ...rest];
    memory.metaV += 1;
    return next;
  }
  const index = await listBoards();
  const merged = [indexEntry(next, id), ...index.filter((b) => b.id !== id)];
  await redis([
    'MSET',
    boardKey(id),
    JSON.stringify(next),
    boardVersionKey(id),
    String(next.version),
    INDEX,
    JSON.stringify(merged),
  ]);
  await redis(['INCR', META_V]);
  return next;
}

export async function createBoard(name, seed) {
  const id = newId('B');
  const board = { ...blankBoard(name), ...seed, name, version: 0 };
  await writeBoard(id, board);
  return { id, board };
}

/**
 * Remove a board.
 *
 * The index is rewritten first. If the DEL that follows fails, the board is
 * already invisible and a stray key is all that is left behind — the opposite
 * order would leave the home page pointing at a board that no longer loads.
 */
export async function deleteBoard(id) {
  if (!hasStore) {
    memory.boards.delete(id);
    memory.index = memory.index.filter((b) => b.id !== id);
    memory.metaV += 1;
    return;
  }
  const index = await listBoards();
  await redis(['SET', INDEX, JSON.stringify(index.filter((b) => b.id !== id))]);
  await redis(['DEL', boardKey(id), boardVersionKey(id)]);
  await redis(['INCR', META_V]);
}

// ── shared across every board ───────────────────────────────────────────────

export async function readLibrary() {
  if (!hasStore) return (memory.library ??= blankLibrary());
  return getJSON(LIBRARY, blankLibrary());
}

export async function writeLibrary(library) {
  if (!hasStore) {
    memory.library = library;
    memory.metaV += 1;
    return library;
  }
  await redis(['SET', LIBRARY, JSON.stringify(library)]);
  await redis(['INCR', META_V]);
  return library;
}

export async function readTemplates() {
  if (!hasStore) return memory.templates;
  return getJSON(TEMPLATES, []);
}

export async function writeTemplates(templates) {
  if (!hasStore) {
    memory.templates = templates;
    memory.metaV += 1;
    return templates;
  }
  await redis(['SET', TEMPLATES, JSON.stringify(templates)]);
  await redis(['INCR', META_V]);
  return templates;
}

// ── what the open board asks for every 1.2 seconds ──────────────────────────

/**
 * Two counters in one round trip, a few bytes back.
 *
 * This is the call that gets made relentlessly for as long as a board is on a
 * studio screen, so it must never grow into something that reads a document.
 * That mistake cost a full day and a database.
 */
export async function readVersions(boardId) {
  if (!hasStore) return { board: memory.boards.get(boardId)?.version || 0, meta: memory.metaV };
  try {
    const [board, meta] = await redis(['MGET', boardVersionKey(boardId), META_V]);
    return { board: Number(board) || 0, meta: Number(meta) || 0 };
  } catch {
    return { board: 0, meta: 0 };
  }
}
