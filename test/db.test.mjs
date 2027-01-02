/**
 * The data layer, against a real Firestore (the emulator) under the real
 * rules — signed in as somebody actually on the allowlist.
 *
 * rules.test.mjs proves the gate is shut to the wrong people. This proves the
 * app does the right thing once it is through: that a board round-trips, that
 * a preset copied into a board is a copy and not a link, that photos land in
 * their subcollection rather than bloating the document, and that deleting a
 * board does not leave its faces orphaned in the database forever.
 *
 *   npm run test:db
 */
process.env.FIREBASE_EMULATOR = '1';

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithCredential,
  signOut,
} from 'firebase/auth';
import { collection, doc, getDocs, onSnapshot } from 'firebase/firestore';

const PROJECT = 'rgf-scoreboard';
const REST = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const CREW_GOOGLE = 'crew-test@example.com';

let pass = 0;
let fail = 0;
const is = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${what}${ok ? '' : `\n      ได้ ${JSON.stringify(got)} ควรเป็น ${JSON.stringify(want)}`}`);
};
const ok = (what, cond) => is(what, Boolean(cond), true);

/* Wipe anything a previous run left, then seed the allowlist the way the
   Firebase console does — bypassing rules, which is the only way in. */
await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
  method: 'DELETE',
});
// And the accounts, so the shared one below can be created again. `npm run
// test:db` starts a clean emulator, but a developer running this file against
// one that is already up would otherwise pass exactly once.
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
await fetch(`${REST}/allowlist/${CREW_GOOGLE}`, {
  method: 'PATCH',
  headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { name: { stringValue: 'ทีมงานทดสอบ' } } }),
});

const { auth } = await import('../src/data/firebase.js');
/* Boards and people are two modules and this file uses both. It used to reach
   for writePreset and readPeople through boards.js, which has never exported
   them, so every run died at the preset section — unnoticed, because this
   file is not in `npm test`. */
const db = {
  ...(await import('../src/data/boards.js')),
  ...(await import('../src/data/people.js')),
};
const { defaults } = await import('../src/core/match.js');
const { CREW, signIn, explain } = await import('../src/data/auth.js');

/*
 * The door the crew actually come through.
 *
 * The code here is a throwaway for this emulator run and has nothing to do
 * with the real one, which lives only as the password of the shared account
 * in the Firebase console. Writing the real code into a public repository
 * would undo the entire reason the password is checked by Firebase instead
 * of by the page.
 */
const TEST_CODE = 'emulator-only-0000';

console.log('\nรหัสทีมงาน');
await fetch(`${REST}/allowlist/${CREW}`, {
  method: 'PATCH',
  headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { name: { stringValue: 'บัญชีกลาง' } } }),
});
await createUserWithEmailAndPassword(auth, CREW, TEST_CODE);
await signOut(auth);

await signIn(TEST_CODE);
ok('รหัสถูก เข้าได้', auth.currentUser?.email === CREW);
ok('อีเมลของบัญชีกลางยืนยันไม่ได้ ซึ่งไม่เป็นไร เพราะกฎรับรหัสผ่านเป็นหลักฐาน', auth.currentUser?.emailVerified === false);

const gated = await db.createBoard('เทปที่สร้างด้วยรหัส');
ok('เข้าด้วยรหัสแล้วสร้างกระดานได้จริง ไม่ใช่แค่ปุ่มเปลี่ยนสี', Boolean(gated));

await signOut(auth);
let refused = null;
try {
  await signIn('ไม่ใช่รหัสนี้');
} catch (err) {
  refused = err;
}
ok('รหัสผิดเข้าไม่ได้', refused !== null);
is('บอกเป็นภาษาคนว่ารหัสไม่ถูก', explain(refused), 'รหัสไม่ถูก ลองใหม่อีกที');
ok('รหัสผิดแล้วยังไม่ได้เข้า', auth.currentUser === null);

