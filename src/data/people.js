/**
 * The shared cast, the starting line-ups, and the settings everyone sees.
 *
 * Three small collections that have nothing to do with a single board and
 * everything to do with a crew that tapes the same show every week: the people
 * who turn up, the formats they play, and the handful of switches the whole
 * crew shares.
 */
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './firebase.js';
import { syncPhotos, dropPhotos, PHOTOS } from './photos.js';
import { newId } from './boards.js';

/* ── people ────────────────────────────────────────────── */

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

/* ── presets — starting line-ups for a show ────────────── */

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
  const slim = structuredClone({ ...preset, id, createdAt: preset.createdAt || Date.now() });
  if (slim.teams) {
    slim.teams.a.players = stripPhotos(slim.teams.a?.players);
    slim.teams.b.players = stripPhotos(slim.teams.b?.players);
  }
  if (slim.solo) slim.solo.players = stripPhotos(slim.solo.players);

  await setDoc(doc(db, TEMPLATES, id), slim);
  await syncPhotos(presetPhotos(id), presetPhotoMap(preset));
  return id;
}

export async function deletePreset(id) {
  await dropPhotos(presetPhotos(id));
  await deleteDoc(doc(db, TEMPLATES, id));
}

/* ── settings everyone shares ──────────────────────────── */

export async function readSetting(key, fallback) {
  const snap = await getDoc(doc(db, 'settings', key));
  return snap.exists() ? snap.data().value : fallback;
}

export const writeSetting = (key, value) => setDoc(doc(db, 'settings', key), { value });
