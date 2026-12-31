/**
 * ธีมแตะได้แค่ในกระดาน
 *
 * THE BUG THIS GUARDS. หน้าแรกทั้งหน้ามีริบบิ้นทแยงพาดลงมาทับหัวเว็บและการ์ด
 * ทุกใบ แผงตั้งค่ากระดานก็โดนทับจนอ่านชื่อหัวข้อไม่ออก ทั้งที่ไม่มีใครสั่งให้
 * ธีมไปอยู่ตรงนั้น
 *
 * เหตุคือชื่อคลาสชนกัน `.look` เป็นตัวอย่างสีของธีมในหน้าแรก (LookChip) อยู่
 * ก่อนแล้ว แล้วผมเอาชื่อเดียวกันไปตั้งให้ผืนผ้าใบเต็มจอของกระดาน พอเขียน
 * `[data-theme='battle'] .look { position: fixed; inset: 0 }` มันจึงจับ
 * **ตัวอย่างสีทุกใบในหน้า** ด้วย เพราะ `<html>` ใส่ data-theme ไว้อยู่แล้ว
 * ตัวอย่างสี 22 ใบบนหน้าแรกกลายเป็นแผ่นคลุมเต็มจอพร้อมริบบิ้นกันหมด
 *
 * สองด่านที่กันไม่ให้เกิดอีก — ผืนผ้าใบเปลี่ยนชื่อเป็น `.board__look` ตาม
 * บล็อกของมัน และทุก selector ในชั้น looks ต้องเริ่มที่ `.board` เสมอ
 * ส่วนชีตต่าง ๆ ย้ายออกไปอยู่นอก `.board` แล้ว ธีมจึงเอื้อมไม่ถึง
 */
import { readFileSync, readdirSync } from 'node:fs';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};

const dir = new URL('../src/styles/looks/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.css'));
const read = (f) => readFileSync(new URL(f, dir), 'utf8');

/**
 * ตัด @keyframes ทั้งบล็อกออก รวมปีกกาซ้อนด้วย
 *
 * ขั้นของ keyframes เขียนว่า `0%` `47%` ซึ่งหน้าตาเหมือน selector ทุกอย่าง
 * ถ้าปล่อยไว้ ตัวตรวจข้างล่างจะหาว่าธีมเขียนกฎหลุดออกนอกกระดาน ทั้งที่
 * `0%` ไม่ได้จับอะไรเลยนอกบล็อกของมัน — @media ไม่ตัด เพราะกฎข้างในนั้น
 * จับของจริงและต้องหยั่งรากที่ .board เหมือนกฎอื่น
 */
function withoutKeyframes(css) {
  let out = '';
  let at = 0;
  for (;;) {
    const hit = css.indexOf('@keyframes', at);
    if (hit === -1) return out + css.slice(at);
    out += css.slice(at, hit);
    let i = css.indexOf('{', hit);
    if (i === -1) return out;
    let depth = 0;
    for (; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}' && (depth -= 1) === 0) break;
    }
    at = i + 1;
  }
}

/** ทุก selector ในไฟล์ โดยตัดคอมเมนต์และ at-rule ออกก่อน */
function selectorsOf(css) {
  const bare = withoutKeyframes(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  const out = [];
  for (const block of bare.split('{')) {
    const head = block.split('}').pop().trim();
    if (!head || head.startsWith('@')) continue;
    for (const one of head.split(',')) {
      const sel = one.trim();
      if (sel) out.push(sel);
    }
  }
  return out;
}

console.log('\nชั้น looks ออกนอกกระดานไม่ได้');

ok(files.length > 0, `มีไฟล์ธีมให้ตรวจ ${files.length} ไฟล์`);

for (const file of files) {
  const theme = file.replace(/\.css$/, '');
  const selectors = selectorsOf(read(file));
  // อารีน่าไม่มี selector เลย และนั่นถูกต้อง — หัวไฟล์อธิบายไว้
  if (!selectors.length) {
    ok(true, `${file} ไม่มีกฎเลย ปล่อยให้คอมโพเนนต์ตอบ`);
    continue;
  }

  const head = `[data-theme='${theme}']`;
  const stray = selectors.filter((s) => !s.startsWith(head));
  ok(!stray.length, `${file} ทุกกฎขึ้นต้นด้วย ${head} — ${stray[0] || 'ครบ'}`);

  // ต้องตามด้วย .board ตัวบล็อกเท่านั้น ไม่ใช่ .board__อะไรสักอย่างที่ลอยอยู่
  const loose = selectors.filter((s) => !new RegExp(`^${head.replace(/[[\]']/g, '\\$&')} \\.board(?![\\w-])`).test(s));
  ok(
    !loose.length,
    `${file} ทุกกฎหยั่งรากที่ .board — ${loose[0] || 'ครบ'}`,
  );
}

console.log('\nชื่อคลาสที่เคยชนกัน');

{
  const chip = readFileSync(new URL('../src/ui/portal/LookChip.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/ui/board/BoardPage.jsx', import.meta.url), 'utf8');
  ok(/class={`look look--/.test(chip), 'ตัวอย่างสีในหน้าแรกยังชื่อ .look ตามเดิม');
  ok(/class="board__look"/.test(page), 'ผืนผ้าใบของกระดานชื่อ .board__look');
  ok(!/class="look"/.test(page), 'กระดานไม่ใช้ชื่อ .look อีกแล้ว');
  for (const file of files) {
    ok(
      !/\.look(?![\w-])/.test(read(file).replace(/\/\*[\s\S]*?\*\//g, '')),
      `${file} ไม่แตะ .look ของหน้าแรก`,
    );
  }
}

console.log('\nชีตอยู่นอกกระดาน');

{
  const page = readFileSync(new URL('../src/ui/board/BoardPage.jsx', import.meta.url), 'utf8');
  const at = page.lastIndexOf('</div>');
  const after = page.slice(at);
  for (const tag of ['<Drawer', '<LogSheet', '<PlayerSheet']) {
    ok(after.includes(tag), `${tag} อยู่นอก .board — ธีมจึงเอื้อมไม่ถึง`);
  }
}

console.log('');