/*
 * The whole door, not just the lock.
 *
 * `login` once answered a tick after Firebase did and read an allowlist flag
 * that the account watcher had not finished writing, so a crew member with
 * the right code was told the console was set up wrong. It is right every
 * time or it is a bug that only shows up when the network is slow — which,
 * in a studio, is when it will show up.
 */
const api = await import('../src/data/session.js');
let went = null;
try {
  went = await api.login(TEST_CODE);
} catch (err) {
  went = err;
}
is('รหัสถูกแล้ว login ผ่านเลย ไม่ไปโดนข้อความ allowlist', went, true);
ok('login บอกว่าปลดล็อกแล้วจริง', api.api.authed === true && api.api.notListed === false);

await api.logout();
let turned = null;
try {
  await api.login('รหัสมั่ว');
} catch (err) {
  turned = err;
}
is('รหัสผิดผ่าน login ก็ได้ข้อความเดียวกัน', turned?.message, 'รหัสไม่ถูก ลองใหม่อีกที');
ok('รหัสผิดแล้ว login ไม่ปลดล็อกให้', api.api.authed === false);
await signIn(TEST_CODE);

await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
  method: 'DELETE',
});
await fetch(`${REST}/allowlist/${CREW}`, {
  method: 'PATCH',
  headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { name: { stringValue: 'บัญชีกลาง' } } }),
});
await fetch(`${REST}/allowlist/${CREW_GOOGLE}`, {
  method: 'PATCH',
  headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
  body: JSON.stringify({ fields: { name: { stringValue: 'ทีมงานทดสอบ' } } }),
});

// The Auth emulator accepts an unsigned JSON payload where a real ID token
// would go. Nothing here is a credential; it is the emulator's own test hook.
await signInWithCredential(
  auth,
  GoogleAuthProvider.credential(
    JSON.stringify({ sub: 'crew-1', email: CREW_GOOGLE, email_verified: true }),
  ),
);

console.log('\nกระดาน');
const id = await db.createBoard('เทป 12 — ทายอินโทร');
const board = await db.readBoard(id);
is('สร้างแล้วอ่านกลับมาได้ ชื่อตรง', board.name, 'เทป 12 — ทายอินโทร');
is('กระดานใหม่เป็นโหมดทีม', board.mode, 'team');
is('เกมยังไม่ได้ตั้ง หน่วยเป็นค่าตั้งต้น', board.game, { name: '', unit: 'แต้ม' });

const list = await db.listBoards();
is('ขึ้นในรายการ', list.length, 1);
is('รายการบอกจำนวนคน', list[0].players, 0);

console.log('\nคะแนนต้องไม่ขึ้นเซิร์ฟเวอร์');
const played = defaults();
played.teams.a.players = [
  { id: 'p1', name: 'นา', photo: '', points: 7 },
  { id: 'p2', name: 'โจอี้', photo: 'ภาพปลอม', points: 3 },
];
played.game = { name: 'ทายอินโทร', unit: 'ข้อ' };
await db.saveBoard(id, played, 'เทป 12 — ทายอินโทร');

const raw = await (await fetch(`${REST}/boards/${id}`)).json();
const storedA = raw.fields.teams.mapValue.fields.a.mapValue.fields.players.arrayValue.values;
const firstPlayer = Object.keys(storedA[0].mapValue.fields).sort();
is('ผู้เล่นที่เก็บไว้ไม่มีฟิลด์ points', firstPlayer.includes('points'), false);
is('และไม่มีฟิลด์ photo ด้วย', firstPlayer.includes('photo'), false);
is('เหลือแต่สิ่งที่เป็นการตั้งค่า', firstPlayer, ['id', 'name']);

console.log('\nรูป');
const photos = await getDocs(collection(db.db ?? (await import('../src/data/firebase.js')).db, 'boards', id, 'photos'));
is('รูปไปอยู่ใน subcollection', photos.size, 1);
is('และเป็นของคนที่มีรูปจริง', photos.docs[0].id, 'p2');
const back = await db.readBoard(id);
is('อ่านกลับมารูปติดมาด้วย', back.teams.a.players[1].photo, 'ภาพปลอม');
is('คนที่ไม่มีรูปก็ยังไม่มี', back.teams.a.players[0].photo, '');
is('คะแนนที่อ่านกลับมาเป็นศูนย์ เพราะมันไม่ได้อยู่ที่นี่', back.teams.a.players[1].points, 0);

