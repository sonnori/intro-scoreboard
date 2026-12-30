/**
 * The line between the app and the board, enforced.
 *
 * THE BUG THIS GUARDS. The old stylesheet was one file in which the app's
 * chrome and the board's theme read the SAME variable names — `--chalk` meant
 * "the board's ink" on one line and "the app's ink" forty lines later. So a
 * theme built for a dark studio eventually painted the settings panel, the
 * front door opened looking like a scoreboard, and the fix for one of those
 * un-fixed the other.
 *
 * Two families now, with no name in common:
 *
 *   --ui-*     the app. Fixed light. No theme may write it.
 *   --stage-*  the board. Themed. Only board components may read it.
 *
 * That separation is a convention, and a convention in a stylesheet is a thing
 * that lasts until somebody is in a hurry. These assertions are what make it
 * a rule: they read the actual CSS and fail the build if the families cross,
 * or if any component reads a token nobody defines.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};

const root = new URL('../src/', import.meta.url).pathname;

function allCss(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) allCss(path, found);
    else if (name.endsWith('.css')) found.push(path);
  }
  return found;
}

const files = allCss(root);
const read = (p) => readFileSync(p, 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, ''); // comments may name anything

/** Names a file DEFINES, i.e. `--x: value`. */
const defines = (css, family) =>
  new Set([...strip(css).matchAll(new RegExp(`(--${family}-[a-z0-9-]+)\\s*:`, 'g'))].map((m) => m[1]));

/** Names a file READS, i.e. `var(--x)`. */
const reads = (css, family) =>
  new Set([...strip(css).matchAll(new RegExp(`var\\((--${family}-[a-z0-9-]+)`, 'g'))].map((m) => m[1]));

const themesCss = read(join(root, 'styles/themes.css'));
const appCss = read(join(root, 'styles/tokens.app.css'));
const stageCss = read(join(root, 'styles/tokens.stage.css'));

console.log('\nสองตระกูลห้ามข้ามกัน');

{
  const themeTouchesApp = [...defines(themesCss, 'ui')];
  ok(
    themeTouchesApp.length === 0,
    `ไม่มีธีมไหนเขียน --ui-* — ${themeTouchesApp.join(', ') || 'สะอาด'}`,
  );

  const appTouchesStage = [...defines(appCss, 'stage')];
  ok(
    appTouchesStage.length === 0,
    `ไฟล์โทเค็นของแอปไม่เขียน --stage-* — ${appTouchesStage.join(', ') || 'สะอาด'}`,
  );

  const stageTouchesApp = [...defines(stageCss, 'ui')];
  ok(
    stageTouchesApp.length === 0,
    `ไฟล์โทเค็นของกระดานไม่เขียน --ui-* — ${stageTouchesApp.join(', ') || 'สะอาด'}`,
  );

  const themeReadsApp = [...reads(themesCss, 'ui')];
  ok(themeReadsApp.length === 0, `ธีมไม่อ่าน --ui-* ด้วย — ${themeReadsApp.join(', ') || 'สะอาด'}`);
}

console.log('\nทุกโทเค็นที่มีคนอ่าน ต้องมีคนประกาศ');

{
  // The gap this closes: a component reading --stage-ring when no theme and no
  // default defines it renders with nothing there, which on air is a stripe of
  // the wrong colour rather than a crash — exactly how a theme breaks.
  const declaredStage = new Set([...defines(stageCss, 'stage'), ...defines(themesCss, 'stage')]);
  const declaredUi = defines(appCss, 'ui');

  // Tokens a component sets on itself (--team, --face-size) are not in either
  // family and are not checked here; the families are.
  const missing = [];
  for (const file of files) {
    const css = read(file);
    const where = file.slice(root.length);
    for (const name of reads(css, 'stage')) {
      if (!declaredStage.has(name)) missing.push(`${where} อ่าน ${name}`);
    }
    for (const name of reads(css, 'ui')) {
      if (!declaredUi.has(name)) missing.push(`${where} อ่าน ${name}`);
    }
  }
  ok(missing.length === 0, `ไม่มีไฟล์ไหนอ่านโทเค็นที่ไม่มีอยู่ — ${missing.join(' · ') || 'ครบทุกตัว'}`);
}

