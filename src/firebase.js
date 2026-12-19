/**
 * One Firebase connection for the whole app.
 *
 * The values below are not secrets. A Firebase web config ships inside every
 * page that uses it and is readable by anyone who opens the site — it names
 * the project, it does not grant anything. What a visitor is allowed to do is
 * decided entirely by firestore.rules on the server. Keeping these in the repo
 * is how Firebase is meant to be used; treating them as a password would give
 * a false sense of where the security actually lives.
 */
import { initializeApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getAuth, connectAuthEmulator } from 'firebase/auth';

export const app = initializeApp({
  apiKey: 'AIzaSyC04TxVf627Qoyq24y8XLFTFHL0_r7xxyY',
  authDomain: 'rgf-scoreboard.firebaseapp.com',
  projectId: 'rgf-scoreboard',
  storageBucket: 'rgf-scoreboard.firebasestorage.app',
  messagingSenderId: '1049505773661',
  appId: '1:1049505773661:web:00fc470864913ddf22f5b4',
});

/**
 * Keep a copy on the machine.
 *
 * A taping is the worst possible moment to discover the studio wifi is having
 * an afternoon. With persistence on, a board that has been opened once reads
 * from disk and keeps working through an outage, and writes queue until the
 * network comes back. The score never depended on the network anyway — it
 * lives in localStorage — so this covers the rest.
 *
 * Multi-tab, because the board and the list of boards are often both open.
 */
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const auth = getAuth(app);

/**
 * Point at the local emulator when one is running.
 *
 * Gated on an explicit flag rather than on being localhost: working against
 * the real project from a laptop is a normal thing to want, and a dev server
 * that silently talks to a different database than you think is a bad hour.
 */
// Vite sets the first in the browser; node sets the second when tests run
// against the emulator. Same question, two runtimes.
const useEmulator =
  import.meta.env?.VITE_FIREBASE_EMULATOR === '1' ||
  globalThis.process?.env?.FIREBASE_EMULATOR === '1';

if (useEmulator) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  console.info('Firebase: ต่อกับ emulator ในเครื่อง ไม่ใช่ของจริง');
}