/*
 * เครื่องที่เปิดกระดานค้างไว้ ต้องไม่เห็นหน้าใครหายตอนมีคนเพิ่มคนเข้ามา
 *
 * นี่คือบั๊ก "avatar หาย" ตัวจริง และมันไม่ได้อยู่ใน CSS เลยสักนิด session.js
 * ฟังเอกสารกระดานใบเดียว พอขยับก็อ่านกระดานใหม่ทั้งใบ ซึ่งรวมถึง subcollection
 * รูป — เมื่อก่อน saveBoard เขียนเอกสารก่อนแล้วค่อยเขียนรูป ตัวฟังจึงอ่านทัน
 * ตอนที่รูปยังไม่ลง เจอคนใหม่ไม่มีรูป แล้วใส่ตัวอักษรลงไปแทน จากนั้นก็ค้าง
 * เพราะการเขียน subcollection ไม่ทำให้ snapshot ของเอกสารเด้งอีกรอบ
 *
 * เทสต์นี้ทำอย่างที่หน้ากระดานทำเป๊ะ ๆ คือฟังเอกสาร แล้วพอตื่นก็อ่านกระดานใหม่
 */
console.log('\nเพิ่มคนแล้วเครื่องที่เปิดค้างไว้ต้องไม่เห็นหน้าใครหาย');
{
  const { db: store } = await import('../src/data/firebase.js');
  const seen = [];
  let wake;
  const woken = new Promise((resolve) => {
    wake = resolve;
  });
  const stop = onSnapshot(doc(store, 'boards', id), (snap) => {
    if (snap.metadata.hasPendingWrites || !snap.exists()) return;
    db.readBoard(id).then((board) => {
      if (!board) return;
      const shot = board.teams.a.players.map((p) => Boolean(p.photo));
      seen.push(shot);
      // onSnapshot answers once the moment it is attached; the one worth
      // looking at is the one carrying the line-up the save just wrote.
      if (shot.length === 3) wake();
    });
  });

  const joined = structuredClone(played);
  joined.teams.a.players.push({ id: 'p3', name: 'กัน', photo: 'หน้ากันที่เพิ่งเพิ่ม', points: 0 });
  await db.saveBoard(id, joined, 'เทป 12 — ทายอินโทร');
  await Promise.race([woken, new Promise((r) => setTimeout(r, 4000))]);
  stop();

  const last = seen[seen.length - 1];
  ok('ตัวฟังตื่นจริง ไม่ใช่เทสต์ที่ผ่านเพราะไม่มีอะไรเกิดขึ้น', seen.length > 0);
  is('พอตื่นแล้วอ่านใหม่ คนที่เพิ่งเพิ่มมีรูปแล้ว', last?.[2], true);
  is('และคนเดิมที่เคยมีรูปก็ยังมี', last?.[1], true);
}

console.log('\nพรีเซ็ต');
const presetId = await db.writePreset({
  name: 'ชาวบ้าน vs ศิลปิน',
  mode: 'team',
  teams: {
    a: { name: 'ชาวบ้าน', color: '#3B6BFF', players: [{ name: 'นา', photo: 'หน้านา' }] },
    b: { name: 'ศิลปิน', color: '#FF4438', players: [] },
  },
  solo: { players: [] },
  rules: { target: 15, deuce: true, cap: 0, track: false },
});
const presets = await db.readPresets();
is('อ่านพรีเซ็ตกลับมาได้', presets.length, 1);
is('รูปในพรีเซ็ตกลับมาครบ', presets[0].teams.a.players[0].photo, 'หน้านา');

