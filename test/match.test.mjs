/**
 * The rules.
 *
 * These had NO unit test before this rewrite. Deuce, the cap, plain first-to-N
 * and match point were all derived by one function that nothing checked, on
 * the board that decides who won a taping. Every case below is a thing that
 * can go wrong on air.
 */
const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const is = (got, want, m) =>
  ok(Object.is(got, want), `${m} — ได้ ${JSON.stringify(got)}`);

const { evaluate, defaults, total, lead, makePlayer, hydrate } = await import(
  '../src/core/match.js'
);

/** A team match with the two sides on these scores. */
const teamAt = (a, b, rules = {}) => {
  const state = defaults();
  state.rules = { ...state.rules, ...rules };
  state.teams.a.players = [{ id: 'a1', name: 'ซ้าย', points: a }];
  state.teams.b.players = [{ id: 'b1', name: 'ขวา', points: b }];
  return state;
};

/** A solo match with everyone on these scores. */
const soloAt = (points, rules = {}) => {
  const state = defaults();
  state.mode = 'solo';
  state.rules = { ...state.rules, ...rules };
  state.solo.players = points.map((pts, i) => ({
    id: `p${i}`,
    name: `คน ${i}`,
    color: '#fff',
    points: pts,
  }));
  return state;
};

console.log('\nรวมแต้มของทีม');

{
  is(total({ players: [] }), 0, 'ทีมว่างได้ศูนย์');
  is(total({ players: [{ points: 3 }, { points: 4 }] }), 7, 'บวกทุกคนในทีม');
}

console.log('\nชนะแบบถึงเป้าเฉย ๆ (ไม่ต้องห่าง 2)');

{
  const r = { target: 15, deuce: false, cap: 0 };
  is(evaluate(teamAt(14, 9, r)).winner, null, 'ยังไม่ถึงเป้า ยังไม่มีใครชนะ');
  is(evaluate(teamAt(15, 14, r)).winner, 'a', 'ถึง 15 ชนะเลย แม้ห่างแต้มเดียว');
  is(evaluate(teamAt(15, 15, r)).winner, null, 'เท่ากันที่เป้าไม่มีใครชนะ');
  ok(evaluate(teamAt(14, 9, r)).matchPointA, 'อีกแต้มเดียวจบ = แต้มตัดสิน');
  ok(!evaluate(teamAt(13, 9, r)).matchPointA, 'ห่างเป้าสองแต้มยังไม่ใช่แต้มตัดสิน');
}

console.log('\nชนะแบบต้องห่าง 2 แต้ม (ดิวซ์)');

{
  const r = { target: 15, deuce: true, cap: 0 };
  is(evaluate(teamAt(15, 14, r)).winner, null, 'ถึง 15 แต่ห่างแต้มเดียว ยังไม่จบ');
  is(evaluate(teamAt(16, 14, r)).winner, 'a', 'ห่าง 2 แล้วจบ');
  is(evaluate(teamAt(22, 20, r)).winner, 'a', 'ดิวซ์ยาวไปก็ยังตัดสินด้วยกฎเดิม');
  ok(evaluate(teamAt(14, 14, r)).deuceActive, 'ทั้งคู่ถึง 14 คือเข้าดิวซ์แล้ว');
  ok(!evaluate(teamAt(14, 9, r)).deuceActive, 'ฝั่งเดียวถึง 14 ยังไม่ใช่ดิวซ์');
  ok(evaluate(teamAt(15, 14, r)).matchPointA, 'ที่ 15-14 อีกแต้มเดียวจบ');
  ok(!evaluate(teamAt(14, 14, r)).matchPointA, 'ที่ 14-14 อีกแต้มเดียวยังไม่จบ');
  ok(
    evaluate(teamAt(20, 20, r)).matchPointA === false &&
      evaluate(teamAt(21, 20, r)).matchPointA === true,
    'กลางดิวซ์ แต้มตัดสินมาเมื่อนำอยู่หนึ่งแต้ม',
  );
}

console.log('\nเพดานตัดดิวซ์');

{
  const r = { target: 15, deuce: true, cap: 21 };
  is(evaluate(teamAt(21, 20, r)).winner, 'a', 'ถึงเพดานแล้วชนะทันที ไม่ต้องห่าง 2');
  is(evaluate(teamAt(20, 20, r)).winner, null, 'ยังไม่ถึงเพดานก็ยังไม่จบ');
  ok(evaluate(teamAt(20, 20, r)).matchPointA, 'ที่ 20-20 ใต้เพดาน 21 เป็นแต้มตัดสินทั้งคู่');
  ok(evaluate(teamAt(20, 20, r)).matchPointB, 'และอีกฝั่งก็ด้วย');
}

console.log('\nโหมดนับไปเรื่อย ๆ');

{
  const r = { target: 15, deuce: true, cap: 0, track: true };
  const v = evaluate(teamAt(40, 2, r));
  is(v.winner, null, 'ไม่มีผู้ชนะ ต่อให้ห่างกันเท่าไหร่');
  is(v.matchPointA, false, 'ไม่มีแต้มตัดสิน');
  is(v.deuceActive, false, 'ไม่มีดิวซ์');
  is(v.played, 42, 'ยังนับจำนวนข้อที่เล่นไปถูก');
}

