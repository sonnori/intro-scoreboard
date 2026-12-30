/**
 * Fill the local emulator with something worth looking at.
 *
 *   firebase emulators:start --only firestore,auth
 *   node scripts/seed-dev.mjs
 *   VITE_FIREBASE_EMULATOR=1 npm run dev
 *
 * Design work on this app needs a board with real shapes in it — a long Thai
 * name, a short one, teams of different sizes, some faces present and some
 * missing — and it needs it in a database nobody is recording a show against.
 * Guessing how a layout holds up is how layouts break on air.
 *
 * Writes over the emulator's REST interface with the owner token, which is the
 * only way to seed a collection the rules make read-only, and is exactly what
 * the Firebase console does when a person adds a crew member by hand.
 *
 * Refuses to run against anything but the emulator.
 */
import { png } from './icon.mjs';

const PROJECT = 'rgf-scoreboard';
const HOST = '127.0.0.1:8080';
const REST = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
const CREW = 'dev@example.com';

/** JS value → the tagged shape Firestore's REST interface wants. */
function value(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { stringValue: String(v) };
}
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]));

async function put(path, data) {
  const res = await fetch(`${REST}/${path}`, {
    method: 'PATCH',
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ fields: fields(data) }),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

/** A flat portrait, so a card with a face can be told from one without. */
function face(hex) {
  const n = 96;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const px = Buffer.alloc(n * n * 3);   // png() writes with Buffer.copy
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 3;
      const k = 0.55 + 0.45 * (1 - y / n);
      px[i] = r * k;
      px[i + 1] = g * k;
      px[i + 2] = b * k;
    }
  }
  return `data:image/png;base64,${png(n, px, 3).toString('base64')}`;
}

const person = (id, name, photo) => ({ id, name, ...(photo ? { photo } : {}) });

const TEAM = {
  name: 'เทป 12 — ทายอินโทร',
  mode: 'team',
  theme: 'arena',
  game: { name: 'ทายอินโทร', unit: 'ข้อ' },
  rules: { target: 15, deuce: true, cap: 0, track: false },
  teams: {
    a: {
      name: 'ทีมชาวบ้าน',
      color: '#3B6BFF',
      players: [person('a1', 'นา'), person('a2', 'ไนซ์'), person('a3', 'อาร์ตติสต์ชื่อยาวมาก')],
    },
    b: {
      name: 'ทีมศิลปิน',
      color: '#FF4438',
      players: [person('b1', 'กัน'), person('b2', 'เม่น'), person('b3', 'ตูม')],
    },
  },
  solo: { players: [] },
  updatedAt: { seconds: Math.floor(Date.now() / 1000), nanos: 0 },
};

const SOLO = {
  name: 'รอบชิง — เดี่ยว 6 คน',
  mode: 'solo',
  theme: 'battle',
  game: { name: 'ใบ้คำ', unit: 'คำ' },
  rules: { target: 10, deuce: false, cap: 0, track: false },
  teams: TEAM.teams,
  solo: {
    players: [
      { id: 's1', name: 'มุก', color: '#12E3E3' },
      { id: 's2', name: 'พี่กัน', color: '#FF4438' },
      { id: 's3', name: 'พี่เม่น', color: '#FFC53D' },
      { id: 's4', name: 'ตูม', color: '#A3E635' },
      { id: 's5', name: 'จจ.', color: '#FF2E88' },
      { id: 's6', name: 'บอล', color: '#8B5CF6' },
    ],
  },
  updatedAt: { seconds: Math.floor(Date.now() / 1000), nanos: 0 },
};

/* A database that is not the emulator has no business being seeded. */
const ping = await fetch(`http://${HOST}/`).catch(() => null);
if (!ping?.ok) {
  console.error('\n  ไม่เจอ emulator ที่ 127.0.0.1:8080');
  console.error('  สั่ง firebase emulators:start --only firestore,auth ก่อน\n');
  process.exit(1);
}

await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
  method: 'DELETE',
});

await put(`allowlist/${CREW}`, { name: 'คนทำงานในเครื่องนี้' });
await put('boards/dev-team', TEAM);
await put('boards/dev-solo', SOLO);

// Faces on some and not others: the two states have to lay out side by side.
await put('boards/dev-team/photos/a1', { data: face('#3B6BFF') });
await put('boards/dev-team/photos/a3', { data: face('#5577cc') });
await put('boards/dev-team/photos/b1', { data: face('#FF4438') });
await put('boards/dev-solo/photos/s1', { data: face('#12E3E3') });
await put('boards/dev-solo/photos/s3', { data: face('#FFC53D') });

console.log(`
  ใส่ข้อมูลลง emulator แล้ว

  กระดานทีม   http://localhost:5173/b/dev-team
  กระดานเดี่ยว http://localhost:5173/b/dev-solo
  เข้าระบบด้วย ${CREW} (บัญชีปลอมของ emulator)

  VITE_FIREBASE_EMULATOR=1 npm run dev
`);
