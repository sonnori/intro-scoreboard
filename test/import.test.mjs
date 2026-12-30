/**
 * Reading the old app's export.
 *
 * This runs against a trimmed copy of the real payload, because the data it
 * has to cope with exists in one copy and a hand-written fixture would only
 * prove that the converter matches my memory of it.
 */
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`); if (!c) process.exitCode = 1; };
const throws = (fn, m) => { try { fn(); ok(false, m); } catch { ok(true, m); } };

const { readExport, describeExport } = await import('../src/core/import.js');

/** The real shape, photos shortened: two teams, scores on, cast and hidden. */
const real = () => ({
  match: {
    matchNo: 2,
    sound: true,
    mode: 'team',
    rules: { target: 15, deuce: true, cap: 0, track: false },
    teams: {
      a: { name: 'ทีมชาวบ้าน', color: '#3B6BFF', players: [
        { id: 'p1', name: 'นา', photo: '/assets/na.jpg', points: 1 },
        { id: 'p2', name: 'ไนซ์', photo: '/assets/nice.jpg', points: 8 },
        { id: 'p3', name: 'อาร์ต', photo: '/assets/art.jpg', points: 10 },
      ] },
      b: { name: 'ทีมศิลปิน', color: '#FF4438', players: [
        { id: 'p4', name: 'กัน', photo: 'data:image/jpeg;base64,AAA', points: 10 },
        { id: 'p5', name: 'เม่น', photo: 'data:image/jpeg;base64,BBB', points: 7 },
        { id: 'p6', name: 'ตูม', photo: 'data:image/jpeg;base64,CCC', points: 4 },
      ] },
    },
    solo: { players: [] },
  },
  cast: [
    { id: 'c1', name: 'มุก', photo: 'data:image/jpeg;base64,DDD', addedAt: 111 },
    { id: 'c2', name: 'พี่กัน', photo: 'data:image/jpeg;base64,EEE', addedAt: 222 },
  ],
  hidden: ['นับ UNCLE BEN', 'Newery'],
  presets: [],
  version: 1,
});

console.log('\n1. อ่านไฟล์จริงจากระบบเก่า');
{
  const r = readExport(real());
  ok(r.players === 6, 'ได้ผู้เล่นครบ 6 คน');
  ok(r.state.mode === 'team', 'โหมดทีม');
  ok(r.state.teams.a.name === 'ทีมชาวบ้าน' && r.state.teams.b.name === 'ทีมศิลปิน', 'ชื่อทีมมาครบ');
  ok(r.state.teams.a.color === '#3B6BFF', 'สีทีมมาด้วย');
  ok(r.state.rules.target === 15 && r.state.rules.deuce === true, 'กติกาเดิมมาครบ');
  ok(r.cast.length === 2, 'รายชื่อนักแสดงมาด้วย');
  ok(r.hidden.length === 2, 'รายชื่อที่ซ่อนไว้มาด้วย');
}

console.log('\n2. คะแนนต้องไม่ตามมา — คะแนนเป็นของเครื่องที่กด');
{
  const r = readExport(real());
  const every = [...r.state.teams.a.players, ...r.state.teams.b.players];
  ok(every.every((p) => p.points === 0), `ทุกคนเริ่มที่ 0 ไม่ใช่ 1/8/10/10/7/4`);
  ok(JSON.stringify(r.state).indexOf('"points":10') === -1, 'ไม่มีคะแนนเก่าหลงเหลือในข้อมูล');
}

console.log('\n3. รูปต้องมาทั้งสองแบบ');
{
  const r = readExport(real());
  ok(r.state.teams.a.players[0].photo === '/assets/na.jpg', 'รูปที่เป็นไฟล์ในเว็บมาตรง ๆ');
  ok(r.state.teams.b.players[0].photo.startsWith('data:'), 'รูปที่ฝังมาเป็น base64 ก็มา');
}

console.log('\n4. รับได้ทั้งไฟล์ที่ห่อด้วย match และกระดานเปล่า ๆ');
{
  const wrapped = readExport(real());
  const bare = readExport(real().match);
  ok(bare.players === wrapped.players, 'ไฟล์ที่ไม่มี match ห่อก็อ่านได้');
  ok(bare.cast.length === 0, 'กระดานเปล่าไม่มีรายชื่อนักแสดงก็ไม่พัง');
}

console.log('\n5. รับข้อความ JSON ตรง ๆ ได้ด้วย');
{
  const r = readExport(JSON.stringify(real()));
  ok(r.players === 6, 'อ่านจากข้อความได้เหมือนกัน');
}

console.log('\n6. ไฟล์ผิดต้องบอกให้รู้เรื่อง ไม่ใช่พังเงียบ');
{
  throws(() => readExport('{ ไม่ใช่ json'), 'ไฟล์ที่ไม่ใช่ JSON');
  throws(() => readExport(null), 'ไฟล์ว่าง');
  throws(() => readExport({ match: { mode: 'team', teams: {} } }), 'ไฟล์ที่ไม่มีผู้เล่นเลย');
  try { readExport('{ ไม่ใช่ json'); } catch (e) {
    ok(/\.json/.test(e.message), 'ข้อความบอกว่าต้องเป็นไฟล์ .json');
  }
}

console.log('\n7. โหมดเดี่ยว');
{
  const solo = { match: { mode: 'solo', solo: { players: [{ id: 's1', name: 'เอ', points: 4 }] } } };
  const r = readExport(solo);
  ok(r.state.mode === 'solo' && r.players === 1, 'นับผู้เล่นเดี่ยวได้');
  ok(r.state.solo.players[0].points === 0, 'คะแนนเดี่ยวก็ถูกล้าง');
}

console.log('\n8. ไม่มี game มาก็ไม่ยัดของว่างลงไป');
{
  const r = readExport(real());
  ok(!('game' in r.state), 'ปล่อยให้แอปเติมค่าตั้งต้นเอง');
  const withGame = real();
  withGame.match.game = { name: 'ทายเพลง', unit: 'เพลง' };
  ok(readExport(withGame).state.game.name === 'ทายเพลง', 'ถ้ามีมาก็เก็บไว้');
}

console.log('\n9. สรุปให้คนอ่านก่อนกดยืนยัน');
{
  const text = describeExport(readExport(real()));
  ok(text.includes('6 คน'), `บอกจำนวนคน — "${text}"`);
  ok(text.includes('ทีมชาวบ้าน') && text.includes('ทีมศิลปิน'), 'บอกว่าทีมไหนพบทีมไหน');
  ok(text.includes('15'), 'บอกกติกา');
}

console.log('');
