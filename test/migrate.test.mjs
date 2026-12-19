import { createHmac } from 'node:crypto';
import { startMock, fakeReqRes } from './mock-store.mjs';

const PW = 'test-password-not-real';
const ok = (c, m) => console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);

// A document shaped like the real one: avatars inline, which is the whole
// reason the old shape ran the plan out of bandwidth.
const avatar = 'data:image/jpeg;base64,' + 'A'.repeat(70 * 1024);
const OLD = {
  version: 112,
  match: {
    matchNo: 4, sound: true, mode: 'solo',
    rules: { target: 25, deuce: false, cap: 0, track: true },
    teams: { a: { name: 'ทีมชาวบ้าน', color: '#3B6BFF', players: [] },
             b: { name: 'ทีมศิลปิน', color: '#FF4438', players: [] } },
    solo: { players: [
      { id: 'p1', name: 'นา', color: '#3B6BFF', points: 1, photo: avatar },
      { id: 'p2', name: 'โจอี้', color: '#FF4438', points: 5, photo: avatar },
      { id: 'p3', name: 'ไนซ์', color: '#12E3E3', points: 3 },
    ] },
  },
  presets: [{ id: 'P1', name: 'FAVIQ', mode: 'team', teams: {}, rules: {}, solo: [] }],
  cast: [{ id: 'c1', name: 'อ้อม', photo: avatar }, { id: 'c2', name: 'ภีมซ์', photo: avatar }],
  hidden: ['kaka.jpg'],
};

const mock = await startMock();
mock.store.set('scoreboard:db', JSON.stringify(OLD));
mock.store.set('scoreboard:version', '112');
const BEFORE = mock.store.get('scoreboard:db');

process.env.UPSTASH_REDIS_REST_URL = mock.url;
process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
process.env.SCOREBOARD_PASSWORD = PW;

const { default: migrate } = await import('../api/_routes/migrate.mjs');
const db = await import('../api/_db.mjs');
const cookie = `sb_control=${createHmac('sha256', `scoreboard:${PW}`).update('control').digest('hex')}`;

console.log('\n1. ต้องกันคนที่ยังไม่ปลดล็อก');
{
  const t = fakeReqRes('POST');
  await migrate(t.req, t.res);
  ok(t.result().status === 401, `ไม่มี cookie → ${t.result().status}`);
  ok(mock.store.get('scoreboard:db') === BEFORE, 'ของเดิมไม่ถูกแตะ');
}

console.log('\n2. GET ต้องบอกแผน ไม่ลงมือ');
{
  const t = fakeReqRes('GET', cookie);
  await migrate(t.req, t.res);
  const { data } = t.result();
  ok(data['จะย้าย']['คนในคลัง'] === 2, `นับคนในคลังได้ ${data['จะย้าย']['คนในคลัง']}`);
  ok((await db.listBoards()).length === 0, 'ยังไม่มีกระดานถูกสร้าง');
}

console.log('\n3. POST ย้ายจริง');
{
  const t = fakeReqRes('POST', cookie);
  await migrate(t.req, t.res);
  const { status, data } = t.result();
  ok(status === 200 && data['ย้ายแล้ว'], `สำเร็จ → กระดาน "${data['กระดานใหม่'].name}"`);

  const boards = await db.listBoards();
  ok(boards.length === 1, `ดัชนีมี ${boards.length} กระดาน`);
  ok(boards[0].players === 3, `ดัชนีนับผู้เล่นได้ ${boards[0].players} คน`);
  ok(!JSON.stringify(boards).includes('base64'), 'ดัชนีไม่มีรูปติดมาเลย');

  const board = await db.readBoard(boards[0].id);
  ok(board.mode === 'solo' && board.rules.target === 25, 'โหมดกับกติกาตามมาครบ');
  ok(board.solo.players.map((p) => p.name).join(',') === 'นา,โจอี้,ไนซ์', 'ผู้เล่นครบและเรียงเหมือนเดิม');
  ok(board.solo.players[1].points === 5, 'คะแนนติดมาด้วย');
  ok(board.game.unit === 'ข้อ', `เกมเติมให้เป็น "${board.game.name}" นับเป็น "${board.game.unit}"`);

  const lib = await db.readLibrary();
  ok(lib.players.length === 2 && lib.hidden.length === 1, 'คลังคนกับรูปที่ซ่อนย้ายครบ');
  ok((await db.readTemplates())[0].name === 'FAVIQ', 'ชุดการแข่งย้ายครบ');
}

console.log('\n4. ของเดิมต้องไม่ขยับแม้แต่ไบต์เดียว');
ok(mock.store.get('scoreboard:db') === BEFORE, 'scoreboard:db เหมือนเดิมเป๊ะ');
ok(mock.store.get('scoreboard:version') === '112', 'ตัวนับเดิมยังเป็น 112');

console.log('\n5. รันซ้ำต้องไม่ยอม');
{
  const t = fakeReqRes('POST', cookie);
  await migrate(t.req, t.res);
  ok(t.result().status === 409, `ครั้งที่สอง → ${t.result().status} ไม่ย้ายซ้ำ`);
  ok((await db.listBoards()).length === 1, 'ยังมีกระดานเดียว ไม่โคลน');
}

console.log('\n6. ค่าใช้จ่ายของการ poll — เรื่องที่ทำให้ข้อมูลหายรอบที่แล้ว');
{
  const boards = await db.listBoards();
  const before = { ...mock.bytes };
  for (let i = 0; i < 10; i++) await db.readVersions(boards[0].id);
  const used = mock.bytes.in + mock.bytes.out - before.in - before.out;
  const oldWay = Buffer.byteLength(BEFORE) * 10;
  ok(used < 2000, `poll 10 ครั้งใช้ ${used} ไบต์`);
  console.log(`     โครงเดิมแบบลากทั้งเอกสาร 10 ครั้ง = ${(oldWay / 1024 / 1024).toFixed(2)} MB`);
  console.log(`     ต่างกันประมาณ ${Math.round(oldWay / used).toLocaleString()} เท่า`);
}

mock.server.close();
console.log('');
