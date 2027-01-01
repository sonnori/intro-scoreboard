/**
 * กดค้างให้แต้ม — การกดที่ต้องกดค้าง
 *
 * ที่มา: บนจอสัมผัส การให้แต้มคือเอานิ้วจิ้มหน้าคน ซึ่งแปลว่าแขนเสื้อ นิ้วที่
 * ปัดผ่าน หรือมือที่ไปยันขอบจอ ก็ให้แต้มได้เหมือนกัน ถ้าบังคับให้กดค้าง
 * อุบัติเหตุแบบนั้นก็เกิดไม่ได้อีก แต่มันมีราคา — คนกดต้องกดตามจังหวะรายการ
 * ทุกมิลลิวินาทีที่เพิ่มคือเวลาที่กระดานดูเหมือนค้าง เลยไม่มีตัวเลขที่ถูกสำหรับ
 * ทุกห้อง ห้องเป็นคนเลือกเอง
 *
 * สามอย่างที่ไฟล์นี้เฝ้า และทั้งสามพังแบบเงียบ ๆ ได้หมด
 *
 * หนึ่ง — ค่าที่อ่านจากเครื่องต้องถูกกรอง กระดานที่อ่านเจอ 5000 แล้วเชื่อเลย
 * คือกระดานที่ต้องกดค้างห้าวินาทีโดยไม่มีใครเลือก
 *
 * สอง — กดครบแล้วต้องได้แต้มเดียว ไม่ใช่สอง ตอนเปิดกดค้าง แต้มออกตอน
 * ครบเวลา ซึ่งเกิดก่อนนิ้วยกขึ้น ถ้า onClick ยังทำงานอยู่ด้วยก็ได้สองแต้ม
 * ต่อการกดหนึ่งครั้ง และไม่มีอะไรบนจอบอกเลยว่าเกิดอะไรขึ้น
 *
 * สาม — คีย์ที่กดค้างไว้มันรัวเอง ถ้าไม่ตัด e.repeat ทิ้ง การกดค้างจะถูก
 * เริ่มใหม่วินาทีละสี่สิบครั้ง วงแหวนจะไม่มีวันปิด และแต้มจะไม่มีวันออก
 *
 * สี่ — และอันนี้คือตัวที่หลุดมาจริง ๆ ตอนลองบนเบราว์เซอร์ useHotkeys ผูก
 * listener ครั้งเดียวแล้วถือไว้ ค่าอะไรที่ปิดทับไว้ตอนนั้นก็เห็นค่านั้นตลอด
 * ถ้าเอาเลขวินาทีส่งเข้าไปจากตรงนั้น คีย์จะอ่านค่าที่กระดานเปิดมา ซึ่งคือปิด
 * หน้าจิ้มกดค้างถูกต้องทุกอย่าง แต่คีย์ยังให้แต้มทันที และไม่มีอะไรบนจอบอก
 * เลยสักอย่าง
 */
import { readFileSync } from 'node:fs';
import { DEFAULT_HOLD, HOLDS, holdLabel, holdMs, nextHold } from '../src/core/hold.js';
import { applyPlay, blankPlay, extractPlay } from '../src/core/play.js';
import { defaults, hydrate } from '../src/core/match.js';
import { POP_MS, cancelHold, holding, holdSlot } from '../src/state/holding.js';
import { match } from '../src/state/board.js';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const is = (got, want, m) => ok(Object.is(got, want), `${m} — ได้ ${JSON.stringify(got)}`);

/** อ่านซอร์สโดยตัดคอมเมนต์ทิ้ง ไฟล์ในรีโปนี้อธิบายตัวเองยาว และคำอธิบาย
    ก็พูดถึงสิ่งที่กำลังเฝ้าอยู่ตรง ๆ */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

console.log('\nค่าที่เลือกได้ และค่าที่ต้องไม่เชื่อ');

