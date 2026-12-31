/**
 * ที่กระดานขยับ และที่มันต้องไม่ขยับ
 *
 * สองเรื่องที่พังเงียบได้ทั้งคู่
 *
 * หนึ่ง — ป้ายพลิกต้องพลิกเฉพาะหลักที่เปลี่ยนจริง คะแนนงอกทางซ้าย ถ้าเทียบ
 * จากซ้าย 9 → 10 จะดูเหมือนเปลี่ยนทุกหลัก แล้วทั้งแผงจะพลิกพร้อมกันทั้งที่
 * ของจริงพลิกแค่สองใบ เทียบจากขวาถึงจะตรงกับกระดานจริง
 *
 * สอง — เอฟเฟกต์ฉลองใช้ three.js ซึ่งหนัก 474 kB กระดานสกอร์แบทเทิลไม่ใช้
 * มันเลยสักไบต์จนกว่าจะมีคนชนะ ถ้าวันไหนมีใครเผลอเขียน import ตรง ๆ ที่หัว
 * ไฟล์ three.js จะเข้าไปอยู่ในบันเดิลหลักทันที กระดานทุกใบจะโหลดช้าลงโดยที่
 * หน้าตายังเหมือนเดิมเป๊ะ ไม่มีใครเห็น จนกว่าจะมีคนเปิดจากเน็ตมือถือในสตูดิโอ
 */
import { readFileSync, readdirSync } from 'node:fs';
import { turnedCells } from '../src/core/figures.js';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const cells = (before, after) => [...turnedCells(before, after)].sort((x, y) => x - y);
const is = (got, want, m) =>
  ok(JSON.stringify(got) === JSON.stringify(want), `${m} — ได้ ${JSON.stringify(got)}`);

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

console.log('\nหลักไหนพลิก');

is(cells('0', '0'), [], 'ไม่เปลี่ยนก็ไม่พลิก');
is(cells('0', '1'), [0], 'หลักเดียวเปลี่ยน พลิกใบเดียว');
is(cells('9', '10'), [0, 1], '9 → 10 พลิกทั้งหลักสิบที่เพิ่งมี และหลักหน่วยที่หมุนกลับเป็น 0');
is(cells('10', '11'), [1], '10 → 11 พลิกแค่หลักหน่วย หลักสิบอยู่เฉย ๆ');
is(cells('19', '20'), [0, 1], '19 → 20 พลิกทั้งสองใบ');
is(cells('10', '9'), [0], '10 → 9 เหลือใบเดียวและใบนั้นเปลี่ยน');
is(cells('100', '99'), [0, 1], '100 → 99 เทียบจากขวา จึงพลิกเท่าที่เปลี่ยนจริง');
is(cells('', '1'), [0], 'จากว่างเปล่าก็พลิก');

console.log('\nthree.js ยังไม่โหลดจนกว่าจะมีคนชนะ');

{
  const page = src('ui/board/Celebrate.jsx');
  ok(
    /import\(\s*['"]\.\.\/\.\.\/stage\/confetti\.js['"]\s*\)/.test(page),
    'Celebrate เรียก confetti แบบ dynamic import',
  );
  ok(
    !/^import .*stage\/confetti/m.test(page),
    'Celebrate ไม่ได้ import confetti ไว้ที่หัวไฟล์',
  );
  // ไล่ทั้ง src/ จริง ๆ ไม่ใช่เช็กไฟล์ที่นึกออก — ไฟล์ที่ลืมคือไฟล์ที่พัง
  const root = new URL('../src/', import.meta.url);
  const holders = [];
  const walk = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const at = new URL(`${item.name}${item.isDirectory() ? '/' : ''}`, dir);
      if (item.isDirectory()) walk(at);
      else if (/\.(js|jsx)$/.test(item.name) && /from 'three/.test(readFileSync(at, 'utf8'))) {
        holders.push(at.pathname.slice(root.pathname.length));
      }
    }
  };
  walk(root);
  holders.sort();
  is(
    holders,
    ['stage/arena.js', 'stage/confetti.js'],
    'มีแค่ฉาก 3 มิติกับเอฟเฟกต์ฉลองที่ import three ได้ ทั้งคู่โหลดแบบ dynamic',
  );
}

console.log('\nกระดาษที่ปลิวต้องไม่กินการกด');

{
  const css = readFileSync(new URL('../src/ui/board/Celebrate.css', import.meta.url), 'utf8');
  ok(/pointer-events:\s*none/.test(css), 'ผืนผ้าใบฉลองไม่รับ pointer — ไม่งั้นกดให้คะแนนไม่ได้ตอนเพิ่งจบแมตช์');
  ok(/position:\s*fixed/.test(css), 'คลุมทั้งจอ');
}

console.log('');
