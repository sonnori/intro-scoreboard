/**
 * The list of boards — the front door of the app.
 *
 * A board here is a SETUP, not a game in progress: a name, a line-up, a set of
 * rules. Opening one on a laptop starts (or resumes) that laptop's own match.
 * Which is why this page never shows a score: there is no single score to
 * show, and inventing one would be a lie about where the numbers live.
 */
import { api, logout, onAccessChange } from './api.js';
import { unlock } from './gate.js';
import { applyTheme, themes, DEFAULT_THEME } from './themes.js';
import {
  createBoard,
  deleteBoard,
  importBoard,
  readPeople,
  readPresets,
  readSetting,
  watchBoards,
  writePerson,
  writeSetting,
} from './db.js';
import { describeExport, readExport } from './import.js';

// The same key api.js uses; the hidden list is one setting shared by the app.
const HIDDEN_KEY = 'hiddenPhotos';

const $ = (id) => document.getElementById(id);

const say = (text, kind = '') => {
  const box = $('homeSay');
  box.textContent = text;
  box.className = `home__say${kind ? ` home__say--${kind}` : ''}`;
};

/** Rough is fine and reads better than a timestamp nobody converts in their head. */
function when(ms) {
  if (!ms) return 'ยังไม่เคยแก้';
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return 'เมื่อครู่นี้';
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} ชั่วโมงที่แล้ว`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'เมื่อวาน' : `${days} วันที่แล้ว`;
}

let presets = [];

function card(board) {
  const el = document.createElement('article');
  el.className = 'bcard';

  const main = document.createElement('button');
  main.className = 'bcard__open';
  // A whole-card button, so the hit target is the card and not a word in it.
  main.onclick = () => {
    location.href = `/b/${board.id}`;
  };

  const name = document.createElement('span');
  name.className = 'bcard__name';
  name.textContent = board.name;

  const meta = document.createElement('span');
  meta.className = 'bcard__meta';
  const bits = [
    board.game || 'ยังไม่ได้ตั้งเกม',
    board.mode === 'solo' ? 'เดี่ยว' : 'ทีม',
    `${board.players} คน`,
    when(board.updatedAt),
  ];
  for (const bit of bits) {
    const s = document.createElement('i');
    s.textContent = bit;
    meta.appendChild(s);
  }
  main.append(name, meta);

  const del = document.createElement('button');
  del.className = 'bcard__del';
  del.textContent = 'ลบ';
  del.title = 'ลบกระดานนี้';
  del.onclick = async () => {
    if (!confirm(`ลบ "${board.name}" ทิ้ง?\n\nการตั้งค่าจะหายไปจากทุกเครื่อง คะแนนที่เล่นค้างไว้ในเครื่องนี้ไม่ถูกแตะ`)) return;
    try {
      await deleteBoard(board.id);
      say(`ลบ "${board.name}" แล้ว`, 'ok');
    } catch (err) {
      say(hint(err), 'bad');
    }
  };

  el.append(main, del);
  return el;
}

/** Turn a Firestore refusal into the sentence that tells you what to do. */
function hint(err) {
  if (err?.code === 'permission-denied' || /permission/i.test(err?.message || '')) {
    return api.email
      ? `${api.email} ยังไม่อยู่ในรายชื่อที่แก้กระดานได้`
      : 'ต้องเข้าสู่ระบบก่อนถึงจะแก้ได้';
  }
  return err?.message || String(err);
}

function draw(boards) {
  const list = $('homeList');
  list.textContent = '';
  if (!boards.length) {
    const empty = document.createElement('div');
    empty.className = 'home__empty';
    empty.innerHTML =
      '<strong>ยังไม่มีกระดาน</strong>ตั้งชื่อข้างบนแล้วกดสร้าง กระดานจะขึ้นให้ทุกเครื่องที่เปิดหน้านี้';
    list.appendChild(empty);
    return;
  }
  for (const b of boards) list.appendChild(card(b));
}

function applyAccess() {
  const on = api.authed;
  // Nothing here is disabled while locked. Typing a name and picking a preset
  // touch no database, and a dead text box next to a placeholder that invites
  // typing reads as a broken page, not as a locked one. The code is asked for
  // at the moment it is actually needed — on create.
  $('homeAuth').textContent = on ? 'ล็อก' : 'ปลดล็อก';

  // The account behind the code is one shared login, so naming it tells
  // nobody anything; what the crew want to know is whether this laptop can
  // change things right now.
  const who = $('homeEmail');
  who.hidden = !on;
  who.textContent = 'ปลดล็อกแล้ว';
  who.className = '';

  document.body.classList.toggle('home-locked', !on);
  if (api.notListed) {
    say('รหัสถูก แต่บัญชีกลางยังไม่อยู่ใน allowlist — ต้องเพิ่มที่ Firebase Console ก่อนถึงจะแก้กระดานได้', 'bad');
  }
}

async function create() {
  const name = $('homeName').value.trim();
  if (!name) return say('ตั้งชื่อกระดานก่อน', 'bad');
  const from = presets.find((p) => p.id === $('homeFrom').value);
  try {
    // Ask only now, with the name already typed, so the code costs nothing:
    // they type it and we come straight back and create the board.
    if (!api.authed) {
      if (!(await unlock())) return say('');
      applyAccess();
    }
    const id = await createBoard(name, from || null, $('homeLook').value);
    say(`สร้าง "${name}" แล้ว กำลังเปิด…`, 'ok');
    location.href = `/b/${id}`;
  } catch (err) {
    say(hint(err), 'bad');
  }
}

/**
 * Bring the cast across. Somebody already in the book wins: an import should
 * never quietly replace a face that was set up on purpose.
 */
async function bringPeople(cast, hidden) {
  if (!cast.length && !hidden.length) return '';
  const have = new Set((await readPeople()).map((p) => p.name));
  let added = 0;
  for (const person of cast) {
    if (have.has(person.name)) continue;
    await writePerson(person);
    added++;
  }
  if (hidden.length) {
    const now = (await readSetting(HIDDEN_KEY, [])) || [];
    await writeSetting(HIDDEN_KEY, [...new Set([...now, ...hidden])]);
  }
  const skipped = cast.length - added;
  return added ? ` เพิ่มรายชื่อ ${added} คน${skipped ? ` (ข้าม ${skipped} คนที่มีอยู่แล้ว)` : ''}` : '';
}

async function bringIn(file) {
  let parsed;
  try {
    parsed = readExport(await file.text());
  } catch (err) {
    return say(err.message, 'bad');
  }

  const name =
    $('homeName').value.trim() || file.name.replace(/\.json$/i, '').trim() || 'กระดานจากระบบเก่า';
  const ok = confirm(
    `นำเข้าเป็นกระดานชื่อ "${name}"?\n\n${describeExport(parsed)}\n\n` +
      'คะแนนเก่าไม่ถูกนำเข้ามาด้วย เพราะคะแนนอยู่ในเครื่องที่กด ไม่ได้อยู่บนเซิร์ฟเวอร์',
  );
  if (!ok) return;

  try {
    if (!api.authed) {
      if (!(await unlock())) return say('');
      applyAccess();
    }
    say('กำลังนำเข้า…');
    const id = await importBoard(name, parsed.state);
    // The board is the part that must not be lost. If the cast fails to come
    // across, say so and still open the board rather than throwing both away.
    let extra = '';
    try {
      extra = await bringPeople(parsed.cast, parsed.hidden);
    } catch (err) {
      say(`นำเข้ากระดานแล้ว แต่รายชื่อนักแสดงไม่สำเร็จ: ${hint(err)}`, 'bad');
      return;
    }
    say(`นำเข้า "${name}" แล้ว${extra} กำลังเปิด…`, 'ok');
    location.href = `/b/${id}`;
  } catch (err) {
    say(hint(err), 'bad');
  }
}

/**
 * The look menu, which also dresses this page.
 *
 * Choosing a theme here repaints the home page in it straight away. That is
 * not decoration: it is the only preview you get before the board exists, and
 * it costs nothing because the whole look is custom properties.
 */
function buildLookPicker() {
  const pick = $('homeLook');
  for (const theme of themes) {
    const opt = document.createElement('option');
    opt.value = theme.id;
    opt.textContent = `หน้าตา: ${theme.name}`;
    pick.appendChild(opt);
  }
  pick.value = DEFAULT_THEME;

  // This page used to preview a look by putting it on. It no longer can: the
  // app keeps its own light skin now, so a theme's colours stop at the board.
  // The strip beside the menu does the showing instead, the same way the tiles
  // in the drawer do. applyTheme still runs, because the board this page is
  // about to open reads what it writes.
  const bar = $('homeSwatch');
  const wear = () => {
    const theme = applyTheme(pick.value);
    bar.style.background =
      `linear-gradient(90deg, ${theme.teams.a} 0 calc(50% - 3px),` +
      ` ${theme.vars['--accent']} calc(50% - 3px) calc(50% + 3px),` +
      ` ${theme.teams.b} calc(50% + 3px) 100%)`;
    bar.style.boxShadow = `inset 0 0 20px 8px ${theme.vars['--void']}`;
    bar.title = `หน้าตา: ${theme.name}`;
  };
  pick.addEventListener('change', wear);

  // Choosing a preset dresses the menu in the look that preset was saved
  // wearing. Otherwise the menu's own default would silently overrule it, and
  // a show you set up once would come back in the wrong clothes every tape.
  $('homeFrom').addEventListener('change', () => {
    const from = presets.find((p) => p.id === $('homeFrom').value);
    pick.value = themes.some((t) => t.id === from?.theme) ? from.theme : DEFAULT_THEME;
    wear();
  });

  wear();
}

export async function startHome() {
  document.body.classList.add('on-home');
  $('home').hidden = false;
  $('board').hidden = true;
  buildLookPicker();

  // A caller may have put a reason on screen already — "ไม่พบกระดานนี้", say.
  // Keep it rather than wipe it on the way in.
  const existing = $('homeSay').textContent;
  applyAccess();
  if (existing && !$('homeSay').textContent) say(existing, 'bad');
  onAccessChange(applyAccess);

  $('homeCreate').onclick = create;

  $('homeImport').addEventListener('click', () => $('homeFile').click());
  $('homeFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so picking the same file twice still fires
    if (file) bringIn(file);
  });
  // Not `onkeydown = (e) => e.key === 'Enter' && create()`: on a DOM0 handler,
  // returning false means preventDefault, and that expression returns false for
  // every key that is not Enter — which silently swallowed all typing here.
  $('homeName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') create();
  });
  $('homeAuth').onclick = async () => {
    try {
      if (api.authed) {
        await logout();
        say('');
      } else if (await unlock()) {
        say('');
      }
    } catch (err) {
      say(err.message, 'bad');
    }
    applyAccess();
  };

  // Live, so a board somebody creates on another machine appears here without
  // anyone reloading — the usual case being one person setting up while
  // another is already in the studio.
  watchBoards(draw, (err) => say(`โหลดรายการไม่ได้: ${hint(err)}`, 'bad'));

  try {
    presets = await readPresets();
    for (const p of presets) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `เริ่มจาก: ${p.name}`;
      $('homeFrom').appendChild(opt);
    }
  } catch {
    /* presets are a convenience; the page works without them */
  }
}