{
  ok(HOLDS.includes(0), 'ปิดได้ — 0 อยู่ในรายการ');
  is(DEFAULT_HOLD, 0, 'ค่าตั้งต้นคือปิด กระดานที่อยู่ ๆ ไม่ตอบสนองการแตะคือกระดานที่ดูเหมือนพัง');
  ok(
    HOLDS.every((ms) => Number.isInteger(ms) && ms >= 0 && ms <= 5000),
    'ทุกค่าเป็นจำนวนเต็มมิลลิวินาทีที่ไม่ติดลบและไม่เกินห้าวินาที',
  );
  ok(
    HOLDS.every((ms, i) => i === 0 || ms > HOLDS[i - 1]),
    'เรียงจากน้อยไปมาก ชิปที่วนแล้วกระโดดไปมาจะอ่านไม่ออก',
  );

  for (const ms of HOLDS) is(holdMs(ms), ms, `${ms} เป็นค่าที่เลือกได้ ผ่านเข้ามาได้`);

  // ค่าที่ไม่รู้จักตกกลับไปที่ปิด ไม่ใช่ค่าที่ใกล้ที่สุด — เครื่องที่เก็บเลขที่
  // รุ่นนี้ไม่มีคือเครื่องที่สำเนาถูกเขียนด้วยแอปคนละรุ่น การเดาว่าเขาหมายถึง
  // อะไรคือทางที่ทำให้กระดานต้องกดค้างสองวินาทีโดยไม่มีใครสั่ง
  is(holdMs(700), 0, '700 ไม่ใช่ค่าที่เลือกได้ ตกกลับไปที่ปิด ไม่ใช่ปัดไป 500');
  is(holdMs(5000), 0, 'ค่าที่ยาวเกินไปก็ตกกลับไปที่ปิด');
  is(holdMs(-1), 0, 'ค่าติดลบก็เหมือนกัน');
  is(holdMs('500'), 500, 'ตัวเลขที่มาเป็นสตริงจาก localStorage ยังใช้ได้');
  is(holdMs(undefined), 0, 'ไม่มีค่าเลยคือปิด');
  is(holdMs(null), 0, 'null คือปิด');
  is(holdMs('ไม่ใช่ตัวเลข'), 0, 'ข้อความมั่ว ๆ คือปิด');
  is(holdMs(NaN), 0, 'NaN คือปิด');
}

console.log('\nป้ายบนชิป');

{
  is(holdLabel(0), 'ปิด', 'ศูนย์อ่านว่าปิด ไม่ใช่ 0 วิ');
  is(holdLabel(500), '0.5 วิ', 'ครึ่งวินาทีมีจุดทศนิยม');
  is(holdLabel(1000), '1 วิ', 'หนึ่งวินาทีไม่มี .0 ห้อยท้าย');
  is(holdLabel(2000), '2 วิ', 'สองวินาทีก็เหมือนกัน');
  is(holdLabel(9999), 'ปิด', 'ค่าที่ไม่รู้จักอ่านว่าปิด ตรงกับที่ holdMs ตัดสิน');
}

console.log('\nชิปที่วนครบแล้วกลับมาที่เดิม');

{
  let at = 0;
  const seen = [at];
  for (let i = 0; i < HOLDS.length - 1; i++) {
    at = nextHold(at);
    seen.push(at);
  }
  is(seen.join(','), HOLDS.join(','), 'กดไปเรื่อย ๆ เจอครบทุกค่า ตามลำดับ');
  is(nextHold(at), 0, 'ค่าสุดท้ายวนกลับมาที่ปิด ไม่ค้างอยู่ที่ค่ายาวสุด');
  is(nextHold(9999), HOLDS[1], 'ค่าที่ไม่รู้จักถือเป็นปิด กดแล้วไปค่าถัดจากปิด');
}

console.log('\nค่านี้อยู่ในเครื่อง ไม่ขึ้นเซิร์ฟเวอร์');

