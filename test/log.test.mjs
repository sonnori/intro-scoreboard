/**
 * The record of what happened.
 *
 * The board's own numbers are checked elsewhere; what matters here is that the
 * record of how they got there survives the things that used to lose it — a
 * page refresh, a cancelled tap, a list that filled up — and that the question
 * numbers it shows always agree with the score the board derives, because two
 * numbers on screen that disagree is worse than one number missing.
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

const { blankLog, loadLog, saveLog, clearLog, appendEntry, undoLast, canUndo, numberEntries, toCsv } =
  await import('../src/core/log.js');

/** A row the way award() writes one. */
const row = (over = {}) => ({
  at: Date.UTC(2026, 11, 30, 12, 4, 33),
  match: 1, team: 'a', id: 'p1', who: 'นา', side: 'ทีมชาวบ้าน',
  delta: 1, pts: 1, a: 1, b: 0, ...over,
});

const fill = (log, rows) => rows.reduce((acc, r) => appendEntry(acc, r), log);

console.log('\n1. กระดานที่ยังไม่เคยกดแต้ม');
{
  const log = loadLog('B-ว่าง');
  ok(log.entries.length === 0, 'บันทึกเริ่มต้นว่างเปล่า');
  ok(log.seq === 0, 'ยังไม่มีลำดับที่แจกไป');
  ok(canUndo(log) === false, 'ไม่มีอะไรให้เลิกทำ');
  ok(undoLast(log).entry === null, 'กดเลิกทำตอนว่างแล้วไม่พัง');
}

console.log('\n2. กดแต้มแล้วรีเฟรช — บันทึกต้องยังอยู่');
{
  let log = fill(blankLog(), [row(), row({ team: 'b', id: 'p9', who: 'โจอี้', side: 'ทีมศิลปิน', pts: 1, a: 1, b: 1 })]);
  saveLog('B-1', log);

  const again = loadLog('B-1');
  ok(again.entries.length === 2, 'ได้สองรายการกลับมา');
  ok(again.entries[0].who === 'นา' && again.entries[1].who === 'โจอี้', 'ชื่อกลับมาตามเดิม ตามลำดับเดิม');
  ok(again.seq === 2, 'ลำดับล่าสุดกลับมาด้วย — รายการถัดไปจะไม่ซ้ำของเก่า');
  ok(canUndo(again), 'เลิกทำแต้มล่าสุดได้ แม้เพิ่งเปิดหน้าใหม่');
}

console.log('\n3. ชื่อที่บันทึกไว้คือชื่อ ณ ตอนนั้น');
{
  // The whole reason the name is copied into the row instead of looked up.
  const log = fill(blankLog(), [row({ who: 'นา' })]);
  const renamed = { ...row(), who: 'นาตาลี' };
  const after = appendEntry(log, renamed);
  ok(after.entries[0].who === 'นา', 'รายการเก่ายังเป็นชื่อเดิม ไม่ถูกเขียนทับ');
  ok(after.entries[1].who === 'นาตาลี', 'รายการใหม่ใช้ชื่อใหม่');
}

console.log('\n4. เลิกทำ — ขีดฆ่า ไม่ใช่ลบทิ้ง');
{
  const log = fill(blankLog(), [row({ pts: 1 }), row({ pts: 2 })]);
  const { log: next, entry } = undoLast(log);
  ok(entry.seq === 2, 'เลิกทำรายการล่าสุด');
  ok(next.entries.length === 2, 'รายการยังอยู่ครบสอง ไม่ได้หายไปไหน');
  ok(next.entries[1].undone === true, 'รายการล่าสุดถูกทำเครื่องหมายว่ายกเลิก');
  ok(next.entries[0].undone === false, 'รายการก่อนหน้าไม่โดนด้วย');
  ok(Number.isFinite(next.entries[1].undoneAt), 'บันทึกเวลาที่กดเลิกทำไว้ด้วย');

  const twice = undoLast(next);
  ok(twice.entry.seq === 1, 'กดเลิกทำอีกทีได้รายการก่อนหน้า ไม่ใช่รายการเดิมซ้ำ');
  ok(canUndo(twice.log) === false, 'เลิกทำจนหมดแล้วก็หมดจริง');
}

console.log('\n5. เลิกทำข้ามแมตช์ไม่ได้');
{
  const log = fill(blankLog(), [row({ match: 1 }), row({ match: 2, pts: 1 })]);
  const thisMatch = (e) => e.match === 2;
  const { entry } = undoLast(log, thisMatch);
  ok(entry.match === 2, 'ได้รายการของแมตช์ปัจจุบัน');

  const after = undoLast(log, thisMatch).log;
  ok(canUndo(after, thisMatch) === false, 'พอหมดแมตช์นี้แล้วปุ่มเลิกทำต้องดับ');
  ok(canUndo(after, () => true), 'ของแมตช์ก่อนยังอยู่ในบันทึก แค่เอื้อมไม่ถึง');
}

