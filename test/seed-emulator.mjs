/**
 * Put a believable board in the emulator so the screens can be driven.
 *
 * Reading a board needs no account, so once this has run you can open
 * http://127.0.0.1:5055/b/<id> and see exactly what the studio display sees.
 *
 *   firebase emulators:start --only firestore,auth,hosting
 *   node test/seed-emulator.mjs
 */
process.env.FIREBASE_EMULATOR = '1';
import { createUserWithEmailAndPassword } from 'firebase/auth';

const PROJECT = 'rgf-scoreboard';

/**
 * The code to type into the emulator's own copy of the app.
 *
 * A local fixture, nothing else. The real one is never in this repository —
 * it exists only as the password of the shared account in the Firebase
 * console, which is the entire reason Firebase checks it instead of the page.
 * Do not paste this into the console.
 */
const DEV_CODE = 'dev-code-not-the-real-one';

const { auth } = await import('../src/data/firebase.js');
const db = await import('../src/data/boards.js');
const { defaults } = await import('../src/core/match.js');
const { CREW } = await import('../src/data/auth.js');

// Start from no accounts, so the shared one always ends up holding the code
// printed at the end — db.test.mjs leaves one behind with a different
// password, and seeding on top of that fails in a way nobody enjoys reading.
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });

// The allowlist, the way the console does it: straight past the rules, which
// is the only way in — nothing in the app can write this collection.
await fetch(
  `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/allowlist/${CREW}`,
  {
    method: 'PATCH',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ fields: { name: { stringValue: 'บัญชีกลาง' } } }),
  },
);

await createUserWithEmailAndPassword(auth, CREW, DEV_CODE);

const id = await db.createBoard('เทป 12 — ทายอินโทร');
const s = defaults();
s.game = { name: 'ทายอินโทร', unit: 'ข้อ' };
s.teams.a.players = [
  { id: 'p1', name: 'นา', photo: '', points: 0 },
  { id: 'p2', name: 'โจอี้', photo: '', points: 0 },
  { id: 'p3', name: 'ไนซ์', photo: '', points: 0 },
];
s.teams.b.players = [
  { id: 'p4', name: 'อ้อม', photo: '', points: 0 },
  { id: 'p5', name: 'ภีมซ์', photo: '', points: 0 },
  { id: 'p6', name: 'เจฟฟรี่', photo: '', points: 0 },
];
await db.saveBoard(id, s, 'เทป 12 — ทายอินโทร');
await db.createBoard('ซ้อมก่อนถ่าย ศุกร์นี้');

console.log(id);
console.log(`รหัสสำหรับปลดล็อกบน emulator: ${DEV_CODE}`);
console.log('(ของจริงอยู่ใน Firebase Console เท่านั้น ไม่เคยอยู่ในรีโปนี้)');
process.exit(0);