{
  is(blankPlay().hold, DEFAULT_HOLD, 'เครื่องที่ยังไม่เคยเล่นกระดานนี้เริ่มที่ค่าตั้งต้น');
  is(defaults().hold, DEFAULT_HOLD, 'กระดานเปล่าก็เริ่มที่ค่าเดียวกัน');

  // ไป–กลับครบรอบ: สถานะที่กำลังเล่น → สิ่งที่เก็บลงเครื่อง → สถานะอีกครั้ง
  const play = extractPlay({ ...defaults(), hold: 1000 }, blankPlay());
  is(play.hold, 1000, 'สิ่งที่เก็บลงเครื่องพกค่านี้ไปด้วย');
  is(applyPlay(defaults(), play).hold, 1000, 'เปิดกระดานใหม่แล้วได้ค่าเดิมกลับมา');

  is(
    applyPlay(defaults(), { ...blankPlay(), hold: 4321 }).hold,
    0,
    'สำเนาที่เก็บเลขที่รุ่นนี้ไม่มี ตกกลับไปที่ปิด ไม่ใช่กดค้างสี่วินาที',
  );
  is(
    extractPlay({ ...defaults(), hold: 4321 }, blankPlay()).hold,
    0,
    'ขาเขียนก็กรองเหมือนกัน ของเสียไม่ควรถูกเก็บลงไปตั้งแต่แรก',
  );
  is(hydrate({ hold: 2000 }).hold, 2000, 'hydrate รับค่าที่ใช้ได้');
  is(hydrate({ hold: 'ห้าวิ' }).hold, 0, 'hydrate กรองค่าเสียทิ้ง');

  // ถ้าวันไหนมันหลุดขึ้นเซิร์ฟเวอร์ เครื่องหนึ่งจะไปบังคับจังหวะมือของอีกเครื่อง
  const boards = code(src('data/boards.js'));
  const stored = boards.slice(boards.indexOf('function forStorage'), boards.indexOf('function summarise'));
  ok(stored.length > 0, 'หาตัวที่ประกอบเอกสารสำหรับเซิร์ฟเวอร์เจอ');
  ok(!/\bhold\b/.test(stored), 'เอกสารที่ส่งขึ้นเซิร์ฟเวอร์ไม่มีค่านี้ติดไปด้วย');
}

console.log('\nกดครบหนึ่งครั้ง ต้องได้หนึ่งแต้ม');

{
  const card = code(src('ui/board/PlayerCard.jsx'));

  // ตอนเปิดกดค้าง แต้มออกตอนครบเวลา ซึ่งเกิดก่อนนิ้วยกขึ้น onClick ที่ตาม
  // มาทีหลังจึงต้องไม่ให้แต้มซ้ำ
  ok(
    /if \(hold && e\.detail > 0\) return;/.test(card),
    'คลิกจากนิ้วหรือเมาส์ถูกปล่อยผ่านตอนเปิดกดค้าง ไม่งั้นกดทีเดียวได้สองแต้ม',
  );
  ok(
    /e\.detail > 0/.test(card),
    'แยกด้วย detail — คีย์บอร์ดกด Enter บนปุ่มได้ detail 0 ยังให้แต้มได้ตามเดิม',
  );
  ok(/onHoldStart\(\)/.test(card), 'pointerdown เป็นคนเริ่มจับเวลา');
  ok(/if \(!hold\) return;/.test(card), 'ปิดอยู่ก็ไม่เริ่มจับเวลา กลับไปเป็นแตะทีเดียวเหมือนเดิม');

  // ปล่อยก่อนครบ หรือเลื่อนนิ้วจนกลายเป็นลาก ต้องไม่ได้แต้ม
  ok(/cancelHold\(\)/.test(card), 'ปล่อยแล้วยกเลิก');
  ok(/SLOP/.test(card), 'เลื่อนเกินระยะแล้วยกเลิก — ลากการ์ดไปสลับที่ต้องไม่แถมแต้ม');

  // จับการกดบน window ไม่ใช่ setPointerCapture — ดู useReorder.js
  ok(
    !/setPointerCapture/.test(card),
    'ไม่จับ pointer ไว้กับปุ่ม ไม่งั้นคลิกจะไปลงที่อื่นและแตะแล้วไม่ได้แต้มเหมือนบั๊กเดิม',
  );

  const slop = Number(src('ui/board/PlayerCard.jsx').match(/const SLOP = (\d+)/)?.[1]);
  const drag = Number(code(src('ui/board/useReorder.js')).match(/Math\.abs\(dx\) < (\d+)/)?.[1]);
  is(slop, drag, 'ระยะที่ถือว่าเริ่มลาก ต้องเท่ากันทั้งสองไฟล์');
}

console.log('\nคีย์ที่กดค้างไว้ ต้องนับเป็นการกดครั้งเดียว');

