/**
 * Boards, on the server.
 *
 * The shared half of a scoreboard: who is playing, what the game is, what the
 * rules are, what it looks like. Everything here is read by any machine that
 * opens the board.
 *
 * The score is NOT here, and that is the whole design. A score belongs to the
 * laptop plugged into the studio screen, in localStorage (core/play.js), where
 * no network can lose it mid-take. What travels is the setup, so somebody can
 * prepare a board the day before and somebody else can open it in the studio.
 *
 * Photos live in a subcollection rather than inside the board document. A
 * board carrying eight base64 portraits would sit near Firestore's 1 MB
 * document ceiling, and the front door would download every face on a list it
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
} from 'firebase/firestore';
import { db } from './firebase.js';
import { syncPhotos, dropPhotos, PHOTOS } from './photos.js';
import { defaults, hydrate, makePlayer } from '../core/match.js';
import { themeById } from '../core/themes.js';

const BOARDS = 'boards';

const boardRef = (id) => doc(db, BOARDS, id);
const photosRef = (id) => collection(db, BOARDS, id, PHOTOS);

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Players as the server should hold them: no score, no photo bytes. */
const lean = (players) => (players || []).map(({ points, photo, ...rest }) => rest);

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
    theme: state.theme,
    game: { ...state.game },
    rules: { ...state.rules },
    teams: {
      a: { ...state.teams.a, players: lean(state.teams.a.players) },
      b: { ...state.teams.b, players: lean(state.teams.b.players) },
    },
    solo: { players: lean(state.solo.players) },
    // Put away rather than deleted. A taping that is over should leave the
    // list without taking its line-up and its log down with it — somebody
    // asks who played in เทป 12 months later, and an archived board answers.
    archived: Boolean(state.archived),
    updatedAt: serverTimestamp(),
  };
}

/**
 * What the front door needs, and nothing else.
 *
 * `theme` is in here so a card can show the look it will open in, by wearing
 * the attribute rather than by anybody copying a colour into JS.
 *
 * It goes through themeById first. Boards written before five colour-only
 * themes were deleted still name one — `prime` is still in the database — and
 * an attribute naming a theme the stylesheet has never heard of selects
 * nothing, so the chip would inherit whatever look the PAGE is wearing and
 * show a board's colours as some other board's. Resolving it here means the
 * card promises exactly what opening it will deliver, because readBoard()
 * puts that same stored value through the same function.
 */
function summarise(id, data) {
  const players =
    data.mode === 'solo'
      ? data.solo?.players?.length || 0
      : (data.teams?.a?.players?.length || 0) + (data.teams?.b?.players?.length || 0);
  return {
    id,
    name: data.name || 'ไม่มีชื่อ',
    game: data.game?.name || '',
    theme: themeById(data.theme).id,
    mode: data.mode === 'solo' ? 'solo' : 'team',
    players,
    archived: Boolean(data.archived),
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
 * The live list for the front door. Firestore pushes changes, so a board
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
  state.archived = Boolean(snap.data().archived);
  return state;
}

export async function createBoard(name, seed, theme) {
  const id = newId();
  // structuredClone so a board started from a template is a copy, not a link:
  // editing one must never reach back into the other.
  const state = hydrate(seed ? structuredClone(seed) : defaults());
  // An explicit pick beats whatever look the preset was saved wearing.
  if (theme) state.theme = theme;
  // A board files a face by player id and lands a point on a player id, but a
  // preset keeps its faces by SLOT and a line-up out of a file may carry no
  // ids at all. Anybody arriving without one gets one here, or their photo
  // has nowhere to be filed and their score has nowhere to land.
  const seated = (list) => (list || []).map((p) => (p.id ? p : { ...p, id: makePlayer(p.name).id }));
  state.teams.a.players = seated(state.teams.a.players);
  state.teams.b.players = seated(state.teams.b.players);
  state.solo.players = seated(state.solo.players);
  // THE BUG THIS FIXES. This wrote the document and nothing else, and
  // forStorage strips photos out of a document on purpose — so a board
  // started from a preset arrived with every face replaced by a letter, and
  // no amount of reloading brought them back, because the faces had never
  // been written anywhere. A preset is the one seed that always carries
  // photos, and starting from a preset is what the front door's form is for.
  // saveBoard is the only thing that knows a board is a document AND a
  // subcollection; nothing that creates one may go around it.
  await saveBoard(id, state, name);
  return id;
}

/** The same thing, for a line-up brought in from a file. createBoard already
    clones and hydrates whatever seed it is handed, so there is nothing left
    for this to do but say what it is for. */
export async function importBoard(name, state) {
  return createBoard(name, state);
}

/**
 * Save the setup. Photos are written only where they changed, because a
 * portrait is ~70 KB and rewriting eight of them on every rename would be
 * both slow and a waste of the daily write quota.
 *
 * THE ORDER OF THE TWO WRITES IS THE FIX, and it is the whole of it.
 *
 * Writing the document is not just storing it — it is an ANNOUNCEMENT. Every
 * open copy of this board is listening to that one document (session.js,
 * `subscribe`), and what they do when it changes is re-read the board, which
 * means reading this subcollection. So the document must never be published
 * describing a line-up whose faces are not in the database yet.
 *
 * It used to be. Adding somebody to a board wrote the document, the listener
 * woke on the server's acknowledgement, re-read the board before the photo
 * batch below had committed, found no face for the new player and put a
 * letter in their ring. And there it stayed — a subcollection write fires no
 * document snapshot, so nothing ever came along to correct it. The face was
 * on the server the whole time; only the screen was wrong, until a reload.
 * That is the "avatar หาย" bug, and it survived three attempts at it in the
 * CSS because nothing was wrong with the CSS.
 *
 * Photos first also means a failed photo write takes the document write down
 * with it, so a board is never saved announcing faces that never arrived.
 */
export async function saveBoard(id, state, name) {
  const want = new Map();
  for (const list of [state.teams.a.players, state.teams.b.players, state.solo.players]) {
    // A player with no id cannot be keyed to a photo — readBoard looks one up
    // by id — and `doc(ref, undefined)` throws, taking the whole save with it.
    for (const p of list) if (p.photo && p.id) want.set(p.id, p.photo);
  }

  await syncPhotos(photosRef(id), want);
  await setDoc(boardRef(id), forStorage(state, name ?? state.name ?? ''));
}

/**
 * Put a board away, or bring it back.
 *
 * A merge write rather than a whole document, so archiving from the list does
 * not need the line-up and cannot race a rename somebody is making elsewhere.
 */
export async function setArchived(id, archived) {
  await setDoc(boardRef(id), { archived: Boolean(archived), updatedAt: serverTimestamp() }, { merge: true });
}

/**
 * Firestore does not delete a document's subcollections with it, so a board
 * removed without this would leave its photos behind forever — invisible,
 * unreachable and still counted against the free tier.
 */
export async function deleteBoard(id) {
  await dropPhotos(photosRef(id));
  await deleteDoc(boardRef(id));
}
