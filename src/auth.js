/**
 * Who is allowed to change a board.
 *
 * Two separate questions, deliberately kept apart:
 *   Google answers "is this really that person?"
 *   The allowlist answers "does that person work here?"
 *
 * The crew sign in with personal Gmail as well as company mail, so the domain
 * of an address proves nothing and the second question has to be asked out
 * loud. The list is a Firestore collection the app can read but never write —
 * it is edited in the Firebase console by somebody who already holds the keys
 * to the project. An app able to grant itself access is one bug away from
 * granting everyone access.
 *
 * Watching a board needs none of this. The studio screen shows a scoreboard
 * with nobody signed in, because a display that can be locked out is a display
 * that will be locked out, in the middle of a take.
 */
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';

const provider = new GoogleAuthProvider();
// Always offer the account chooser. Studio laptops are shared, and silently
// reusing whoever signed in last is how the wrong name ends up on an edit.
provider.setCustomParameters({ prompt: 'select_account' });

export const signIn = () => signInWithPopup(auth, provider);
export const signOut = () => fbSignOut(auth);

/**
 * Is this address on the list?
 *
 * The rules only let a listed address read its own entry, so being refused IS
 * the answer — there is no way to ask the question without already being able
 * to answer it, and no way for a stranger to enumerate the crew.
 */
async function isListed(email) {
  if (!email) return false;
  try {
    return (await getDoc(doc(db, 'allowlist', email))).exists();
  } catch (err) {
    if (err?.code === 'permission-denied') return false;
    throw err;
  }
}

/**
 * Call `onChange` with who is signed in and whether they may edit.
 *
 * `{ user: null, allowed: false }` means signed out. A user with
 * `allowed: false` signed in fine but is not on the list — show them the
 * address they used, because the fix is to add that exact string.
 *
 * Returns the unsubscribe function.
 */
export function watchUser(onChange) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) return onChange({ user: null, allowed: false });
    try {
      onChange({ user, allowed: await isListed(user.email) });
    } catch (err) {
      // Could not tell. Treat as not allowed and say why: guessing "yes" here
      // would hand out an edit button that fails on save instead.
      onChange({ user, allowed: false, error: err?.message || String(err) });
    }
  });
}
