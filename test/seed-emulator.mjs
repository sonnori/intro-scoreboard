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
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

const PROJECT = 'rgf-scoreboard';
const CREW = 'po@example.com';

await fetch(
  `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/allowlist/${CREW}`,
  {
    method: 'PATCH',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ fields: { name: { stringValue: 'โป' } } }),
  },
);

const { auth } = await import('../src/firebase.js');
const db = await import('../src/db.js');
const { defaults } = await import('../src/store.js');

await signInWithCredential(
  auth,
  GoogleAuthProvider.credential(JSON.stringify({ sub: 'po', email: CREW, email_verified: true })),
);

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
process.exit(0);
