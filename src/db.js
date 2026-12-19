/**
 * The shared half of a scoreboard: who is playing, what the game is, what the
 * rules are. Everything here is read by any machine that opens the board.
 *
 * The score is NOT here, and that is the whole design. A score belongs to the
 * laptop plugged into the studio screen, in localStorage (see play.js), where
 * no network can lose it mid-take. What travels is the setup, so somebody can
 * prepare a board the day before and somebody else can open it in the studio.
 *
 * Photos live in a subcollection rather than inside the board document. A
 * board carrying eight base64 portraits would sit near Firestore's 1 MB
 * document ceiling, and the home page would download every face on a list it
 * only needs names for.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase.js';
import { defaults, hydrate } from './store.js';

const BOARDS = 'boards';
const PHOTOS = 'photos';

const boardRef = (id) => doc(db, BOARDS, id);
const photosRef = (id) => collection(db, BOARDS, id, PHOTOS);

export const newId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Players as the server should hold them: no score, no photo bytes. */
const lean = (players) =>
  (players || []).map(({ points, photo, ...rest }) => rest);

/**
 * A board document, built from the running state.
 *
 * `points` and `photo` are dropped rather than zeroed, so that anybody reading
 * this collection can see at a glance that scores and images are not kept
 * here. A stored zero would look like a score that happens to be nil.
 */
function forStorage(state, name) {
  return {
    name,
    mode: state.mode === 'solo' ? 'solo' : 'team',
    game: { ...state.game },
    rules: { ...state.rules },
    teams: {
      a: { ...state.teams.a, players: lean(state.teams.a.players) },
      b: { ...state.teams.b, players: lean(state.teams.b.players) },
    },
    solo: { players: lean(state.solo.players) },
    updatedAt: serverTimestamp(),
  };
}

/** What the home page needs, and nothing else. */
function summarise(id, data) {
  const players =
    data.mode === 'solo'
      ? data.solo?.players?.length || 0
      : (data.teams?.a?.players?.length || 0) + (data.teams?.b?.players?.length || 0);
  return {
    id,
    name: data.name || 'ไม่มีชื่อ',
    game: data.game?.name || '',
    mode: data.mode === 'solo' ? 'solo' : 'team',
    players,
    // A board saved a moment ago has no server time yet; treat it as now
    // rather than as 1970, which would sort it to the bottom of the list.
    updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
  };
}

export async function listBoards() {
  const snap = await getDocs(query(collection(db, BOARDS), orderBy('updatedAt', 'desc')));
  return snap.docs.map((d) => summarise(d.id, d.data()));
}

/**
 * The live list for the home page. Firestore pushes changes, so a board
 * someone else creates appears without anybody reloading.
 */
export function watchBoards(onChange, onError) {
  return onSnapshot(
    query(collection(db, BOARDS), orderBy('updatedAt', 'desc')),
    (snap) => onChange(snap.docs.map((d) => summarise(d.id, d.data()))),
    onError,
  );
}

/** The full board, photos merged back onto the players they belong to. */
export async function readBoard(id) {
  const snap = await getDoc(boardRef(id));
  if (!snap.exists()) return null;

  const state = hydrate(snap.data());
  const photos = new Map();
  for (const d of (await getDocs(photosRef(id))).docs) photos.set(d.id, d.data().data || '');

  const dress = (list) => list.map((p) => ({ ...p, photo: photos.get(p.id) || '', points: 0 }));
  state.teams.a.players = dress(state.teams.a.players);
  state.teams.b.players = dress(state.teams.b.players);
  state.solo.players = dress(state.solo.players);
  state.name = snap.data().name || '';
  return state;
}

export async function createBoard(name, seed) {
  const id = newId();
  // structuredClone so a board started from a template is a copy, not a link:
  // editing one must never reach back into the other.
  const state = hydrate(seed ? structuredClone(seed) : defaults());
  await setDoc(boardRef(id), forStorage(state, name));
  return id;
}

/**
 * Save the setup. Photos are written only where they changed, because a
 * portrait is ~70 KB and rewriting eight of them on every rename would be
 * both slow and a waste of the daily write quota.
 */
export async function saveBoard(id, state, name) {
  await setDoc(boardRef(id), forStorage(state, name ?? state.name ?? ''));

  const want = new Map();
  for (const list of [state.teams.a.players, state.teams.b.players, state.solo.players]) {
    for (const p of list) if (p.photo) want.set(p.id, p.photo);
  }

  const have = new Map();
  for (const d of (await getDocs(photosRef(id))).docs) have.set(d.id, d.data().data || '');

  const batch = writeBatch(db);
  let touched = 0;
  for (const [playerId, data] of want) {
    if (have.get(playerId) !== data) {
      batch.set(doc(photosRef(id), playerId), { data });
      touched++;
    }
  }
  for (const playerId of have.keys()) {
    if (!want.has(playerId)) {
      batch.delete(doc(photosRef(id), playerId));
      touched++;
    }
  }
  if (touched) await batch.commit();
}

/**
 * Firestore does not delete a document's subcollections with it, so a board
 * removed without this would leave its photos behind forever — invisible,
 * unreachable and still counted against the free tier.
 */
export async function deleteBoard(id) {
  const photos = await getDocs(photosRef(id));
  if (!photos.empty) {
    const batch = writeBatch(db);
    for (const d of photos.docs) batch.delete(d.ref);
    await batch.commit();
  }
  await deleteDoc(boardRef(id));
}
