/**
 * The looks, now that CSS owns the picture.
 *
 * What a theme IS changed in this rewrite: the thirty custom properties moved
 * into styles/themes.css, where the browser holds them before the first paint,
 * and JS kept only the words and the 3D stage. So the old completeness check
 * — "does every theme answer for every token" — moved too: it is now in
 * tokens.test.mjs, which reads the stylesheet. What is left here is the half
 * JS still owns.
 */
const ok = (c, m) => {
  console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`);
  if (!c) process.exitCode = 1;
};

const { themes, themeById, applyTheme, DEFAULT_THEME } = await import('../src/core/themes.js');
const { defaults, hydrate } = await import('../src/core/match.js');

console.log('\nธีม');

{
  ok(themes.length >= 2, `มีให้เลือกหลายแบบ — ${themes.length} ธีม`);
  const ids = themes.map((t) => t.id);
  ok(new Set(ids).size === ids.length, 'ไม่มี id ซ้ำกัน');
  ok(themes.every((t) => t.name && t.blurb), 'ทุกธีมมีชื่อไทยและคำอธิบาย');
  ok(ids.includes(DEFAULT_THEME), `ธีมเริ่มต้น "${DEFAULT_THEME}" มีอยู่จริง`);
  ok(DEFAULT_THEME === 'battle', 'ธีมเริ่มต้นคือสกอร์แบทเทิล');
}

console.log('\nไม่มีสีอยู่ในไฟล์นี้แล้ว');

{
  // The whole point of the split: a colour in here is a colour that can drift
  // out of step with the stylesheet that paints before JS runs.
  const text = JSON.stringify(themes);
  const hex = text.match(/#[0-9a-fA-F]{6}/g) || [];
  // The stage's clear colour is the one exception — three.js cannot read CSS,
  // so a theme with a floor has to tell it what colour to wipe to.
  const notStage = hex.filter((h) => !themes.some((t) => t.stage.clear === h || t.stage.fog === h || t.stage.turf === h));
  ok(notStage.length === 0, `สีที่เหลือมีแต่ของฉาก 3 มิติ — ${notStage.join(', ') || 'ไม่มีสีอื่นเลย'}`);
}

console.log('\nทุกธีมตอบครบทุกค่าของฉาก');

{
  const stageKeys = Object.keys(themes[0].stage);
  const gaps = themes.flatMap((t) =>
    stageKeys.filter((k) => t.stage[k] === undefined).map((k) => `${t.id}:${k}`),
  );
  ok(gaps.length === 0, `ไม่มีธีมไหนขาดค่าฉาก — ${gaps.join(', ') || 'ครบทุกตัว'}`);
  ok(
    themes.every(
      (t) => typeof t.stage.bloom.strength === 'number' && typeof t.stage.camera.fov === 'number',
    ),
    'ค่าที่ซ้อนอยู่ข้างใน (bloom, camera) ถูกเติมให้ครบด้วย',
  );
}

console.log('\nid ที่ไม่รู้จักต้องไม่ทำให้หน้าเปล่า');

{
  ok(themeById('ไม่มีธีมนี้') === themes[0], 'ธีมที่ไม่รู้จักตกกลับมาที่ธีมแรก');
  ok(themeById(undefined) === themes[0], 'ไม่ได้ส่งอะไรมาเลยก็ยังได้ธีม');
  ok(themeById('arena').id === 'arena', 'ธีมที่มีอยู่หาเจอ');
  ok(themeById(DEFAULT_THEME) === themes[0], 'ธีมสำรองกับธีมเริ่มต้นเป็นตัวเดียวกัน');
}

console.log('\nการแต่งหน้าเอกสาร');

{
  // applyTheme is one attribute now. The values it used to write are in the
  // stylesheet, which is the whole fix for the flash of black.
  const root = { dataset: {}, ownerDocument: null };
  const theme = applyTheme('battle', root);
  ok(theme.id === 'battle', 'คืนธีมที่ใส่ไป');
  ok(root.dataset.theme === 'battle', 'ติดป้าย data-theme ซึ่งเป็นสิ่งเดียวที่ต้องทำ');

  const already = { dataset: { theme: 'arena' }, ownerDocument: null };
  applyTheme('arena', already);
  ok(already.dataset.theme === 'arena', 'ใส่ธีมเดิมซ้ำไม่พัง');
}

console.log('\nหน้าตาเดินทางไปกับกระดาน');

{
  ok(defaults().theme === DEFAULT_THEME, 'กระดานใหม่ใส่ธีมเริ่มต้น');
  ok(hydrate({ theme: 'arena' }).theme === 'arena', 'กระดานที่เคยเลือกไว้ใส่ของเดิม');
  ok(hydrate({ theme: 'ธีมที่ถูกลบไปแล้ว' }).theme === DEFAULT_THEME, 'ธีมที่หายไปไม่ทำให้กระดานพัง');
  ok(hydrate({}).theme === DEFAULT_THEME, 'กระดานเก่าที่บันทึกไว้ก่อนมีธีม เปิดได้ตามปกติ');
}

console.log('');
