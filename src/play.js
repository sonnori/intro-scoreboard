/**
 * The scores, which belong to this machine and nowhere else.
 *
 * A board is two things that used to be one. Its *setup* — who is playing,
 * what the rules are, what the game is called — is prepared ahead of time,
 * possibly from somebody else's laptop, and lives on the server. Its *play* —
 * the points, which match number we are on — happens on the one laptop plugged
 * into the studio screen, and lives here.
 *
 * Splitting them is what let the 1.2-second poll go away entirely. Not made
 * cheaper: removed, along with the reason it existed. A taping now needs no
 * network at all. The studio wifi can drop and the operator keeps scoring.
 *
 * The cost, accepted deliberately: a half-finished match resumes only on the
 * machine it was played on. That matches how the shoot actually runs.
 */

const KEY = (boardId) => `scoreboard/play/${boardId}`;
const PREFIX = 'scoreboard/play/';

// Boards come and go across months of tapings; their leftover scores should
// not pile up forever in a store that is capped at a few megabytes.
const KEEP = 50;

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export function blankPlay() {
  return { points: {}, matchNo: 1, sound: true, updatedAt: 0 };
}

/**
 * Drop the least recently touched boards once there are too many.
 *
 * Runs on save, where a failure is already survivable, so a browser that
 * refuses to enumerate storage just means no pruning rather than a lost score.
 */
function prune() {
  try {
    const mine = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) mine.push([key, read(key, {}).updatedAt || 0]);
    }
    if (mine.length <= KEEP) return;
    mine.sort((a, b) => b[1] - a[1]);
    for (const [key] of mine.slice(KEEP)) localStorage.removeItem(key);
  } catch {
    /* nothing here is worth failing a save over */
  }
}

export const loadPlay = (boardId) => ({ ...blankPlay(), ...read(KEY(boardId), null) });

export function savePlay(boardId, play) {
  const next = { ...play, updatedAt: Date.now() };
  try {
    localStorage.setItem(KEY(boardId), JSON.stringify(next));
    prune();
  } catch {
    // Out of quota, or storage disabled. The match keeps running from memory —
    // refusing to score because a cache is full would be the worse failure.
  }
  return next;
}

export function clearPlay(boardId) {
  try {
    localStorage.removeItem(KEY(boardId));
  } catch {
    /* ignore */
  }
}

/**
 * Put the scores back onto the line-up the server knows about.
 *
 * The setup can have moved since this machine last played: somebody prepares
 * tomorrow's tape and swaps a player out. So the server's line-up decides who
 * exists, and the local points only say what those people have scored.
 *
 * A player who was dropped from the line-up loses their points with them —
 * otherwise removing somebody and adding them back would resurrect a score
 * from a different match.
 */
export function applyPlay(board, play) {
  const points = play.points || {};
  const withPoints = (list) =>
    (list || []).map((player) => ({ ...player, points: points[player.id] || 0 }));

  return {
    ...board,
    matchNo: play.matchNo || 1,
    sound: play.sound !== false,
    teams: {
      ...board.teams,
      a: { ...board.teams.a, players: withPoints(board.teams?.a?.players) },
      b: { ...board.teams.b, players: withPoints(board.teams?.b?.players) },
    },
    solo: { ...board.solo, players: withPoints(board.solo?.players) },
  };
}

/**
 * Take the scores back out of a running match, ready to store.
 *
 * Only the points travel. Names, colours and rules belong to the setup on the
 * server, and writing a local copy of them back would let a stale tab quietly
 * undo an edit somebody made from another machine.
 */
export function extractPlay(state, previous = blankPlay()) {
  const points = {};
  for (const list of [state.teams?.a?.players, state.teams?.b?.players, state.solo?.players]) {
    for (const player of list || []) points[player.id] = player.points || 0;
  }
  return { ...previous, points, matchNo: state.matchNo || 1, sound: state.sound !== false };
}