console.log('\n6. เลิกทำข้ามรูปแบบการแข่งไม่ได้');
{
  const log = fill(blankLog(), [row({ team: 'a' }), row({ team: 'solo', id: 'p3', side: '' })]);
  const teamMode = (e) => (e.team === 'solo') === false;
  const { entry } = undoLast(log, teamMode);
  ok(entry.team === 'a', 'อยู่โหมดทีม เลิกทำได้เฉพาะแต้มของทีม');
}

console.log('\n7. เลขข้อ — นับเอา ไม่ได้เก็บไว้');
{
  const rows = numberEntries(fill(blankLog(), [
    row({ id: 'p1', pts: 1 }),
    row({ id: 'p2', pts: 1 }),
    row({ team: 'b', id: 'p9', pts: 1 }),
  ]).entries);
  ok(rows.map((r) => r.no).join(',') === '1,2,3', 'ข้อ 1 2 3 เรียงต่อกันไม่ว่าใครได้');
}

console.log('\n8. ข้อที่ถูกยกเลิกไม่กินเลข');
{
  let log = fill(blankLog(), [row(), row(), row()]);
  log = undoLast(log, (e) => e.seq === 2).log;
  const rows = numberEntries(log.entries);
  ok(rows[0].no === 1, 'รายการแรกยังเป็นข้อ 1');
  ok(rows[1].no === 0, 'รายการที่ยกเลิกไม่มีเลขข้อ');
  ok(rows[2].no === 2, 'รายการถัดมาเลื่อนขึ้นมาเป็นข้อ 2 ไม่ใช่ข้อ 3');
}

console.log('\n9. ลบแต้มคืนก็ถอยเลขข้อคืนเหมือนที่ถอยคะแนน');
{
  const rows = numberEntries(fill(blankLog(), [
    row(), row(), row({ delta: -1, pts: 1 }), row(),
  ]).entries);
  ok(rows[2].no === 0, 'การลบแต้มไม่ใช่ข้อ จึงไม่มีเลข');
  ok(rows[3].no === 2, 'ข้อถัดไปกลับมาเป็น 2 เพราะคะแนนก็กลับมาที่ 1');
}

console.log('\n10. เลขข้อเดินตามคะแนนรวมทุกก้าว');
{
  // `played` on the board is the sum of everyone's points, and each question
  // number is what that sum was when the row was written. Walk a messy match —
  // points, corrections, a cancelled tap — and the two must agree at every row,
  // because both end up on screen and a disagreement is worse than a gap.
  const deltas = [1, 1, 1, -1, 1, 1, -1, 1];
  let log = blankLog();
  let running = 0;
  for (const delta of deltas) { running += delta; log = appendEntry(log, row({ delta, pts: running })); }
  log = undoLast(log).log; // the operator mis-keyed the last one

  let score = 0;
  let agree = true;
  for (const r of numberEntries(log.entries)) {
    if (r.undone) continue;
    score += r.delta;
    if (r.delta > 0 && r.no !== score) agree = false;
  }
  ok(agree, 'ทุกข้อที่ให้แต้ม เลขข้อเท่ากับคะแนนรวม ณ ตอนนั้นพอดี');
  ok(score === 3, `จบที่คะแนนรวม ${score} หลังยกเลิกแต้มสุดท้าย`);

  const nos = numberEntries(log.entries).map((r) => r.no).join(',');
  ok(nos === '1,2,3,0,3,4,0,0', `ลำดับเลขข้อ ${nos} — ข้อ 3 โผล่สองครั้งเพราะโดนลบคืนแล้วได้ใหม่`);
}

console.log('\n11. บันทึกเต็มแล้วตัดของเก่า แต่ลำดับไม่ซ้ำ');
{
  let log = blankLog();
  for (let i = 0; i < 540; i++) log = appendEntry(log, row({ pts: i }));
  ok(log.entries.length === 500, `เก็บไว้ 500 รายการล่าสุด (กดไป 540)`);
  ok(log.entries[0].seq === 41, 'ตัดของเก่าสุดออกไป 40 รายการ');
  ok(log.seq === 540, 'ตัวนับลำดับไม่ถอยตามของที่ตัดทิ้ง');
  const seqs = new Set(log.entries.map((e) => e.seq));
  ok(seqs.size === 500, 'ไม่มีลำดับซ้ำกันเลยหลังตัด');

  saveLog('B-เต็ม', log);
  ok(loadLog('B-เต็ม').seq === 540, 'เปิดใหม่แล้วตัวนับยังเดินต่อจากเดิม');
}

console.log('\n12. เขียนลงเครื่องไม่ได้ ก็ไม่ทำให้พัง');
{
  const real = globalThis.localStorage;
  globalThis.localStorage = new FakeStorage(0); // every write throws
  let threw = false;
  try { saveLog('B-ล้น', fill(blankLog(), [row()])); } catch { threw = true; }
  ok(!threw, 'เนื้อที่เต็มแล้วยังกดแต้มต่อได้ ไม่ขว้าง error ออกมา');
  globalThis.localStorage = real;
}

