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
    theme: state.theme,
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

export async function createBoard(name, seed, theme) {
  const id = newId();
  // structuredClone so a board started from a template is a copy, not a link:
  // editing one must never reach back into the other.
  const state = hydrate(seed ? structuredClone(seed) : defaults());
  // An explicit pick beats whatever look the preset was saved wearing.
  if (theme) state.theme = theme;
  await setDoc(boardRef(id), forStorage(state, name));
  return id;
}

/**
 * Create a board from a line-up that already has photos on it — the path an
 * import takes. `createBoard` cannot do this: it writes the document only, so
 * a seed's faces would be dropped on the floor.
 */
export async function importBoard(name, state) {
  const id = newId();
  await saveBoard(id, hydrate(structuredClone(state)), name);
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
  await syncPhotos(photosRef(id), want);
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

/* ── people, presets and shared settings ───────────────── */

/**
 * Photos, for any document that has a cast.
 *
 * Boards and presets both carry line-ups, and a line-up carries faces. Both
 * keep them in a `photos` subcollection for the same two reasons: a document
 * holding eight base64 portraits sits close to Firestore's 1 MB ceiling, and
 * a list of names should not have to download a single face to render.
 *
 * Only what changed is written. A portrait is around 70 KB; rewriting eight of
 * them because somebody fixed a typo in a name would be slow and would spend
 * the day's free writes on nothing.
 */
async function syncPhotos(photosCollection, want) {
  const have = new Map();
  for (const d of (await getDocs(photosCollection)).docs) have.set(d.id, d.data().data || '');

  const batch = writeBatch(db);
  let touched = 0;
  for (const [key, data] of want) {
    if (have.get(key) !== data) {
      batch.set(doc(photosCollection, key), { data });
      touched++;
    }
  }
  for (const key of have.keys()) {
    if (!want.has(key)) {
      batch.delete(doc(photosCollection, key));
      touched++;
    }
  }
  if (touched) await batch.commit();
}

export async function dropPhotos(photosCollection) {
  const snap = await getDocs(photosCollection);
  if (snap.empty) return;
  const batch = writeBatch(db);
  for (const d of snap.docs) batch.delete(d.ref);
  await batch.commit();
}

/* people — the shared cast, reused across boards */

const PEOPLE = 'people';

export async function readPeople() {
  const snap = await getDocs(collection(db, PEOPLE));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((x, y) => (x.addedAt || 0) - (y.addedAt || 0));
}

export async function writePerson(person) {
  const id = person.id || `C${newId()}`;
  const { photo, ...rest } = person;
  await setDoc(doc(db, PEOPLE, id), { ...rest, id, addedAt: person.addedAt || Date.now() });
  if (photo) await setDoc(doc(db, PEOPLE, id, PHOTOS, 'face'), { data: photo });
  return id;
}

export async function readPersonPhotos(ids) {
  const out = new Map();
  await Promise.all(
    ids.map(async (id) => {
      const snap = await getDoc(doc(db, PEOPLE, id, PHOTOS, 'face'));
      if (snap.exists()) out.set(id, snap.data().data || '');
    }),
  );
  return out;
}

export async function deletePerson(id) {
  await dropPhotos(collection(db, PEOPLE, id, PHOTOS));
  await deleteDoc(doc(db, PEOPLE, id));
}

/* presets — starting line-ups for a show */

const TEMPLATES = 'templates';

const presetPhotos = (id) => collection(db, TEMPLATES, id, PHOTOS);

/** Players in a preset have no id of their own, so the photo is keyed by slot. */
const slotKey = (side, i) => `${side}-${i}`;

function presetPhotoMap(preset) {
  const want = new Map();
  const walk = (list, side) =>
    (list || []).forEach((p, i) => {
      if (p.photo) want.set(slotKey(side, i), p.photo);
    });
  walk(preset.teams?.a?.players, 'a');
  walk(preset.teams?.b?.players, 'b');
  walk(preset.solo?.players, 's');
  return want;
}

const stripPhotos = (list) => (list || []).map(({ photo, ...rest }) => rest);

export async function readPresets() {
  const snap = await getDocs(collection(db, TEMPLATES));
  const presets = await Promise.all(
    snap.docs.map(async (d) => {
      const data = { id: d.id, ...d.data() };
      const photos = new Map();
      for (const f of (await getDocs(presetPhotos(d.id))).docs) photos.set(f.id, f.data().data || '');
      const dress = (list, side) =>
        (list || []).map((p, i) => ({ ...p, photo: photos.get(slotKey(side, i)) || '' }));
      if (data.teams) {
        data.teams.a.players = dress(data.teams.a?.players, 'a');
        data.teams.b.players = dress(data.teams.b?.players, 'b');
      }
      if (data.solo) data.solo.players = dress(data.solo.players, 's');
      return data;
    }),
  );
  return presets.sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
}

export async function writePreset(preset) {
  const id = preset.id || `P${newId()}`;
  const lean = structuredClone({ ...preset, id, createdAt: preset.createdAt || Date.now() });
  if (lean.teams) {
    lean.teams.a.players = stripPhotos(lean.teams.a?.players);
    lean.teams.b.players = stripPhotos(lean.teams.b?.players);
  }
  if (lean.solo) lean.solo.players = stripPhotos(lean.solo.players);

  await setDoc(doc(db, TEMPLATES, id), lean);
  await syncPhotos(presetPhotos(id), presetPhotoMap(preset));
  return id;
}

export async function deletePreset(id) {
  await dropPhotos(presetPhotos(id));
  await deleteDoc(doc(db, TEMPLATES, id));
}

/* settings everyone shares */

export async function readSetting(key, fallback) {
  const snap = await getDoc(doc(db, 'settings', key));
  return snap.exists() ? snap.data().value : fallback;
}

export const writeSetting = (key, value) => setDoc(doc(db, 'settings', key), { value });
