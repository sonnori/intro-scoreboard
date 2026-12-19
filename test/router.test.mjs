/**
 * Every route still answers after being folded behind one function.
 *
 * The thirteenth serverless function silently stopped a deploy: the site kept
 * serving the old build and nothing looked wrong. The routes live under
 * api/_routes/ now with api/index.mjs dispatching, so this checks the
 * dispatching itself — that every name resolves, that an unknown one says so,
 * and that a route which throws reports why instead of a blank 500.
 */
import { createHmac } from 'node:crypto';
import { startMock } from './mock-store.mjs';

const PW = 'test-password-not-real';
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`); if (!c) process.exitCode = 1; };

const mock = await startMock();
mock.store.set('scoreboard:db', JSON.stringify({ version: 7, match: { matchNo: 1 }, presets: [], cast: [], hidden: [] }));
process.env.UPSTASH_REDIS_REST_URL = mock.url;
process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
process.env.SCOREBOARD_PASSWORD = PW;

const { default: api } = await import('../api/index.mjs');
const cookie = `sb_control=${createHmac('sha256', `scoreboard:${PW}`).update('control').digest('hex')}`;

async function call(url, { method = 'GET', auth = false, body = null } = {}) {
  let payload = null, code = 0;
  const req = { method, url, headers: { cookie: auth ? cookie : '' }, body };
  const res = { writeHead(s) { code = s; return this; }, end(b) { payload = b; } };
  await api(req, res);
  let data = null;
  try { data = JSON.parse(payload); } catch {}
  return { status: code, data };
}

console.log('\n1. ทุกชื่อเส้นทางต้องหาเจอ — ไม่มีอันไหนตกหล่นตอนย้ายไฟล์');
for (const name of ['board', 'boards', 'bootstrap', 'diag', 'library', 'login',
                    'logout', 'match', 'migrate', 'poll', 'presets', 'scores', 'version']) {
  const r = await call(`/api/${name}`);
  const missing = r.status === 404 && r.data?.error?.startsWith('ไม่มีปลายทาง');
  ok(!missing, `/api/${name} → ${r.status}`);
}

console.log('\n2. เส้นทางที่ไม่มีจริงต้องบอกตรง ๆ');
{
  const r = await call('/api/ไม่มีอันนี้');
  ok(r.status === 404 && r.data.error.includes('ไม่มีปลายทาง'), `→ 404 "${r.data.error}"`);
}

console.log('\n3. เส้นทางเดิมยังทำงานเหมือนเดิม');
ok((await call('/api/version')).data.version === 7, 'version อ่านค่าจากฐานข้อมูลได้');
ok((await call('/api/bootstrap')).status === 200, 'bootstrap → 200');
ok((await call('/api/login', { method: 'POST', body: { password: 'ผิด' } })).status === 403, 'รหัสผิด → 403');
ok((await call('/api/login', { method: 'POST', body: { password: PW } })).status === 200, 'รหัสถูก → 200');
ok((await call('/api/match', { method: 'PUT', body: { match: {} } })).status === 401, 'เขียนโดยไม่ปลดล็อก → 401');

console.log('\n4. เส้นทางใหม่ก็ยังเดินผ่าน router');
{
  const made = await call('/api/boards', { method: 'POST', auth: true, body: { name: 'ผ่าน router' } });
  ok(made.status === 200, `สร้างกระดานผ่าน /api/boards → ${made.status}`);
  ok((await call(`/api/board?id=${made.data.id}`)).data.board.name === 'ผ่าน router', 'query string ไม่หายระหว่างทาง');
  ok((await call(`/api/poll?board=${made.data.id}`)).data.board > 0, 'poll ตอบ version ได้');
}

console.log('\n5. route ที่ throw ต้องบอกเหตุผล ไม่ใช่หน้า 500 เปล่า ๆ');
{
  const r = await call('/api/boards', { method: 'POST', auth: true, body: null });
  ok(r.status !== 0 && r.data !== null, `ได้ JSON กลับมาเสมอ → ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
}

mock.server.close();
console.log('');