const fromPreset = await db.createBoard('เทป 13', presets[0]);
const copy = await db.readBoard(fromPreset);
is('กระดานที่สร้างจากพรีเซ็ตได้ชื่อทีมมาด้วย', copy.teams.a.name, 'ชาวบ้าน');
is('แต่ชื่อกระดานเป็นของตัวเอง', copy.name, 'เทป 13');
/* เคยหายตรงนี้ทั้งกระดาน createBoard เขียนแต่เอกสาร และเอกสารไม่เก็บรูปโดยตั้งใจ
   รูปของพรีเซ็ตจึงไม่ได้ถูกเขียนลงที่ไหนเลย ทุกคนบนกระดานใหม่ขึ้นเป็นตัวอักษร
   และรีโหลดกี่ครั้งก็ไม่กลับมา เพราะไม่เคยมีรูปอยู่ตั้งแต่ต้น */
is('รูปของพรีเซ็ตติดไปกับกระดานใหม่ด้วย', copy.teams.a.players[0].photo, 'หน้านา');
ok('คนที่มาจากพรีเซ็ตได้ id ของตัวเอง ไม่งั้นรูปไม่มีที่อยู่และแต้มไม่มีที่ลง',
   Boolean(copy.teams.a.players[0].id));

// Change the copy; the preset it came from must not move.
copy.teams.a.name = 'เปลี่ยนแล้ว';
await db.saveBoard(fromPreset, copy, 'เทป 13');
const presetAfter = await db.readPresets();
is('แก้กระดานแล้วพรีเซ็ตต้นทางไม่ขยับ', presetAfter[0].teams.a.name, 'ชาวบ้าน');

console.log('\nคลังคน');
const personId = await db.writePerson({ name: 'ไนซ์', photo: 'หน้าไนซ์' });
const people = await db.readPeople();
is('เพิ่มคนแล้วอ่านกลับมาได้', people.length, 1);
const faces = await db.readPersonPhotos([personId]);
is('รูปของคนอยู่แยกเหมือนกัน', faces.get(personId), 'หน้าไนซ์');

console.log('\nนำเข้าของเก่า');
const brought = await db.importBoard('เทป 9 — ของเก่า', {
  mode: 'team',
  rules: { target: 15, deuce: true, cap: 0, track: false },
  teams: {
    a: { name: 'ชาวบ้าน', color: '#3B6BFF', players: [{ id: 'q1', name: 'นา', photo: '/assets/na.jpg' }] },
    b: { name: 'ศิลปิน', color: '#FF4438', players: [{ id: 'q2', name: 'กัน', photo: 'data:หน้ากัน' }] },
  },
  solo: { players: [] },
});
const broughtBack = await db.readBoard(brought);
is('นำเข้าแล้วชื่อกระดานถูก', broughtBack.name, 'เทป 9 — ของเก่า');
is('รูปที่เป็นไฟล์ในเว็บมาถึง', broughtBack.teams.a.players[0].photo, '/assets/na.jpg');
is('รูปที่ฝังมาเป็น base64 มาถึง', broughtBack.teams.b.players[0].photo, 'data:หน้ากัน');
is('กติกาเดิมมาด้วย', broughtBack.rules.target, 15);
is('ชื่อทีมเดิมมาด้วย', broughtBack.teams.a.name, 'ชาวบ้าน');
is('คะแนนเริ่มที่ศูนย์เสมอ', broughtBack.teams.b.players[0].points, 0);
await db.deleteBoard(brought);

console.log('\nลบแล้วต้องไม่เหลือขยะ');
await db.deleteBoard(id);
const leftovers = await (await fetch(`${REST}/boards/${id}/photos`)).json();
is('ลบกระดานแล้วรูปใน subcollection หายตามไปด้วย', leftovers.documents?.length ?? 0, 0);
is('กระดานหายจากรายการ', (await db.listBoards()).length, 1);
await db.deletePerson(personId);
is('ลบคนแล้วคลังว่าง', (await db.readPeople()).length, 0);

console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}\n`);
process.exit(fail ? 1 : 0);
