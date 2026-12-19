import { createHmac } from 'node:crypto';
import { startMock } from './mock-store.mjs';

const PW = 'test-password-not-real';
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`); if (!c) process.exitCode = 1; };

const mock = await startMock();
process.env.UPSTASH_REDIS_REST_URL = mock.url;
process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
process.env.SCOREBOARD_PASSWORD = PW;

const { default: boards } = await import('../api/_routes/boards.mjs');
const { default: board } = await import('../api/_routes/board.mjs');
const { default: poll } = await import('../api/_routes/poll.mjs');
const db = await import('../api/_db.mjs');

const cookie = `sb_control=${createHmac('sha256', `scoreboard:${PW}`).update('control').digest('hex')}`;

async function call(fn, { method = 'GET', url = '/', auth = false, body = null } = {}) {
  let payload = null, code = 0;
  const req = { method, url, headers: { cookie: auth ? cookie : '' }, body };
  const res = { writeHead(s) { code = s; return this; }, end(b) { payload = b; } };
  await fn(req, res);
  return { status: code, data: JSON.parse(payload) };
}

console.log('\n1. อ่านได้โดยไม่ต้องปลดล็อก — จอสตูดิโอต้องไม่ถูกล็อกออก');
ok((await call(boards)).status === 200, 'GET /api/boards ไม่มี cookie → 200');

console.log('\n2. เขียนต้องปลดล็อกก่อน');
ok((await call(boards, { method: 'POST', body: { name: 'แอบสร้าง' } })).status === 401, 'POST ไม่มี cookie → 401');
ok((await call(boards, { method: 'DELETE', url: '/?id=x' })).status === 401, 'DELETE ไม่มี cookie → 401');
ok((await db.listBoards()).length === 0, 'ไม่มีอะไรถูกสร้างขึ้นมาเลย');

console.log('\n3. สร้างกระดาน');
const made = await call(boards, { method: 'POST', auth: true, body: { name: 'เทป 12' } });
ok(made.status === 200, `สร้างสำเร็จ id=${made.data.id}`);
ok((await call(boards)).data.boards[0].name === 'เทป 12', 'โผล่ในดัชนีแล้ว');
ok((await call(boards, { method: 'POST', auth: true, body: { name: '   ' } })).status === 400, 'ชื่อว่าง → 400');

console.log('\n4. สร้างจากชุดการแข่ง และต้องเป็นสำเนา ไม่ใช่ลิงก์');
await db.writeTemplates([{
  id: 'T1', name: 'ทายอินโทร', mode: 'solo',
  rules: { target: 25, deuce: false, cap: 0, track: true },
  game: { name: 'ทายอินโทร', unit: 'ข้อ' },
  teams: { a: { name: 'ก', color: '#fff', players: [] }, b: { name: 'ข', color: '#000', players: [] } },
  solo: [{ id: 's1', name: 'นา', points: 0 }],
}]);
const fromT = await call(boards, { method: 'POST', auth: true, body: { name: 'เทป 13', templateId: 'T1' } });
ok(fromT.data.board.rules.target === 25 && fromT.data.board.mode === 'solo', 'กติกากับโหมดมาจากชุดการแข่ง');
ok(fromT.data.board.solo.players[0].name === 'นา', 'ผู้เล่นมาด้วย');

const tpl = await db.readTemplates();
tpl[0].rules.target = 99; tpl[0].solo[0].name = 'เปลี่ยนแล้ว';
await db.writeTemplates(tpl);
const after = await db.readBoard(fromT.data.id);
ok(after.rules.target === 25 && after.solo.players[0].name === 'นา',
   'แก้ชุดการแข่งทีหลังแล้วกระดานที่สร้างไปแล้วไม่ขยับ');
ok((await call(boards, { method: 'POST', auth: true, body: { name: 'x', templateId: 'ไม่มีจริง' } })).status === 404,
   'ชุดการแข่งที่ไม่มีอยู่ → 404');

console.log('\n5. อ่านและบันทึกกระดานเดี่ยว');
const id = made.data.id;
ok((await call(board, { url: `/?id=${id}` })).status === 200, 'GET ไม่มี cookie → 200 (จอสตูดิโอ)');
ok((await call(board, { url: '/?id=ไม่มีจริง' })).status === 404, 'กระดานที่ไม่มีอยู่ → 404');
ok((await call(board, { url: `/?id=${id}`, method: 'POST', body: { matchNo: 9 } })).status === 401, 'POST ไม่มี cookie → 401');

const v0 = (await db.readBoard(id)).version;
const saved = await call(board, { url: `/?id=${id}`, method: 'POST', auth: true,
  body: { matchNo: 9, version: 1, name: 'เทป 12 รอบสอง' } });
ok(saved.data.board.matchNo === 9, 'คะแนน/แมตช์ที่ส่งมาถูกบันทึก');
ok(saved.data.board.version === v0 + 1, `version เดินเอง ${v0} → ${saved.data.board.version} ไม่ใช่ 1 ที่ client ส่งมา`);
ok(saved.data.board.name === 'เทป 12 รอบสอง', 'เปลี่ยนชื่อกระดานได้');
ok((await call(boards)).data.boards.find((b) => b.id === id).name === 'เทป 12 รอบสอง', 'ดัชนีตามไปด้วย');

const blanked = await call(board, { url: `/?id=${id}`, method: 'POST', auth: true, body: { name: '  ' } });
ok(blanked.data.board.name === 'เทป 12 รอบสอง', 'ส่งชื่อว่างมาไม่ทำให้กระดานไร้ชื่อ');

console.log('\n6. poll ต้องเล็กและห้ามโตเป็นการอ่านเอกสาร');
{
  const before = { ...mock.bytes };
  for (let i = 0; i < 10; i++) await call(poll, { url: `/?board=${id}` });
  const used = mock.bytes.in + mock.bytes.out - before.in - before.out;
  ok(used < 1500, `poll 10 ครั้ง = ${used} ไบต์`);
  const live = (await db.readBoard(id)).version;
  const p = await call(poll, { url: `/?board=${id}` });
  ok(p.data.board === live, `บอก version ของกระดานถูก (${p.data.board} = ${live})`);
  ok(!JSON.stringify(p.data).includes('player'), 'ไม่มีข้อมูลกระดานติดมาเลย');
}

console.log('\n7. ลบกระดาน');
{
  const del = await call(boards, { method: 'DELETE', url: `/?id=${id}`, auth: true });
  ok(del.status === 200, 'ลบสำเร็จ');
  ok(!(await db.listBoards()).find((b) => b.id === id), 'หายจากดัชนี');
  ok((await db.readBoard(id)) === null, 'คีย์ของกระดานถูกลบจริง');
  ok((await db.listBoards()).length === 1, 'กระดานอื่นยังอยู่ ไม่โดนลูกหลง');
}

mock.server.close();
console.log('');
