/**
 * นิ้วเดียว สองความหมาย: แตะคือ +1 ลากคือสลับที่
 *
 * THE BUG THIS GUARDS. หน้ากระดานกดให้คะแนนไม่ได้เลย กดรูปแล้วเงียบ ไม่มี
 * error ไม่มี toast คะแนนไม่ขยับ ส่วนคีย์ลัดกับปุ่มลบทำงานปกติ
 *
 * เหตุคือ useReorder เรียก setPointerCapture ตั้งแต่ pointerdown เพื่อให้ลาก
 * ออกนอกแถวแล้วยังได้ pointermove ต่อ แต่เบราว์เซอร์ลาก `click` ไปด้วย —
 * เมื่อมี pointer capture อยู่ click จะยิงที่ "ตัวที่จับ pointer ไว้" ไม่ใช่
 * ตัวที่นิ้วอยู่บน ทั้งที่แตะเฉย ๆ ไม่ได้ลากไปไหน ดังนั้น click จึงไปลงที่
 * .roster ทุกครั้ง ปุ่ม .pcard__hit ไม่เคยได้ onClick ของตัวเอง
 *
 * ทางแก้: จับ pointer ตอน move ที่ข้าม 6px แล้วเท่านั้น คือตอนที่รู้แล้วว่า
 * นี่คือการลากจริง แตะเฉย ๆ จึงไม่มีใครจับ click ลงที่หน้าคนตามเดิม และการ
 * ลากก็ยังทำให้ click ไปลงที่แถว คือไม่แถมคะแนนให้ตอนวางการ์ด
 *
 * ทำไมเทสนี้อ่าน source ไม่ใช่รัน DOM: jsdom ไม่ได้ทำ click retargeting ตาม
 * pointer capture เทสที่รันบน DOM ปลอมจึง "ผ่าน" ทั้งที่ของจริงพัง มีแต่
 * เบราว์เซอร์จริงที่จับบั๊กนี้ได้ เทสนี้จึงล็อกรูปของโค้ดไว้แทน
 */
import { readFileSync } from 'node:fs';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const reorder = src('../src/ui/board/useReorder.js');
const card = src('../src/ui/board/PlayerCard.jsx');

/** ตัวฟังก์ชันชื่อนี้ ตั้งแต่ { จนถึง } ที่ปิดมัน */
function bodyOf(code, name) {
  const at = code.indexOf(`function ${name}(`);
  if (at === -1) return null;
  const open = code.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}' && --depth === 0) return code.slice(open, i + 1);
  }
  return null;
}

console.log('\nแตะเพื่อให้คะแนน');

{
  // ตั้งแต่ชื่อคลาสไปจนปิดปุ่ม — จับทั้งแท็กไม่ได้ด้วย regex เพราะลูกศร => ใน
  // onClick มี > อยู่ในตัว
  const at = card.indexOf('class="pcard__hit"');
  const hit = at === -1 ? '' : card.slice(at, card.indexOf('</button>', at));
  ok(/onClick=/.test(hit), 'ปุ่มหน้าคนให้คะแนนด้วย onClick');
  ok(/onPointerDown=/.test(hit), 'ปุ่มเดียวกันนี้เป็นที่จับลากด้วย');
  // สองบรรทัดบนคือเหตุผลทั้งหมดของบล็อกถัดไป ถ้าวันหนึ่งแยกสองหน้าที่นี้ออก
  // จากกัน ให้กลับไปอ่านหัวไฟล์ก่อนจะแก้เทส
}

{
  const start = bodyOf(reorder, 'start');
  const move = bodyOf(reorder, 'move');
  const end = bodyOf(reorder, 'end');
  ok(Boolean(start && move && end), 'อ่าน start/move/end ของ useReorder ได้ครบ');

  ok(
    !/setPointerCapture/.test(start),
    'start ไม่จับ pointer — ถ้าจับ click จะไปลงที่แถว แล้วแตะหน้าคนจะไม่ได้คะแนน',
  );
  ok(/setPointerCapture/.test(move), 'move จับ pointer ไว้ เพื่อให้ลากออกนอกแถวแล้วยังตามต่อได้');
  ok(
    !/setPointerCapture/.test(move.slice(move.indexOf('const over'))),
    'จับก่อนคำนวณช่องปลายทาง ไม่ใช่ทุกครั้งที่ขยับ',
  );

  // ต้องอยู่หลังด่าน 6px เท่านั้น: ก่อนถึงด่านยังนับเป็นการแตะอยู่
  const gate = move.indexOf('g.moved = true');
  ok(gate !== -1 && move.indexOf('setPointerCapture') > gate, 'จับหลังข้ามด่าน 6px แล้วเท่านั้น');

  ok(
    /hasPointerCapture/.test(end),
    'end ถามก่อนปล่อย เพราะการแตะเฉย ๆ ไม่เคยจับ จะปล่อยสิ่งที่ไม่ได้ถืออยู่ไม่ได้',
  );
}

console.log('');