{
  const keys = code(src('ui/board/useHotkeys.js'));

  ok(/if \(e\.repeat\) return undefined;/.test(keys), 'ตัดการรัวของคีย์ทิ้ง ไม่งั้นวงแหวนไม่มีวันปิด');
  ok(/handlers\.holdSlot\?\./.test(keys), 'คีย์เริ่มการกดค้างผ่านทางเดียวกับการจิ้มหน้าคน');
  ok(/keyup/.test(keys), 'ปล่อยคีย์แล้วยกเลิก');
  ok(/blur/.test(keys), 'สลับหน้าต่างทั้งที่ยังกดค้างอยู่ ก็ต้องยกเลิก ไม่ใช่แอบให้แต้มทีหลัง');
  ok(
    /if \(e\.shiftKey\) return handlers\.award\?\.\(roster, at, -1\);/.test(keys),
    'หักแต้มยังทันที — shift เป็นท่าที่ตั้งใจอยู่แล้ว',
  );

  // ถ้าวันหนึ่ง holdSlot หายไป คีย์จะกลับไปให้แต้มทันทีโดยที่หน้าจิ้มยังกดค้าง
  // อยู่ ซึ่งคือสภาพที่ memory เตือนไว้ว่า "ลองให้ครบทุกทางเข้า"
  const order = keys.indexOf('holdSlot') < keys.indexOf('return handlers.award?.(roster, at, 1)');
  ok(order, 'ลองกดค้างก่อน แล้วค่อยตกมาที่ให้แต้มทันที');
}

console.log('\nวงแหวนต้องกวาดจริง ไม่ใช่กระโดด');

