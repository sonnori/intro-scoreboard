/**
 * รูปที่เก็บไว้ กับ url ที่บิลด์นี้เสิร์ฟจริง ไม่ใช่สิ่งเดียวกัน
 *
 * THE BUG THIS GUARDS. บนเว็บจริงไม่มีรูปใครขึ้นเลยสักคน ขึ้นเป็นตัวอักษรหมด
 * ทั้งที่บนเครื่อง dev เห็นรูปครบ
 *
 * เหตุคือ url ของรูปในโฟลเดอร์ photos/ ไม่เหมือนกันระหว่าง dev กับ build —
 * dev เสิร์ฟไฟล์ตรงที่มันวางอยู่ได้ url `/photos/ไนซ์.jpg` ส่วน build ทำสำเนา
 * ติดแฮชแล้วได้ `/assets/ไนซ์-BXLDhGm.jpg` ตัวเลือกรูปเขียน url ที่ถืออยู่ตอน
 * นั้นลง Firestore ตรง ๆ และคนตั้งกระดานบนเครื่อง dev แล้วไปเปิดจริงที่สตูดิโอ
 * จากเว็บที่ deploy แล้ว ทุกรูปจึงชี้ไปที่ `/photos/…` ซึ่งเว็บจริงไม่มี
 *
 * ร้ายกว่านั้นคือ hosting ตั้ง rewrite ทุก path ไปที่ index.html เบราว์เซอร์จึง
 * ได้ HTML กลับมาพร้อม **สถานะ 200** ไม่ใช่ 404 — ถอดรหัสเป็น JPEG ไม่ได้ จึง
 * ยิง error แล้วตกไปเป็นตัวอักษร ถ้า hosting ตอบ 404 ตรง ๆ คงเห็นกันตั้งนานแล้ว
 *
 * ที่เก็บตอนนี้คือ `stock:<ชื่อ>` ซึ่งไม่ขยับตามบิลด์ แล้วแปลงเป็น url ตอนวาด
 *
 * และมีอีกแบบที่เจอทีหลังบนกระดานจริง — คนตั้งกระดานจากเว็บที่ deploy แล้ว
 * สิ่งที่ถูกเก็บจึงเป็น `/assets/ไนซ์-BPL6UcEZ.jpg` คือ url ของ **บิลด์นั้น**
 * พอ deploy รอบใหม่แฮชเปลี่ยน ไฟล์เดิมก็หายไปทั้งที่รูปยังอยู่ แบบนี้ร้ายกว่า
 * `/photos/` เพราะมันดูเหมือน url ที่ถูกต้องและเคยใช้ได้จริงด้วย ชื่อยังอยู่
 * หน้าแฮช จึงกู้กลับมาได้ — ซึ่งเป็นเหตุผลทั้งหมดที่ตอนนี้เก็บเป็นชื่อ
 */
import { readFileSync } from 'node:fs';
import { REF, resolvePhoto, stockName, stockRef } from '../src/core/photoref.js';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const is = (got, want, m) => ok(Object.is(got, want), `${m} — ได้ ${JSON.stringify(got)}`);

// ชื่อไทยที่มีวรรณยุกต์กับช่องว่าง คือเคสจริงของกระดานนี้
const DEV = '/photos/%E0%B8%AD%E0%B8%94%E0%B8%B4%E0%B9%8A%E0%B8%9A%20UNCLE%20BEN.jpg';
const BUILT = '/assets/adib-BXLDhGm.jpg';
// url ที่กระดานจริงถืออยู่ตอนนี้ แฮชของบิลด์เก่าที่ไม่มีแล้ว
const STALE = '/assets/%E0%B8%AD%E0%B8%94%E0%B8%B4%E0%B9%8A%E0%B8%9A%20UNCLE%20BEN-qKlZXFPO.jpg';
const lookup = new Map([
  ['อดิ๊บ UNCLE BEN', BUILT],
  ['ก้อง', '/assets/kong-9xj2.jpg'],
  ['ชื่อ-ABCDEFGH', '/assets/odd-ZZZZZZZZ.jpg'],
]);

console.log('\nอ่านค่าที่เก็บไว้');

is(stockName(stockRef('ก้อง')), 'ก้อง', 'stock:<ชื่อ> คืนชื่อ');
is(stockName(DEV), 'อดิ๊บ UNCLE BEN', 'url แบบเก่าของ dev ก็อ่านชื่อออก ทั้งวรรณยุกต์และช่องว่าง');
is(stockName(''), '', 'ไม่มีรูปก็ไม่มีชื่อ');
is(stockName('data:image/jpeg;base64,AAAA'), '', 'รูปที่อัปโหลดเองไม่ใช่ของในโฟลเดอร์');
is(stockName('/photos/%E0%zz.jpg'), '', 'path ที่ encode เสียไม่พัง แค่ไม่ใช่ของเรา');
is(stockName(STALE), 'อดิ๊บ UNCLE BEN', 'url ของบิลด์เก่า ตัดแฮชแล้วเหลือชื่อ');
is(
  stockName('/photos/%E0%B8%8A%E0%B8%B7%E0%B9%88%E0%B8%AD-ABCDEFGH.jpg'),
  'ชื่อ-ABCDEFGH',
  'ชื่อที่ลงท้ายเหมือนแฮช แต่มาจาก /photos/ ห้ามตัดทิ้ง',
);

console.log('\nแปลงเป็น src ที่บิลด์นี้เสิร์ฟจริง');

