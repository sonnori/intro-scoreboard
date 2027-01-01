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
 *
 * THE SECOND BUG THIS GUARDS, found a month later and the same shape. The
 * theme was painted from the cached mirror before the first frame, but the
 * LINE-UP still waited for Firestore — so the faces did, and on the deployed
 * site the first portrait did not start downloading until 5.3 seconds in.
 * openBoard() now reads the same mirror before it awaits anything, and the
 * last section here holds that ordering: `resume` before `bootstrap`, with
 * nothing in between that can wait on a network.
 */
import { readFileSync } from 'node:fs';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};
const is = (got, want, m) => ok(Object.is(got, want), `${m} — ได้ ${JSON.stringify(got)}`);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sessionSrc = readFileSync(new URL('../src/data/session.js', import.meta.url), 'utf8');
const { DEFAULT_THEME, themes, themeById } = await import('../src/core/themes.js');

/**
 * The boot script itself, lifted out of the page and run against a fake one.
 *
 * Every other guard in this file reads the script as text, which catches a
 * copy that drifted but not a copy that is wrong. This runs it. The script
 * touches exactly three globals and nothing else — that is the point of it —
 * so three stubs are a complete page as far as it is concerned.
 */
const bootSrc = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

const runBoot = (pathname, mirror) => {
  const root = { dataset: {} };
  const store = mirror === undefined ? {} : { 'scoreboard/board/b1': mirror };
  new Function(
    'document',
    'location',
    'localStorage',
    bootSrc,
  )(
    { documentElement: root },
    { pathname },
    { getItem: (k) => (k in store ? store[k] : null) },
  );
  return root.dataset;
};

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

console.log('\nรายชื่อธีมที่เขียนไว้สองที่ ต้องตรงกัน');

