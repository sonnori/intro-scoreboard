/**
 * The security rules are now the entire access control for this app. There is
 * no server of ours left between a browser and the database: if these rules
 * are wrong, the board is wrong, and nothing else will catch it.
 *
 * Run with the emulator, which `npm run test:rules` does for you:
 *   firebase emulators:exec --only firestore "node test/rules.test.mjs"
 */
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';

let pass = 0;
let fail = 0;
const check = async (what, promise) => {
  try {
    await promise;
    pass++;
    console.log(`  ✓ ${what}`);
  } catch (err) {
    fail++;
    console.log(`  ✗ ${what}\n      ${err.message?.slice(0, 160)}`);
  }
};

const env = await initializeTestEnvironment({
  projectId: 'rgf-scoreboard-rules-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});

// Seed the allowlist and a board the way the console would: with the rules
// switched off. Nothing in the app can write these, which is the point.
await env.withSecurityRulesDisabled(async (ctx) => {
  const d = ctx.firestore();
  await setDoc(doc(d, 'allowlist', 'crew@example.com'), { name: 'ทีมงาน' });
  await setDoc(doc(d, 'boards', 'b1'), { name: 'เทป 1', mode: 'team' });
  await setDoc(doc(d, 'boards', 'b1', 'photos', 'p1'), { data: 'xxx' });
  await setDoc(doc(d, 'people', 'c1'), { name: 'ไนซ์' });
  await setDoc(doc(d, 'people', 'c1', 'photos', 'face'), { data: 'xxx' });
  await setDoc(doc(d, 'templates', 't1'), { name: 'ชาวบ้าน vs ศิลปิน' });
  await setDoc(doc(d, 'templates', 't1', 'photos', 'a-0'), { data: 'xxx' });
  await setDoc(doc(d, 'settings', 'hiddenPhotos'), { value: [] });
});

const guest = env.unauthenticatedContext().firestore();
const crew = env.authenticatedContext('u-crew', {
  email: 'crew@example.com',
  email_verified: true,
}).firestore();
const stranger = env.authenticatedContext('u-str', {
  email: 'stranger@example.com',
  email_verified: true,
}).firestore();
const unverified = env.authenticatedContext('u-unv', {
  email: 'crew@example.com',
  email_verified: false,
}).firestore();
// How the crew actually arrive: one shared account, signed in with the code.
// An address that is not a mailbox can never be verified, so the rule has to
// accept the password itself as the proof — and must still refuse the same
// address arriving unverified through an OAuth provider.
const withCode = env.authenticatedContext('u-code', {
  email: 'crew@example.com',
  email_verified: false,
  firebase: { sign_in_provider: 'password' },
}).firestore();
const outsiderCode = env.authenticatedContext('u-out', {
  email: 'nobody@example.com',
  email_verified: false,
  firebase: { sign_in_provider: 'password' },
}).firestore();

console.log('\nจอในสตูดิโอ (ไม่ได้ login)');
await check('อ่านกระดานได้', assertSucceeds(getDoc(doc(guest, 'boards', 'b1'))));
await check('อ่านรายการกระดานได้', assertSucceeds(getDocs(collection(guest, 'boards'))));
await check('อ่านรูปได้', assertSucceeds(getDoc(doc(guest, 'boards', 'b1', 'photos', 'p1'))));
await check('แก้กระดานไม่ได้', assertFails(setDoc(doc(guest, 'boards', 'b1'), { name: 'แฮก' })));
await check('สร้างกระดานไม่ได้', assertFails(setDoc(doc(guest, 'boards', 'b9'), { name: 'ใหม่' })));
await check('ลบกระดานไม่ได้', assertFails(deleteDoc(doc(guest, 'boards', 'b1'))));
await check('แก้รูปไม่ได้', assertFails(setDoc(doc(guest, 'boards', 'b1', 'photos', 'p1'), { data: 'y' })));
await check('อ่านรายชื่อทีมงานไม่ได้', assertFails(getDoc(doc(guest, 'allowlist', 'crew@example.com'))));

console.log('\nทีมงานที่อยู่ในรายชื่อ');
await check('อ่านกระดานได้', assertSucceeds(getDoc(doc(crew, 'boards', 'b1'))));
await check('แก้กระดานได้', assertSucceeds(setDoc(doc(crew, 'boards', 'b1'), { name: 'เทป 1 แก้แล้ว' })));
await check('สร้างกระดานได้', assertSucceeds(setDoc(doc(crew, 'boards', 'b2'), { name: 'เทป 2' })));
await check('ลบกระดานได้', assertSucceeds(deleteDoc(doc(crew, 'boards', 'b2'))));
await check('แก้รูปได้', assertSucceeds(setDoc(doc(crew, 'boards', 'b1', 'photos', 'p1'), { data: 'z' })));
await check('ลบรูปได้', assertSucceeds(deleteDoc(doc(crew, 'boards', 'b1', 'photos', 'p1'))));
await check('อ่านชื่อตัวเองในรายชื่อได้', assertSucceeds(getDoc(doc(crew, 'allowlist', 'crew@example.com'))));
await check(
  'เพิ่มคนเข้ารายชื่อไม่ได้ แม้จะอยู่ในรายชื่อเอง',
  assertFails(setDoc(doc(crew, 'allowlist', 'friend@example.com'), { name: 'เพื่อน' })),
);
await check(
  'ลบคนออกจากรายชื่อไม่ได้',
  assertFails(deleteDoc(doc(crew, 'allowlist', 'crew@example.com'))),
);

console.log('\nคนนอกที่ login ด้วย Google ได้');
await check('อ่านกระดานได้', assertSucceeds(getDoc(doc(stranger, 'boards', 'b1'))));
await check('แก้กระดานไม่ได้', assertFails(setDoc(doc(stranger, 'boards', 'b1'), { name: 'แฮก' })));
await check('สร้างกระดานไม่ได้', assertFails(setDoc(doc(stranger, 'boards', 'b9'), { name: 'ใหม่' })));
await check('แก้รูปไม่ได้', assertFails(setDoc(doc(stranger, 'boards', 'b1', 'photos', 'p2'), { data: 'y' })));
await check(
  'อ่านรายชื่อทีมงานไม่ได้ จะได้เดาไม่ได้ว่ามีใครบ้าง',
  assertFails(getDoc(doc(stranger, 'allowlist', 'crew@example.com'))),
);
await check(
  'เติมชื่อตัวเองเข้ารายชื่อไม่ได้',
  assertFails(setDoc(doc(stranger, 'allowlist', 'stranger@example.com'), { name: 'ขอเข้าหน่อย' })),
);

console.log('\nอีเมลที่ยังไม่ยืนยัน แม้ชื่อจะตรงกับคนในรายชื่อ');
await check(
  'แก้กระดานไม่ได้',
  assertFails(setDoc(doc(unverified, 'boards', 'b1'), { name: 'แฮก' })),
);

console.log('\nเข้าด้วยรหัสทีมงาน (บัญชีกลาง รหัสผ่านคือรหัสที่พิมพ์)');
await check(
  'แก้กระดานได้ แม้อีเมลจะยืนยันไม่ได้ เพราะรหัสคือหลักฐาน',
  assertSucceeds(setDoc(doc(withCode, 'boards', 'b1'), { name: 'เทป 2' })),
);
await check(
  'สร้างกระดานได้',
  assertSucceeds(setDoc(doc(withCode, 'boards', 'b2'), { name: 'เทป 3' })),
);
await check('เขียนรูปได้', assertSucceeds(setDoc(doc(withCode, 'people', 'c1', 'photos', 'face'), { data: 'z' })));
await check('เขียนรายชื่อทีมงานไม่ได้', assertFails(setDoc(doc(withCode, 'allowlist', 'x@y.z'), { a: 1 })));
await check(
  'บัญชีรหัสผ่านที่ไม่อยู่ในรายชื่อ ก็ยังแก้ไม่ได้',
  assertFails(setDoc(doc(outsiderCode, 'boards', 'b1'), { name: 'แฮก' })),
);

console.log('\nคลังคนกับพรีเซ็ต ซึ่งมีรูปเหมือนกระดาน');
await check('จอสตูดิโออ่านคลังคนได้', assertSucceeds(getDocs(collection(guest, 'people'))));
await check('จอสตูดิโออ่านรูปของคนได้', assertSucceeds(getDocs(collection(guest, 'people', 'c1', 'photos'))));
await check('จอสตูดิโออ่านพรีเซ็ตได้', assertSucceeds(getDocs(collection(guest, 'templates'))));
await check(
  'จอสตูดิโออ่านรูปในพรีเซ็ตได้',
  assertSucceeds(getDocs(collection(guest, 'templates', 't1', 'photos'))),
);
await check('ทีมงานเขียนรูปของคนได้', assertSucceeds(setDoc(doc(crew, 'people', 'c1', 'photos', 'face'), { data: 'y' })));
await check(
  'ทีมงานไล่ดูรูปในพรีเซ็ตได้ ซึ่งเป็นสิ่งที่ตอนแรกลืมเขียนกฎไว้',
  assertSucceeds(getDocs(collection(crew, 'templates', 't1', 'photos'))),
);
await check('ทีมงานเขียนรูปในพรีเซ็ตได้', assertSucceeds(setDoc(doc(crew, 'templates', 't1', 'photos', 'a-0'), { data: 'y' })));
await check('ทีมงานแก้การตั้งค่าที่แชร์กันได้', assertSucceeds(setDoc(doc(crew, 'settings', 'hiddenPhotos'), { value: ['นา'] })));
await check('คนนอกเขียนรูปของคนไม่ได้', assertFails(setDoc(doc(stranger, 'people', 'c1', 'photos', 'face'), { data: 'y' })));
await check('คนนอกเขียนรูปในพรีเซ็ตไม่ได้', assertFails(setDoc(doc(stranger, 'templates', 't1', 'photos', 'a-0'), { data: 'y' })));
await check('คนนอกแก้การตั้งค่าที่แชร์กันไม่ได้', assertFails(setDoc(doc(stranger, 'settings', 'hiddenPhotos'), { value: [] })));
await check('จอสตูดิโอแก้การตั้งค่าที่แชร์กันไม่ได้', assertFails(setDoc(doc(guest, 'settings', 'hiddenPhotos'), { value: [] })));

console.log('\nคอลเลกชันที่ยังไม่มีใครคิดถึง');
await check('ทีมงานก็เขียนไม่ได้', assertFails(setDoc(doc(crew, 'whatever', 'x'), { a: 1 })));
await check('อ่านก็ไม่ได้', assertFails(getDoc(doc(guest, 'whatever', 'x'))));

await env.cleanup();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}\n`);
process.exit(fail ? 1 : 0);
