/**
 * The three lines index.html runs before the first pixel.
 *
 * THE BUG THIS GUARDS. A สกอร์แบทเทิล board used to open with a flash of
 * black, because the theme is a property of the board — it lives on the
 * network — and nothing decided what to paint until the module graph had
 * booted, several frames after the browser had already painted the dark
 * defaults.
 *
 * The fix is an inline script that reads the cached board and sets data-theme
 * before anything else happens. An inline script cannot import, and importing
 * is the thing it exists to beat, so it holds its own copies of three facts
 * that live in modules: the default theme, the mirror's key, and what a board
 * URL looks like.
 *
 * Those copies cannot be removed. They CAN be held to the originals, and that
 * is what this file does. If any assertion here fails, the page will paint the
 * wrong colour on first load and nobody will notice until a taping.
 */
import { readFileSync } from 'node:fs';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const is = (got, want, m) => ok(Object.is(got, want), `${m} — ได้ ${JSON.stringify(got)}`);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sessionSrc = readFileSync(new URL('../src/data/session.js', import.meta.url), 'utf8');
const { DEFAULT_THEME, themeById } = await import('../src/core/themes.js');

console.log('\nสคริปต์ที่รันก่อนวาดครั้งแรก');

{
  ok(/<script>[\s\S]*BOOT_THEME[\s\S]*<\/script>/.test(html), 'มีสคริปต์ตัดสินธีมอยู่ใน <head>');
  ok(
    html.indexOf('BOOT_THEME') < html.indexOf('</head>'),
    'สคริปต์อยู่ก่อน </head> คือก่อนเบราว์เซอร์วาด',
  );
  ok(!/<script[^>]+src=[^>]*>[\s\S]*BOOT_THEME/.test(html), 'เป็นสคริปต์ฝังในหน้า ไม่ใช่ไฟล์แยกที่ต้องรอโหลด');
}

console.log('\nธีมตั้งต้นที่เขียนไว้สองที่ ต้องตรงกัน');

{
  const written = html.match(/var BOOT_THEME = '([a-z0-9-]+)'/)?.[1];
  ok(Boolean(written), 'หา BOOT_THEME ใน index.html เจอ');
  is(written, DEFAULT_THEME, 'BOOT_THEME ตรงกับ DEFAULT_THEME ใน core/themes.js');
  is(themeById(written).id, written, 'ธีมที่ BOOT_THEME ชี้ไปมีอยู่จริง');

  // The attribute on <html> itself is the answer before even the script runs —
  // if JS is blocked entirely, the page is still dressed as something.
  const markup = html.match(/<html[^>]*data-theme="([a-z0-9-]+)"/)?.[1];
  is(markup, DEFAULT_THEME, 'data-theme ที่เขียนติดมากับ <html> ก็เป็นธีมเดียวกัน');
  ok(/<html[^>]*data-route="app"/.test(html), '<html> เริ่มที่ route app ไว้ก่อน');
}

console.log('\nคีย์สำเนากระดานที่เขียนไว้สองที่ ต้องตรงกัน');

{
  // session.js writes it, the boot script reads it. They never meet at runtime.
  const inSession = sessionSrc.match(/const MIRROR = \(id\) => `([^`$]*)\$\{id\}`/)?.[1];
  const inBoot = html.match(/localStorage\.getItem\('([^']+)' \+ board\[1\]\)/)?.[1];
  ok(Boolean(inSession), `session.js เขียนสำเนาไว้ที่ "${inSession}<id>"`);
  ok(Boolean(inBoot), `สคริปต์อ่านสำเนาจาก "${inBoot}<id>"`);
  is(inBoot, inSession, 'ทั้งสองฝั่งใช้คีย์เดียวกัน ไม่งั้นสคริปต์จะอ่านไม่เจอและวาบดำเหมือนเดิม');
}

console.log('\nรูปแบบ URL ของกระดานที่เขียนไว้สองที่ ต้องตรงกัน');

{
  const literal = /pathname\.match\((\/\^.*?\$\/)\)/;
  const inBoot = html.match(literal)?.[1];
  const inSession = sessionSrc.match(literal)?.[1];
  ok(Boolean(inBoot) && Boolean(inSession), 'หาได้ทั้งสองที่');
  is(inBoot, inSession, 'ทั้งสองฝั่งรู้จัก /b/<id> แบบเดียวกัน');

  // And that the pattern actually does what both of them believe.
  const re = new RegExp(inBoot.slice(1, -1));
  ok(re.test('/b/mya7zifa-x7ob'), 'จับ /b/<id> ได้');
  ok(re.test('/b/abc/'), 'มีสแลชปิดท้ายก็ยังจับได้');
  ok(!re.test('/'), 'หน้าแรกไม่ใช่กระดาน');
  ok(!re.test('/b/'), 'ไม่มี id ไม่ใช่กระดาน');
  ok(!re.test('/b/a/b'), 'ซ้อนลึกกว่านั้นไม่ใช่กระดาน');
}

console.log('\nสิ่งที่สคริปต์ต้องไม่ทำ');

{
  ok(!/fetch\(|XMLHttpRequest/.test(html), 'ไม่ยิงเน็ต — ถ้ายิงก็สายเกินกว่าจะทันวาด');
  ok(/try \{[\s\S]*catch/.test(html), 'ล้อม try/catch ไว้ เผื่อ localStorage ถูกปิด');
  ok(!/--stage-void:/.test(html), 'ไม่เขียนค่าสีลงไปเอง ปล่อยให้ stylesheet ตอบ');
}

console.log('');
