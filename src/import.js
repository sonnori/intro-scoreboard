/**
 * Reading an export from the old app.
 *
 * The first version of this scoreboard kept everything on a server of ours:
 * one board, one cast list, and a score that travelled with them. This file
 * turns that payload into the shape the current app stores — which is the
 * same setup minus the score, because a score now belongs to the machine that
 * pressed the buttons and nowhere else.
 *
 * Pure on purpose: no network, no Firestore, no DOM. Everything here can be
 * run against a real export in a test, which matters because the data it is
 * built for exists in exactly one copy.
 */

/** Scores do not survive the trip. They were never ours to carry over. */
const unscored = (list) => (list || []).filter(Boolean).map(({ points, ...p }) => ({ ...p, points: 0 }));

const countPlayers = (s) =>
  (s.teams?.a?.players?.length || 0) + (s.teams?.b?.players?.length || 0) + (s.solo?.players?.length || 0);

/**
 * @param {string|object} raw  the file's text, or the parsed object
 * @returns {{state: object, cast: object[], hidden: string[], players: number}}
 * @throws {Error} with a sentence meant for the person holding the file
 */
export function readExport(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    throw new Error('ไฟล์นี้อ่านไม่ออก ต้องเป็นไฟล์ .json ที่ได้จากระบบเก่า');
  }
  if (!data || typeof data !== 'object') throw new Error('ไฟล์นี้ไม่ใช่ข้อมูลกระดาน');

  // An export wraps the board in `match`; a board saved on its own is already
  // the thing. Accept either, so nobody has to know which one they have.
  const match = data.match && typeof data.match === 'object' ? data.match : data;
  const teams = match.teams || {};
  const solo = match.solo || {};

  const state = {
    mode: match.mode === 'solo' ? 'solo' : 'team',
    teams: {
      a: { ...teams.a, players: unscored(teams.a?.players) },
      b: { ...teams.b, players: unscored(teams.b?.players) },
    },
    solo: { players: unscored(solo.players) },
  };
  // Left out when absent so the app fills its own defaults rather than
  // storing an empty object that later reads as "a game with no name".
  if (match.rules && typeof match.rules === 'object') state.rules = match.rules;
  if (match.game && typeof match.game === 'object') state.game = match.game;

  const players = countPlayers(state);
  if (!players) throw new Error('ไฟล์นี้ไม่มีผู้เล่นอยู่เลย อาจเป็นไฟล์คนละอัน');

  const cast = (Array.isArray(data.cast) ? data.cast : [])
    .filter((c) => c && typeof c.name === 'string' && c.name.trim())
    .map((c) => ({ name: c.name.trim(), photo: c.photo || '', addedAt: c.addedAt || Date.now() }));

  const hidden = (Array.isArray(data.hidden) ? data.hidden : []).filter(
    (h) => typeof h === 'string' && h.trim(),
  );

  return { state, cast, hidden, players };
}

/**
 * What to say before anything is written, so the choice is made on facts
 * rather than on a filename.
 */
export function describeExport({ state, cast, players }) {
  const bits = [`ผู้เล่น ${players} คน`];
  if (state.mode === 'team') {
    const a = state.teams.a.name || 'ทีมซ้าย';
    const b = state.teams.b.name || 'ทีมขวา';
    bits.push(`${a} พบ ${b}`);
  } else {
    bits.push('โหมดเดี่ยว');
  }
  if (cast.length) bits.push(`รายชื่อนักแสดง ${cast.length} คน`);
  if (state.rules?.target) bits.push(`${state.rules.target} แต้มชนะ`);
  return bits.join(' · ');
}