{
  const literal = html.match(/var BOOT_THEMES = (\[[^\]]*\])/)?.[1];
  ok(Boolean(literal), 'หา BOOT_THEMES ใน index.html เจอ');

  const inBoot = JSON.parse((literal ?? '[]').replace(/'/g, '"'));
  const inModule = themes.map((t) => t.id);
  is(inBoot.join(','), inModule.join(','), 'รายชื่อตรงกับ core/themes.js ทุกตัว ไม่ขาดไม่เกิน');
  ok(inBoot.includes(DEFAULT_THEME), 'ธีมตั้งต้นอยู่ในรายชื่อด้วย');
}

/**
 * THE THIRD BUG THIS GUARDS, and the one that proves reading the script is
 * not enough.
 *
 * Six colour-only themes were deleted from this app. Months later two boards
 * in production still had `prime` written in their copy in localStorage,
 * because a mirror is only rewritten when somebody opens that board again.
 * The boot script trusted whatever it found there, so those boards got
 * data-theme="prime", no block in the stylesheet answered to it, and they
 * painted the dark :root floor — the exact flash the script exists to
 * prevent, on the exact boards nobody thought to re-check.
 *
 * Measured on the deployed site before the fix: data-theme="battle" computes
 * --stage-void #fffbef, data-theme="prime" computes #05060d, the same as a
 * nonsense id.
 */
console.log('\nธีมที่ถูกลบไปแล้ว ต้องไม่ทำให้วาบดำ');

{
  ok(bootSrc.includes('BOOT_THEME'), 'ยกสคริปต์ออกมารันได้');

  is(runBoot('/b/b1').route, 'board', 'รู้ว่า /b/<id> คือกระดาน');
  is(runBoot('/b/b1').theme, DEFAULT_THEME, 'เครื่องที่ไม่เคยเปิดกระดานนี้ ได้ธีมตั้งต้น');

  const known = themes.find((t) => t.id !== DEFAULT_THEME)?.id ?? DEFAULT_THEME;
  is(
    runBoot('/b/b1', JSON.stringify({ theme: known })).theme,
    known,
    `สำเนาที่บอกว่าเป็น ${known} ก็ยังได้ ${known} — ของที่ใช้ได้ต้องไม่พัง`,
  );

  // The fix. Without the membership check this returns 'prime', which selects
  // nothing in the stylesheet and lands on the dark floor in tokens.stage.css.
  is(
    runBoot('/b/b1', JSON.stringify({ theme: 'prime' })).theme,
    DEFAULT_THEME,
    'สำเนาที่บอกชื่อธีมที่ถูกลบไปแล้ว ตกกลับมาที่ธีมตั้งต้น ไม่ใช่ไม่มีธีม',
  );
  is(
    runBoot('/b/b1', JSON.stringify({ theme: 'ยังไม่มีธีมนี้' })).theme,
    DEFAULT_THEME,
    'ชื่อมั่ว ๆ ก็เหมือนกัน',
  );

  is(runBoot('/b/b1', '{ครึ่ง ๆ กลาง ๆ').theme, DEFAULT_THEME, 'สำเนาที่เขียนไม่จบ ไม่ทำให้สคริปต์ตาย');
  is(runBoot('/b/b1', JSON.stringify({})).theme, DEFAULT_THEME, 'สำเนาที่ไม่มีฟิลด์ธีมเลยก็ได้ตั้งต้น');

  const home = runBoot('/');
  is(home.route, 'app', 'หน้าแรกเป็น app');
  is(home.theme, undefined, 'หน้าแรกไม่ยุ่งกับธีมของกระดาน ปล่อยค่าที่ติดมากับ <html>');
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

/**
 * The source with its comments taken out.
 *
 * Needed because this codebase explains itself at length and the explanations
 * quote the exact strings being guarded here — Face.jsx's header says the
 * words loading="lazy" while arguing against them. Without this, the guards
 * below would read a paragraph and call it code.
 */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const boardSrc = code(readFileSync(new URL('../src/state/board.js', import.meta.url), 'utf8'));
const faceSrc = code(readFileSync(new URL('../src/ui/board/Face.jsx', import.meta.url), 'utf8'));
const sessionCode = code(sessionSrc);

console.log('\nกระดานขึ้นจากสำเนา ก่อนถาม Firestore');

{
  const resumeAt = boardSrc.indexOf('session.resume(');
  const bootstrapAt = boardSrc.indexOf('await session.bootstrap(');
  ok(resumeAt !== -1, 'openBoard อ่านสำเนาในเครื่องด้วย session.resume()');
  ok(bootstrapAt !== -1, 'openBoard ยังถามเซิร์ฟเวอร์ด้วย bootstrap()');

  // The whole fix is this one inequality. Swap the two lines and every test in
  // this repo still passes while the board goes back to waiting five seconds
  // for a face.
  ok(
    resumeAt !== -1 && bootstrapAt !== -1 && resumeAt < bootstrapAt,
    'อ่านสำเนาก่อน await ตัวแรก — สลับกันเมื่อไร รูปก็กลับไปรอ 5 วินาทีเหมือนเดิม',
  );

  // And that nothing else in openBoard awaits before it.
  const before = boardSrc.slice(boardSrc.indexOf('export async function openBoard'), resumeAt);
  ok(!/\bawait\b/.test(before), 'ก่อนถึง resume() ไม่มี await มาคั่น');
}

{
  const body = sessionCode.slice(
    sessionCode.indexOf('export function resume('),
    sessionCode.indexOf('export async function bootstrap('),
  );
  ok(body.length > 0, 'session.js มี resume() ให้เรียก');
  ok(!/\bawait\b/.test(body), 'resume() ไม่ await อะไรเลย — ถ้ารอ ก็ไม่มีประโยชน์');
  ok(/localGet\(MIRROR\(id\)/.test(body), 'resume() อ่านสำเนาจากคีย์เดียวกันกับสคริปต์ใน index.html');

  // A board that is live but has no id saves its first point nowhere, and a
  // board with a blank logbook overwrites the real log on the next write.
  ok(/api\.boardId = id/.test(body), 'resume() ตั้ง boardId — ไม่งั้นแต้มที่กดระหว่างรอหาย');
  ok(/logbook = loadLog\(id\)/.test(body), 'resume() โหลดประวัติด้วย — ไม่งั้นแถวแรกทับของเก่า');
  ok(/shape\(board\)/.test(body), 'resume() ส่งสำเนาผ่าน hydrate — สำเนาเก่าอาจคนละรูปกับรุ่นนี้');
}

console.log('\nหน้าคนบนกระดานต้องไม่รอให้ใครมอง');

{
  // loading="lazy" does not just delay a face, it can skip it entirely: a tab
  // nobody is looking at never satisfies the heuristic, so the portraits start
  // downloading at the moment somebody switches to the board — on camera.
  ok(
    !/loading="lazy"/.test(faceSrc),
    'Face ไม่ได้ฝัง loading="lazy" ไว้ตายตัว',
  );
  ok(
    /lazy = false/.test(faceSrc),
    'ค่าตั้งต้นคือโหลดทันที คนที่อยู่ในคลังรูปค่อยขอเลื่อนเอา',
  );
  ok(
    /loading=\{lazy \? 'lazy' : 'eager'\}/.test(faceSrc),
    'หน้าบนกระดานออกเป็น eager จริง ไม่ใช่แค่ไม่ใส่ attribute',
  );
}

console.log('\nสิ่งที่สคริปต์ต้องไม่ทำ');

{
  ok(!/fetch\(|XMLHttpRequest/.test(html), 'ไม่ยิงเน็ต — ถ้ายิงก็สายเกินกว่าจะทันวาด');
  ok(/try \{[\s\S]*catch/.test(html), 'ล้อม try/catch ไว้ เผื่อ localStorage ถูกปิด');
  ok(!/--stage-void:/.test(html), 'ไม่เขียนค่าสีลงไปเอง ปล่อยให้ stylesheet ตอบ');
}

console.log('');
