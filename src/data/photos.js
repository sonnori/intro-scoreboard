/**
 * Photos, for any document that has a cast.
 *
 * Boards, people and presets all carry line-ups, and a line-up carries faces.
 * All three keep them in a `photos` subcollection for the same two reasons: a
 * document holding eight base64 portraits sits close to Firestore's 1 MB
 * ceiling, and a list of names should not have to download a single face to
 * render.
 *
 * Only what changed is written. A portrait is around 70 KB; rewriting eight of
 * them because somebody fixed a typo in a name would be slow and would spend
 * the day's free writes on nothing.
 */
import { doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase.js';

export const PHOTOS = 'photos';

export async function syncPhotos(photosCollection, want) {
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