console.log('\nโหมดเดี่ยว');

{
  const r = { target: 10, deuce: false, cap: 0 };
  const v = evaluate(soloAt([7, 4, 4], r));
  is(v.ranked[0].points, 7, 'เรียงจากมากไปน้อย');
  is(v.leaderId, 'p0', 'คนนำคือคนที่แต้มสูงสุดคนเดียว');
  is(v.played, 15, 'จำนวนข้อคือผลรวมของทุกคน');

  const tie = evaluate(soloAt([7, 7, 2], r));
  is(tie.leaderId, null, 'เสมอกันที่หัวตาราง ไม่มีใครเป็นคนนำ');
  is(tie.winner, null, 'และยังไม่มีผู้ชนะ');

  const won = evaluate(soloAt([10, 4], r));
  is(won.winner, 'p0', 'ถึงเป้าก่อนเพื่อนคือชนะ');
  is(won.winnerName, 'คน 0', 'บอกชื่อผู้ชนะด้วย');

  const near = evaluate(soloAt([9, 9, 1], r));
  ok(near.matchPoints.has('p0') && near.matchPoints.has('p1'), 'สองคนที่อีกแต้มเดียวจบ ได้แต้มตัดสินทั้งคู่');
  ok(!near.matchPoints.has('p2'), 'คนที่ยังไม่ถึงไม่ได้');

  is(evaluate(soloAt([], r)).top, 0, 'ไม่มีใครเล่นเลยก็ไม่พัง');
  is(evaluate(soloAt([3], r)).leaderId, 'p0', 'คนเดียวก็เป็นคนนำได้');
}

console.log('\nดิวซ์ในโหมดเดี่ยว');

{
  const r = { target: 10, deuce: true, cap: 0 };
  is(evaluate(soloAt([10, 9, 2], r)).winner, null, 'ถึงเป้าแต่ห่างคนที่สองแค่แต้มเดียว ยังไม่จบ');
  is(evaluate(soloAt([11, 9, 2], r)).winner, 'p0', 'ห่าง 2 จากคนที่สองแล้วจบ');
  ok(evaluate(soloAt([9, 9], r)).deuceActive, 'สองคนบนสุดถึง 9 คือเข้าดิวซ์');
}

console.log('\nความนำ (เส้นไฟบนพื้นฉาก)');

{
  is(lead(evaluate(teamAt(0, 0))), 0, 'ยังไม่เริ่ม เส้นอยู่ตรงกลาง');
  is(lead(evaluate(teamAt(5, 5))), 0, 'เสมอกัน เส้นอยู่ตรงกลาง');
  is(lead(evaluate(teamAt(10, 0))), 1, 'ฝั่ง A กวาดหมด เส้นสุดทาง');
  is(lead(evaluate(teamAt(0, 10))), -1, 'ฝั่ง B กวาดหมด เส้นสุดอีกทาง');
  ok(Math.abs(lead(evaluate(teamAt(6, 4))) - 0.2) < 1e-9, '6-4 คือนำอยู่หนึ่งในห้า');
  is(lead(evaluate(soloAt([0, 0]))), 0, 'โหมดเดี่ยวที่ยังไม่เริ่มก็อยู่ตรงกลาง');
  is(lead(evaluate(soloAt([4]))), 0, 'คนเดียวไม่มีใครให้นำ');
}

console.log('\nผู้เล่นใหม่');

{
  const p = makePlayer('ก้อง');
  is(p.name, 'ก้อง', 'ได้ชื่อที่ใส่ไป');
  is(p.points, 0, 'เริ่มที่ศูนย์');
  is(p.photo, '', 'ยังไม่มีรูป');
  ok(/^p[a-z0-9]+$/.test(p.id), 'ได้ id ที่ใช้ได้');
  ok(makePlayer('ก').id !== makePlayer('ก').id, 'สองคนชื่อเดียวกันได้คนละ id');
}

console.log('\nเติมค่าที่กระดานเก่าไม่มี');

{
  is(hydrate(null).mode, 'team', 'ไม่มีข้อมูลเลยได้ค่าตั้งต้น');
  is(hydrate({ mode: 'อะไรไม่รู้' }).mode, 'team', 'โหมดที่อ่านไม่ออกตกกลับเป็นทีม');
  is(hydrate({ mode: 'solo' }).mode, 'solo', 'โหมดเดี่ยวอยู่ครบ');
  is(hydrate({}).game.name, 'ทายอินโทร', 'กระดานเก่าที่ยังไม่มีเกม ถือว่าเป็นทายอินโทร');
  is(hydrate({ game: { name: 'ใบ้คำ' } }).game.unit, 'แต้ม', 'เกมที่บอกแค่ชื่อ ได้หน่วยตั้งต้น');
  ok(hydrate({ solo: { players: [{ id: 'x', name: 'ก' }] } }).solo.players[0].color, 'คนในโหมดเดี่ยวที่ยังไม่มีสี ได้สีตามตำแหน่ง');
}

console.log('');