console.log('\n13. ไฟล์เสีย ก็เปิดกระดานได้');
{
  globalThis.localStorage.setItem('scoreboard/log/B-เสีย', '{ไม่ใช่ json');
  ok(loadLog('B-เสีย').entries.length === 0, 'อ่านไม่ออกก็เริ่มจากบันทึกเปล่า');
  globalThis.localStorage.setItem('scoreboard/log/B-แปลก', '{"entries":"ไม่ใช่ array"}');
  ok(loadLog('B-แปลก').entries.length === 0, 'รูปร่างผิดก็ไม่เอามาใช้');
}

console.log('\n14. ล้างบันทึกของกระดานเดียว ไม่โดนกระดานอื่น');
{
  saveLog('B-x', fill(blankLog(), [row()]));
  saveLog('B-y', fill(blankLog(), [row(), row()]));
  clearLog('B-x');
  ok(loadLog('B-x').entries.length === 0, 'กระดานที่สั่งล้างว่างแล้ว');
  ok(loadLog('B-y').entries.length === 2, 'กระดานอื่นยังอยู่ครบ');
}

console.log('\n15. บันทึกเก่าหลุดไปตามอายุ แต่กระดานที่กำลังเล่นไม่หลุด');
{
  // KEEP is 20 here against play.js's 50, deliberately: if anything has to go,
  // it is the log and not the score.
  const fresh = new FakeStorage();
  const realStore = globalThis.localStorage;
  const realNow = Date.now;
  globalThis.localStorage = fresh;

  // Distinct timestamps, oldest board first, so "least recently touched" means
  // something — the real clock ticks too slowly to tell 26 saves apart.
  let tick = 1_700_000_000_000;
  Date.now = () => (tick += 1000);
  for (let i = 0; i < 26; i++) saveLog(`B-${i}`, fill(blankLog(), [row()]));

  const kept = [...fresh.map.keys()].filter((k) => k.startsWith('scoreboard/log/'));
  ok(kept.length === 20, `เก็บบันทึกไว้ ${kept.length} กระดาน`);
  ok(kept.includes('scoreboard/log/B-25'), 'กระดานที่เพิ่งเล่นยังอยู่');
  ok(!kept.includes('scoreboard/log/B-0'), 'กระดานที่เก่าที่สุดหลุดไปแล้ว');
  ok(kept.includes('scoreboard/log/B-6') && !kept.includes('scoreboard/log/B-5'), 'ตัดจากเก่าไปใหม่ตามลำดับ');

  // And the tie: every board saved inside one millisecond, which is what two
  // tabs scoring at once looks like. The one being written must still survive.
  Date.now = () => 1_800_000_000_000;
  for (let i = 100; i < 126; i++) saveLog(`B-${i}`, fill(blankLog(), [row()]));
  const tied = [...fresh.map.keys()].filter((k) => k.startsWith('scoreboard/log/'));
  ok(tied.includes('scoreboard/log/B-125'), 'เวลาเท่ากันหมด กระดานที่เพิ่งเขียนก็ยังรอด');
  ok(tied.length === 20, `ยังคุมจำนวนไว้ที่ ${tied.length} กระดาน`);

  Date.now = realNow;
  globalThis.localStorage = realStore;
}

console.log('\n16. ไฟล์ CSV สำหรับห้องตัดต่อ');
{
  let log = fill(blankLog(), [
    row({ who: 'นา, ที่รัก' }),
    row({ team: 'solo', who: 'โจ "เจ"', side: '', pts: 3, a: 0, b: 0 }),
  ]);
  log = undoLast(log).log;
  const csv = toCsv(log.entries, { unit: 'ข้อ' });
  const lines = csv.split('\r\n');

  ok(csv.startsWith('\uFEFF'), 'มี BOM นำหน้า — Excel ภาษาไทยถึงจะไม่อ่านเป็นตัวต่างดาว');
  ok(lines[0].includes('ข้อที่ (ข้อ)'), 'หัวตารางใช้คำเรียกแต้มของเกมนี้');
  ok(lines[1].includes('"นา, ที่รัก"'), 'ชื่อที่มีลูกน้ำถูกครอบด้วยอัญประกาศ');
  ok(lines[2].includes('"โจ ""เจ"""'), 'อัญประกาศในชื่อถูก escape');
  ok(lines[2].includes('ยกเลิกแล้ว'), 'รายการที่ยกเลิกติดไปด้วย พร้อมบอกว่ายกเลิก');
  ok(lines[1].split(',').length >= 11, 'ครบทุกคอลัมน์');
  ok(/\d{4}-\d{2}-\d{2}T/.test(csv), 'มีเวลาเต็มแบบ ISO ให้เครื่องอ่าน');
}

console.log('');
