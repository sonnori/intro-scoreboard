/**
 * The looks.
 *
 * A theme is a lot of loose values, and the way it breaks is not a crash: it
 * is one token nobody filled in, which shows up on air as a stripe of the
 * wrong black. So most of what is checked here is completeness — that every
 * theme answers for every token and every stage setting the renderers read.
 */
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗ ล้มเหลว:'} ${m}`); if (!c) process.exitCode = 1; };

const { themes, themeById, applyTheme, DEFAULT_THEME } = await import('../src/themes.js');
const { defaults, hydrate } = await import('../src/store.js');

console.log('\nธีม');

{
  ok(themes.length >= 2, `มีให้เลือกหลายแบบ — ${themes.length} ธีม`);
  const ids = themes.map((t) => t.id);
  ok(new Set(ids).size === ids.length, 'ไม่มี id ซ้ำกัน');
  ok(themes.every((t) => t.name && t.blurb), 'ทุกธีมมีชื่อไทยและคำอธิบาย');
  ok(ids.includes(DEFAULT_THEME), `ธีมเริ่มต้น "${DEFAULT_THEME}" มีอยู่จริง`);
}

console.log('\nทุกธีมตอบครบทุกค่า');

{
  // The first theme leaves everything to the base, so its merged shape is the
  // full list of what a renderer may ask for.
  const allVars = Object.keys(themes[0].vars);
  const missing = themes.flatMap((t) =>
    allVars.filter((k) => t.vars[k] === undefined).map((k) => `${t.id}:${k}`)
  );
  ok(missing.length === 0, `ไม่มีธีมไหนขาด token — ${missing.join(', ') || 'ครบทุกตัว'}`);

  const stageKeys = Object.keys(themes[0].stage);
  const gaps = themes.flatMap((t) =>
    stageKeys.filter((k) => t.stage[k] === undefined).map((k) => `${t.id}:${k}`)
  );
  ok(gaps.length === 0, `ไม่มีธีมไหนขาดค่าฉาก — ${gaps.join(', ') || 'ครบทุกตัว'}`);

  ok(
    themes.every((t) => typeof t.stage.bloom.strength === 'number' && typeof t.stage.camera.fov === 'number'),
    'ค่าที่ซ้อนอยู่ข้างใน (bloom, camera) ถูกเติมให้ครบด้วย'
  );
  ok(
    themes.every((t) => t.teams.a && t.teams.b && t.teams.a !== t.teams.b),
    'ทุกธีมให้สีตั้งต้นสองทีมที่ไม่ซ้ำกัน'
  );
}

console.log('\nid ที่ไม่รู้จักต้องไม่ทำให้หน้าเปล่า');

{
  ok(themeById('ไม่มีธีมนี้') === themes[0], 'ธีมที่ไม่รู้จักตกกลับมาที่ธีมแรก');
  ok(themeById(undefined) === themes[0], 'ไม่ได้ส่งอะไรมาเลยก็ยังได้ธีม');
  ok(themeById('battle').id === 'battle', 'ธีมที่มีอยู่หาเจอ');
}

console.log('\nการแต่งหน้าเอกสาร');

{
  const root = { style: { props: {}, setProperty(k, v) { this.props[k] = v; } }, dataset: {} };
  const theme = applyTheme('battle', root);
  ok(theme.id === 'battle', 'คืนธีมที่ใส่ไป');
  ok(root.dataset.theme === 'battle', 'ติดป้าย data-theme ไว้ให้ CSS เจาะจงได้');
  ok(root.style.props['--void'] === theme.vars['--void'], 'เขียนสีพื้นลงไปจริง');
  ok(root.style.props['--a'] === theme.teams.a, 'ตั้งสีทีมสำรองไว้ให้หน้าที่ยังไม่มีทีม');
  ok(
    Object.keys(theme.vars).every((k) => root.style.props[k] !== undefined),
    'เขียนครบทุก token ไม่ตกตัวไหน'
  );
}

console.log('\nหน้าตาเดินทางไปกับกระดาน');

{
  ok(defaults().theme === DEFAULT_THEME, 'กระดานใหม่ใส่ธีมเริ่มต้น');
  ok(hydrate({ theme: 'battle' }).theme === 'battle', 'กระดานที่เคยเลือกไว้ใส่ของเดิม');
  ok(hydrate({ theme: 'ธีมที่ถูกลบไปแล้ว' }).theme === DEFAULT_THEME, 'ธีมที่หายไปไม่ทำให้กระดานพัง');
  ok(hydrate({}).theme === DEFAULT_THEME, 'กระดานเก่าที่บันทึกไว้ก่อนมีธีม เปิดได้ตามปกติ');
}

console.log('');
