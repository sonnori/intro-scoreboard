/**
 * Scores live on the machine; the line-up lives on the server.
 *
 * The cases that matter are the ones where those two disagree — somebody
 * prepared tomorrow's tape from another laptop and the roster moved underneath
 * a half-played match.
 */
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`); if (!c) process.exitCode = 1; };

// A localStorage that behaves like the real one, quota and all.
class FakeStorage {
  constructor(limit = Infinity) { this.map = new Map(); this.limit = limit; }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    if (this.map.size >= this.limit && !this.map.has(k)) {
      const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e;
    }
    this.map.set(k, String(v));
  }
  removeItem(k) { this.map.delete(k); }
}
globalThis.localStorage = new FakeStorage();

const { loadPlay, savePlay, clearPlay, applyPlay, extractPlay, blankPlay } = await import('../src/core/play.js');

const board = () => ({
  name: 'เทป 12', mode: 'solo',
  game: { name: 'ทายอินโทร', unit: 'ข้อ' },
  rules: { target: 25, deuce: false, cap: 0, track: true },
  teams: { a: { name: 'ซ้าย', color: '#3B6BFF', players: [] },
           b: { name: 'ขวา', color: '#FF4438', players: [] } },
  solo: { players: [
    { id: 'p1', name: 'นา', color: '#3B6BFF' },
    { id: 'p2', name: 'โจอี้', color: '#FF4438' },
  ] },
});

console.log('\n1. กระดานที่ยังไม่เคยเล่นบนเครื่องนี้');
{
  const merged = applyPlay(board(), loadPlay('B-ใหม่'));
  ok(merged.solo.players.every((p) => p.points === 0), 'ทุกคนเริ่มที่ 0');
  ok(merged.matchNo === 1, 'เริ่มที่แมตช์ 1');
  ok(merged.rules.target === 25, 'กติกามาจากเซิร์ฟเวอร์ ไม่ใช่จากเครื่อง');
}

console.log('\n2. กดแต้มแล้วเก็บ แล้วเปิดใหม่ต้องได้คะแนนเดิม');
{
  const live = applyPlay(board(), loadPlay('B-1'));
  live.solo.players[0].points = 7;
  live.solo.players[1].points = 3;
  live.matchNo = 2;
  savePlay('B-1', extractPlay(live));

  const again = applyPlay(board(), loadPlay('B-1'));
  ok(again.solo.players[0].points === 7 && again.solo.players[1].points === 3, 'คะแนนกลับมาครบ');
  ok(again.matchNo === 2, 'เลขแมตช์กลับมาด้วย');
}

console.log('\n3. คะแนนเป็นของกระดานใครกระดานมัน');
ok(applyPlay(board(), loadPlay('B-2')).solo.players[0].points === 0, 'อีกกระดานไม่ติดคะแนนมา');

console.log('\n4. มีคนแก้รายชื่อจากอีกเครื่องระหว่างที่เล่นค้างไว้');
{
  const moved = board();
  moved.solo.players = [
    { id: 'p2', name: 'โจอี้', color: '#FF4438' },        // ยังอยู่ เคยได้ 3
    { id: 'p9', name: 'ไนซ์ (เพิ่งเพิ่ม)', color: '#12E3E3' },
  ];
  const merged = applyPlay(moved, loadPlay('B-1'));
  ok(merged.solo.players.length === 2, 'จำนวนคนตามเซิร์ฟเวอร์ ไม่ใช่ตามเครื่อง');
  ok(merged.solo.players[0].points === 3, 'คนที่ยังอยู่เก็บคะแนนไว้ได้');
  ok(merged.solo.players[1].points === 0, 'คนที่เพิ่งถูกเพิ่มเริ่มที่ 0');
  ok(!merged.solo.players.find((p) => p.id === 'p1'), 'คนที่ถูกถอดออกหายไปจริง');

  // ถอดออกแล้วใส่กลับ ต้องไม่ได้คะแนนเก่าคืน
  savePlay('B-1', extractPlay(merged));
  ok(applyPlay(board(), loadPlay('B-1')).solo.players[0].points === 0,
     'ใส่คนเดิมกลับเข้ามาแล้วคะแนนเก่าไม่ฟื้น');
}

console.log('\n5. ชื่อกับสีต้องมาจากเซิร์ฟเวอร์เสมอ ห้ามเครื่องเขียนทับ');
{
  const renamed = board();
  renamed.solo.players[0].name = 'นา (แก้ชื่อแล้ว)';
  renamed.solo.players[0].color = '#A3E635';
  const merged = applyPlay(renamed, loadPlay('B-1'));
  ok(merged.solo.players[0].name === 'นา (แก้ชื่อแล้ว)', 'ชื่อใหม่ชนะ');
  ok(merged.solo.players[0].color === '#A3E635', 'สีใหม่ชนะ');
  const saved = extractPlay(merged);
  ok(!JSON.stringify(saved).includes('A3E635'), 'ของที่เก็บลงเครื่องไม่มีสีติดไปด้วย');
  ok(!JSON.stringify(saved).includes('แก้ชื่อแล้ว'), 'ของที่เก็บลงเครื่องไม่มีชื่อติดไปด้วย');
}

console.log('\n6. เริ่มใหม่ทั้งกระดาน');
{
  clearPlay('B-1');
  ok(applyPlay(board(), loadPlay('B-1')).solo.players.every((p) => p.points === 0), 'คะแนนถูกล้าง');
}

console.log('\n7. ที่เก็บเต็มต้องไม่ทำให้กดแต้มไม่ได้');
{
  const before = globalThis.localStorage;
  globalThis.localStorage = new FakeStorage(0); // ปฏิเสธทุกการเขียน
  let threw = false;
  try { savePlay('B-เต็ม', blankPlay()); } catch { threw = true; }
  ok(!threw, 'เขียนไม่ลงก็ไม่โยน error ออกมา แมตช์เดินต่อจากหน่วยความจำ');
  globalThis.localStorage = before;
}

console.log('\n8. กระดานเก่าต้องไม่กองสะสมไปเรื่อย ๆ');
{
  globalThis.localStorage = new FakeStorage();
  for (let i = 0; i < 60; i++) savePlay(`B-${i}`, { ...blankPlay(), points: { x: i } });
  let count = 0;
  for (let i = 0; i < globalThis.localStorage.length; i++)
    if (globalThis.localStorage.key(i).startsWith('scoreboard/play/')) count++;
  ok(count <= 50, `เก็บไว้ ${count} กระดาน จาก 60 ที่เขียนไป`);
  ok(loadPlay('B-59').points.x === 59, 'กระดานล่าสุดยังอยู่');
}

console.log('');