is(resolvePhoto(stockRef('อดิ๊บ UNCLE BEN'), lookup), BUILT, 'ชื่อ → url ของบิลด์นี้');
is(resolvePhoto(DEV, lookup), BUILT, 'กระดานเก่าที่เก็บ url ของ dev ไว้ ก็ยังเห็นรูป');
is(resolvePhoto(STALE, lookup), BUILT, 'กระดานที่เก็บ url ของบิลด์เก่า ก็ยังเห็นรูป');
is(
  resolvePhoto('/photos/%E0%B8%8A%E0%B8%B7%E0%B9%88%E0%B8%AD-ABCDEFGH.jpg', lookup),
  '/assets/odd-ZZZZZZZZ.jpg',
  'ชื่อที่ลงท้ายเหมือนแฮชก็ยังหาเจอ',
);
is(resolvePhoto('', lookup), '', 'ไม่มีรูปก็คืนค่าว่าง');
{
  const data = 'data:image/jpeg;base64,AAAA';
  is(resolvePhoto(data, lookup), data, 'รูปที่อัปโหลดเองส่งผ่านไปตรง ๆ');
}
is(resolvePhoto(stockRef('คนที่ลบไฟล์ไปแล้ว'), lookup), '', 'ไฟล์หายไปแล้วคืนค่าว่าง ให้ตกไปเป็นตัวอักษร');
is(REF, 'stock:', 'คำนำหน้าคือ stock:');

console.log('\nไม่มีใครเก็บ url ลงกระดานอีก');

{
  const sheet = readFileSync(new URL('../src/ui/control/PlayerSheet.jsx', import.meta.url), 'utf8');
  ok(!/photo:\s*person\.url/.test(sheet), 'ตัวเลือกรูปไม่เก็บ person.url ลงผู้เล่น');
  ok(/photo:\s*stockRef\(/.test(sheet), 'เก็บเป็น stockRef(ชื่อ) แทน');

  const face = readFileSync(new URL('../src/ui/board/Face.jsx', import.meta.url), 'utf8');
  ok(/photoSrc\(photo\)/.test(face), 'Face แปลงค่าที่เก็บไว้เป็น src ก่อนใช้');
  ok(!/src={photo}/.test(face), 'Face ไม่เอาค่าที่เก็บไว้ไปใส่ src ตรง ๆ');
}

/*
 * อีกแบบหนึ่งของ "รูปหาย" ที่ไม่ได้อยู่ที่ url เลย
 *
 * รูปไม่ได้อยู่ในเอกสารกระดาน มันอยู่ใน subcollection แยก และ readBoard เป็น
 * คนเอามาประกบกลับ ทุกเครื่องที่เปิดกระดานนี้ค้างไว้ฟัง **เอกสาร** ใบนั้นอยู่
 * พอเอกสารขยับเมื่อไหร่มันจะอ่านกระดานใหม่ทั้งใบ ซึ่งแปลว่าอ่าน subcollection
 * ด้วย — เพราะงั้นเอกสารจะถูกเขียนออกไปบอกว่ามีใครอยู่บนกระดาน ก่อนที่รูปของ
 * คนนั้นจะถึงฐานข้อมูลไม่ได้
 *
 * เมื่อก่อนเป็นแบบนั้น เพิ่มคนเข้ากระดานแล้วเอกสารไปก่อน ตัวฟังตื่นตอนเซิร์ฟเวอร์
 * ตอบรับ อ่านกระดานใหม่ขณะที่รูปยังไม่ถูกเขียน ไม่เจอรูปของคนที่เพิ่งเพิ่ม เลยใส่
 * ตัวอักษรลงในวงแทน แล้วก็ค้างอยู่อย่างนั้น เพราะการเขียน subcollection ไม่ทำให้
 * snapshot ของเอกสารเด้ง จึงไม่มีอะไรมาแก้ให้ — รูปอยู่บนเซิร์ฟเวอร์ครบตลอดเวลา
 * ผิดแค่บนจอ จนกว่าจะรีโหลด
 *
 * ลำดับการเขียนสองอันนี้คือตัวแก้ทั้งหมด และมันอ่านจากโค้ดได้ตรง ๆ จึงดักไว้ตรงนี้
 * ส่วนการพิสูจน์ว่าวิ่งจริงอยู่ใน db.test.mjs ที่มี Firestore จริงให้ลอง
 */
console.log('\nรูปต้องถึงฐานข้อมูลก่อนเอกสารจะประกาศว่ามีคนนี้');

{
  const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const boards = strip(
    readFileSync(new URL('../src/data/boards.js', import.meta.url), 'utf8'),
  );

  const body = (name) => {
    const at = boards.indexOf(`export async function ${name}(`);
    return at === -1 ? '' : boards.slice(at, boards.indexOf('\n}', at));
  };

  const save = body('saveBoard');
  ok(save.includes('syncPhotos') && save.includes('setDoc'), 'saveBoard เขียนทั้งรูปและเอกสาร');
  ok(
    save.indexOf('syncPhotos') < save.indexOf('setDoc'),
    'และเขียนรูปก่อนเอกสารเสมอ เพราะเอกสารคือตัวประกาศ',
  );
  ok(
    /if \(p\.photo && p\.id\)/.test(save),
    'คนที่ไม่มี id ไม่ถูกเอาไปตั้งชื่อเอกสารรูป',
  );

  const create = body('createBoard');
  ok(create.includes('saveBoard('), 'createBoard สร้างผ่าน saveBoard จึงพารูปของพรีเซ็ตไปด้วย');
  ok(
    !/setDoc\(boardRef\(id\)/.test(create),
    'ไม่เขียนเอกสารเองตรง ๆ ซึ่งเคยทำให้กระดานจากพรีเซ็ตไม่มีรูปสักคน',
  );

  const imported = body('importBoard');
  ok(
    imported.includes('createBoard(') || imported.includes('saveBoard('),
    'นำเข้าก็ไปทางเดียวกัน',
  );
}

console.log('');