console.log('\nทุกธีมตอบครบเท่าที่มันตั้งใจจะตอบ');

{
  // A theme does not have to answer for everything — that is what the defaults
  // in tokens.stage.css are for. But every name it DOES set must be one the
  // defaults know about, or it is a typo that silently does nothing.
  const base = defines(stageCss, 'stage');
  const strays = [...defines(themesCss, 'stage')].filter((n) => !base.has(n) && !n.includes('seed'));
  ok(strays.length === 0, `ธีมไม่ตั้งชื่อที่ค่าตั้งต้นไม่รู้จัก — ${strays.join(', ') || 'สะอาด'}`);

  const blocks = [...strip(themesCss).matchAll(/data-theme='([a-z0-9-]+)'\]/g)].map((m) => m[1]);
  const named = [...new Set(blocks)];
  ok(named.length >= 2, `มีบล็อกธีมใน CSS อย่างน้อยสองธีม — ${named.join(', ')}`);
}

console.log('\nทุกธีมต้องยืนด้วยตัวเองสำหรับสี่ค่าที่ตัวอย่างอ่าน');

{
  // The bug this guards: a look chip for an arena board sits INSIDE the front
  // door, which wears battle. Any token the arena block leaves to the defaults
  // is inherited from battle instead, so the chip showed cream paper for a
  // board that opens black. Four tokens are read from inside another theme and
  // every block has to answer for all four itself.
  const PREVIEW = ['--stage-void', '--stage-accent', '--stage-seed-a', '--stage-seed-b'];
  const text = strip(themesCss);
  const named = [...new Set([...text.matchAll(/data-theme='([a-z0-9-]+)'\]/g)].map((m) => m[1]))];

  // Split the file into one chunk per theme so a value can be credited to the
  // block it is actually in.
  const chunks = new Map();
  for (const id of named) {
    const at = text.indexOf(`[data-theme='${id}']`);
    const body = text.slice(text.indexOf('{', at), text.indexOf('}', at));
    chunks.set(id, body);
  }

  const gaps = [];
  for (const [id, body] of chunks) {
    for (const token of PREVIEW) {
      if (!new RegExp(`${token}\\s*:`).test(body)) gaps.push(`${id} ขาด ${token}`);
    }
  }
  ok(gaps.length === 0, `ทุกธีมระบุสี่ค่านั้นเอง — ${gaps.join(' · ') || 'ครบทุกธีม'}`);
}

console.log('\nฉาก 3 มิติต้องอยู่หลังทุกอย่างบนกระดาน');

{
  // The bug this guards: the canvas lives inside .board, and a positioned
  // child at z-index 0 paints over every NON-positioned descendant — so the
  // scoreline vanished behind the floor while the player cards, which are
  // position: relative for the drag, stayed visible. Negative is what makes
  // the stage a background rather than a layer components must outrank.
  const primitives = read(join(root, 'styles/tokens.primitives.css'));
  const z = strip(primitives).match(/--z-stage:\s*(-?\d+)/)?.[1];
  ok(Number(z) < 0, `--z-stage ติดลบ จะได้อยู่หลังเนื้อหาที่ไม่ได้ position — ได้ ${z}`);

  const stageCss2 = read(join(root, 'ui/board/Stage.css'));
  ok(
    /z-index:\s*var\(--z-stage\)/.test(strip(stageCss2)),
    'Stage.css อ่านค่าจากโทเค็น ไม่ได้ใส่เลขเอง',
  );
}

console.log('\nชั้นของ CSS ต้องเขียนไว้ชัด');

{
  const index = read(join(root, 'styles/index.css'));
  ok(/@layer reset, tokens, base, layout, components, utilities;/.test(index), 'ประกาศลำดับชั้นไว้ที่ไฟล์แรก');

  // Component CSS is imported by its component, not by index.css, so each one
  // has to put itself in the layer or it would outrank everything.
  const loose = files
    .filter((f) => !f.includes('/styles/'))
    .filter((f) => !/@layer components\s*\{/.test(read(f)))
    .map((f) => f.slice(root.length));
  ok(loose.length === 0, `ทุกไฟล์ของคอมโพเนนต์อยู่ในชั้น components — ${loose.join(', ') || 'ครบ'}`);
}

console.log('');