{
  const css = readFileSync(new URL('../src/ui/board/PlayerCard.css', import.meta.url), 'utf8');

  // custom property ธรรมดาเคลื่อนไหวไม่ได้ มันจะกระโดดจาก 0 เป็น 1
  ok(/@property --p/.test(css), 'จดทะเบียน --p ไว้ ไม่งั้นวงแหวนจะเต็มทันทีโดยไม่กวาด');
  ok(/syntax:\s*'<number>'/.test(css), 'จดเป็นตัวเลข');
  ok(/conic-gradient\(/.test(css), 'กวาดด้วย conic-gradient');
  ok(/mask: radial-gradient\(/.test(css), 'เจาะกลางให้เป็นวงแหวน');
  // วงแหวนอยู่นอกหน้าคน ไม่ได้ทับเส้นขอบเดิม — เวอร์ชันแรกทับ แล้วสัญญาณ
  // ทั้งหมดกลายเป็น "เส้น 3px เปลี่ยนสี" ซึ่งมองจากไกลแทบไม่เห็น
  ok(/--arc-gap:/.test(css) && /--arc-w:/.test(css), 'วงแหวนมีระยะห่างและความหนาของตัวเอง');
  ok(
    /inset: calc\(-1 \* \(var\(--arc-gap\) \+ var\(--arc-w\)\)\)/.test(css),
    'ขยายออกไปนอกหน้าคน ไม่ได้ทับเส้นขอบรูป',
  );
  ok(
    /\.pcard__arc\.is-filling \{[^}]*background-color: color-mix/.test(css),
    'มีรางจาง ๆ ให้เห็นว่าเหลืออีกเท่าไหร่ ไม่ใช่เส้นโค้งที่งอกมาเฉย ๆ',
  );
  ok(/transition-duration: var\(--hold/.test(css), 'เวลากวาดมาจากค่าที่เลือก ไม่ใช่เลขตายตัว');
  ok(/\.pcard__arc\.is-done \{[^}]*transition: none/.test(css), 'ได้แต้มแล้ววงแหวนหายทันที ไม่หดถอยหลังเหมือนโดนยึดแต้มคืน');
  ok(/prefers-reduced-motion/.test(css), 'เคารพการปิดแอนิเมชัน');

  // แต่การกวาดต้องอยู่ ไม่ใช่ถูกปิดไปด้วย มันคือสิ่งเดียวที่บอกว่าเหลืออีกนานแค่ไหน
  const reduced = css.slice(css.indexOf('prefers-reduced-motion'));
  ok(
    !/--p:/.test(reduced.slice(0, reduced.indexOf('}\n  }') + 5)),
    'ปิดแค่การเด้ง ไม่ปิดการกวาด — ไม่งั้นกระดานจะเงียบไปสองวินาทีโดยไม่บอกอะไรเลย',
  );

  const popped = Number(css.match(/\.pcard\.is-scored[^}]*animation: pcard-pop (\d+)ms/)?.[1]);
  is(popped, POP_MS, 'เวลาเด้งใน CSS ตรงกับ POP_MS ที่ JS ใช้ล้างสถานะ');
}

console.log('\nชิปอยู่บนแถบ ไม่ได้อยู่หลังรหัสทีมงาน');

{
  const rail = code(src('ui/board/Rail.jsx'));
  const drawer = code(src('ui/control/Drawer.jsx'));

  ok(/holdLabel\(state\.hold\)/.test(rail), 'แถบบนกระดานเป็นคนแสดงค่านี้');
  ok(/onHold/.test(rail), 'กดแล้วเปลี่ยนค่าได้จากตรงนั้นเลย');
  ok(
    !/\bhold\b/.test(drawer),
    'ไม่ได้อยู่ในลิ้นชักตั้งค่า — ของในนั้นขึ้นเซิร์ฟเวอร์และต้องใช้รหัส ค่านี้ไม่ใช่ทั้งสองอย่าง',
  );

  const page = code(src('ui/board/BoardPage.jsx'));
  ok(/if \(sheet \|\| editing\) cancelHold\(\);/.test(page), 'เปิดแผ่นทับกระดานแล้วยกเลิกการกดค้างที่ค้างอยู่');
  // ส่งฟังก์ชันไปตรง ๆ ไม่ห่อด้วย arrow ที่อ่าน state — ดูข้อสี่ที่หัวไฟล์
  ok(/^\s*holdSlot,\s*$/m.test(page), 'ส่ง holdSlot ไปทั้งตัว ไม่ห่อด้วยฟังก์ชันที่ปิดทับค่าตอนนั้นไว้');
  ok(/scores: true/.test(page.slice(page.indexOf('onHold'))), 'บันทึกลงเครื่อง ไม่ใช่ยิงขึ้นเซิร์ฟเวอร์');
}

console.log('');
console.log('\nคีย์ต้องอ่านค่าที่ตั้งไว้ ณ ตอนนั้น ไม่ใช่ตอนเปิดกระดาน');

{
  const board = (hold) => ({
    ...defaults(),
    hold,
    teams: {
      a: { name: 'ก', color: '#000', players: [{ id: 'p1', name: 'หนึ่ง' }] },
      b: { name: 'ข', color: '#111', players: [] },
    },
  });

  // กระดานเปิดมาโดยยังปิดอยู่ คีย์ต้องให้แต้มทันทีเหมือนเดิม
  match.value = board(0);
  is(holdSlot('a', 0), false, 'ปิดอยู่ — ไม่เริ่มกดค้าง คีย์ตกไปให้แต้มทันที');
  cancelHold();

  // แล้วคนคุมกดชิปบนแถบ ระหว่างที่ listener ตัวเดิมยังผูกอยู่
  match.value = board(2000);
  is(holdSlot('a', 0), true, 'เปลี่ยนค่าระหว่างทางแล้ว คีย์เห็นค่าใหม่ทันที');
  is(holding.value?.ms, 2000, 'และจับเวลาด้วยค่าที่เพิ่งเลือก');
  is(holding.value?.id, 'p1', 'ลงที่คนที่นั่งช่องนั้น');
  cancelHold();
  is(holding.value, null, 'ปล่อยแล้วไม่เหลืออะไรค้าง');

  // กลับไปปิด ก็ต้องกลับไปให้แต้มทันที ไม่ใช่ค้างอยู่ที่ค่าที่เคยเลือก
  match.value = board(0);
  is(holdSlot('a', 0), false, 'ปิดกลับ คีย์ก็กลับไปทันทีทันใด');
  is(holdSlot('a', 9), false, 'ช่องที่ไม่มีคนนั่งก็ไม่เริ่ม');
  cancelHold();
  match.value = null;
}

console.log('');
