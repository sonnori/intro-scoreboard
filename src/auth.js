/**
 * Who is allowed to change a board.
 *
 * One code, shared by the crew, typed into the page. No Google account, no
 * account chooser, no consent screen — the studio laptop is shared and nobody
 * wants to pick an identity before they can rename a team.
 *
 * The code is not checked here. It is the password of one Firebase account,
 * so `signIn` hands it to Firebase and Firebase answers — which is the whole
 * point. A code compared against a string in this file would be a code anyone
 * walks past with the devtools open, and would leave the database itself
 * wide open behind it, because Firestore's rules cannot see what the page
 * believes. They can see who Firebase says you are.
 *
 * Nothing secret ships in this build. The only thing written down is the
 * address that names the account, and that is not a mailbox: `.invalid` is
 * reserved by RFC 2606 precisely so that it can never resolve anywhere, and
 * Firebase's email/password provider simply wants an address-shaped key.
 *
 * The allowlist is still the switch. It holds that one address, and deleting
 * the entry in the console shuts the door without touching a password or a
 * deploy. An app able to write that list would be one bug away from handing
 * itself the studio, so the rules never let it.
 *
 * Watching a board needs none of this. The studio screen shows a scoreboard
 * with nobody signed in, because a display that can be locked out is a display
 * that will be locked out, in the middle of a take.
 */
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';

/**
 * The one identity the crew share. Not anybody's address; see above.
 *
 * Exported because the Firebase console needs this exact string twice — once
 * as the account and once as the allowlist entry — and a setup step that
 * depends on retyping a string from memory is a setup step that goes wrong.
 * It is not a secret: it ships in the bundle either way. The secret is the
 * password, and that is never written down in this repository.
 */
export const CREW = 'crew@scoreboard.invalid';

export const signIn = (code) => signInWithEmailAndPassword(auth, CREW, String(code || ''));
export const signOut = () => fbSignOut(auth);

/**
 * Turn Firebase's answer into something to put on screen.
 *
 * Which code comes back for a wrong password depends on whether the project
 * has email-enumeration protection on, and a crew member staring at
 * `auth/invalid-credential` learns nothing from either of them.
 */
export function explain(err) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/invalid-email':
    case 'auth/user-not-found':
      return 'รหัสไม่ถูก ลองใหม่อีกที';
    case 'auth/too-many-requests':
      return 'พิมพ์ผิดหลายครั้งเกินไป Firebase พักไว้ชั่วคราว รอสักครู่แล้วลองใหม่';
    case 'auth/network-request-failed':
      return 'ต่อเน็ตไม่ได้ — กดแต้มได้ตามปกติ แต่แก้ชื่อหรือกติกาต้องรอเน็ตกลับมา';
    case 'auth/operation-not-allowed':
      // Setup, not a typo: the provider has not been switched on in the
      // console. Say which switch, because nobody guesses this one.
      return 'ยังเปิด Email/Password ใน Firebase Console ไม่ได้ — ไปที่ Authentication → Sign-in method';
    case 'auth/user-disabled':
      return 'บัญชีกลางถูกปิดไว้ใน Firebase Console';
    default:
      return err?.message || 'เข้าไม่ได้';
  }
}

/**
 * Is this address on the list?
 *
 * The rules only let a listed address read its own entry, so being refused IS
 * the answer — there is no way to ask the question without already being able
 * to answer it, and no way for a stranger to enumerate the crew.
 *
 * Exported so that signing in can ask this directly rather than waiting for
 * `watchUser` to get round to it. Waiting a tick for a network round trip is
 * a race, and the way it loses is by telling a crew member with the right
 * code that their code is right but the console is misconfigured.
 */
export async function isListed(email) {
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
 * `{ user: null, allowed: false }` means locked. A user with `allowed: false`
 * got the code right but the account is not on the allowlist — that is a
 * setup mistake in the console, not a typo at the keyboard, and it has to say
 * so plainly or somebody will spend the afternoon retyping a correct code.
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
