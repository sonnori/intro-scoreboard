import './style.css';
import { createArena } from './arena.js';
import { sfx } from './sound.js';
import {
  SWATCHES,
  KEYS,
  CODES,
  defaults,
  defaultGame,
  hydrate,
  reset,
  evaluate,
  makePlayer,
  rosterOf,
  soloColor,
  freeSoloColor,
} from './store.js';
import { numberEntries, toCsv } from './log.js';
import { startGate, unlock } from './gate.js';
import * as net from './api.js';
import { startHome } from './home.js';
import { PHOTOS } from './photos.js';
import { applyTheme, themes } from './themes.js';

const $ = (id) => document.getElementById(id);

let state = defaults();
let presets = [];
let cast = [];
let hiddenPhotos = [];
let lastShape = null;
let booting = true;
let applyingRemote = false;
let dismissedWinKey = null;
let lastWinKey = null;

const arena = createArena($('stage'));

/**
 * Dress the page.
 *
 * Only on a change: setting a few dozen custom properties and rebuilding the
 * bloom pass on every score would be a lot of work to arrive back where we
 * started. The arena is told at the same moment, so CSS and WebGL can never
 * disagree about which show we are on.
 */
let wearing = null;
function wearTheme() {
  if (state.theme === wearing) return;
  wearing = state.theme;
  const theme = applyTheme(state.theme);
  arena.setStage(theme.stage);
  const blurb = $('themeBlurb');
  if (blurb) blurb.textContent = theme.blurb;
  for (const b of document.querySelectorAll('#themePick [data-theme]')) {
    b.setAttribute('aria-pressed', String(b.dataset.theme === theme.id));
  }
}

/** The look picker: each button wears the theme it would apply. */
function buildThemePicker() {
  const host = $('themePick');
  if (!host) return;
  for (const theme of themes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'look';
    b.dataset.theme = theme.id;
    b.setAttribute('aria-pressed', 'false');
    b.style.setProperty('--look-void', theme.vars['--void']);
    b.style.setProperty('--look-a', theme.teams.a);
    b.style.setProperty('--look-b', theme.teams.b);
    b.style.setProperty('--look-accent', theme.vars['--accent']);
    b.innerHTML = '<i aria-hidden="true"></i><span></span>';
    b.querySelector('span').textContent = theme.name;
    b.addEventListener('click', () => {
      if (!requireSetup()) return;
      state.theme = theme.id;
      wearTheme();
      render();
    });
    host.appendChild(b);
  }
}
buildThemePicker();

/**
 * Changing the SETUP funnels through here. Scoring does not, and that is the
 * point: a score lives in this browser and travels nowhere, so whoever is at
 * the laptop runs the match — no account, no session to expire halfway
 * through a take. A passer-by who opens the link and taps is only moving
 * numbers on their own screen.
 *
 * The setup is the opposite. It is what every other machine will read, so it
 * takes a signed-in address on the crew list. The rules enforce that at the
 * database too; this is only so the buttons do not lie about it.
 */
function requireSetup() {
  if (net.api.authed) return true;
  askForCode();
  return false;
}

/* ── scoring ───────────────────────────────────────────── */

/** Roster keys are 'a' | 'b' for teams, 'solo' for an everyone-for-themselves match. */
const rosterKeys = () => (state.mode === 'solo' ? ['solo'] : ['a', 'b']);
const rosterHost = (key) => $(key === 'solo' ? 'rosterSolo' : key === 'a' ? 'rosterA' : 'rosterB');

function playerById(key, id) {
  return rosterOf(state, key).find((p) => p.id === id);
}

/** Which half of the arena reacts for this scorer. */
function sideOf(key, id) {
  if (key !== 'solo') return key;
  return rosterOf(state, 'solo').findIndex((p) => p.id === id) % 2 === 0 ? 'a' : 'b';
}

function colorOf(key, id) {
  if (key !== 'solo') return state.teams[key].color;
  const list = rosterOf(state, 'solo');
  const at = list.findIndex((p) => p.id === id);
  return list[at]?.color || soloColor(at);
}

/** Add a player to a roster, handing a solo entrant a colour of their own. */
function joinRoster(key, player) {
  const list = rosterOf(state, key);
  if (key === 'solo') player.color = freeSoloColor(list);
  list.push(player);
}

function award(team, id, delta, originEl) {
  const status = evaluate(state);
  if (status.winner && delta > 0 && status.key !== dismissedWinKey) return; // match is over
  const player = playerById(team, id);
  if (!player) return;
  if (player.points + delta < 0) return;

  player.points += delta;
  writeLog(team, id, player, delta);

  if (delta > 0) {
    const side = sideOf(team, id);
    arena.pulse(side);
    if (state.sound) sfx.score(side);
    if (originEl) floatBump(originEl, colorOf(team, id));
  }
  render();
}

/**
 * Which rows this moment is still allowed to cancel.
 *
 * Only this match's, because a new match zeroed the board and reaching back
 * past that would subtract a point from a score that no longer contains it.
 * And only this format's, because the two rosters keep their own numbers:
 * undoing a team row while the solo board is up would quietly move a figure
 * nobody can see.
 *
 * Flipping format and back makes the earlier rows undoable again, which is
 * right — those points are still on the board, exactly where they were left.
 */
const undoable = (e) => e.match === state.matchNo && (e.team === 'solo') === (state.mode === 'solo');

function undo() {
  const last = net.logUndo(undoable);
  if (!last) return;
  const player = playerById(last.team, last.id);
  if (player) player.points = Math.max(0, player.points - last.delta);
  dismissedWinKey = null;
  if (state.sound) sfx.undo();
  render();
}

/**
 * Record a tap.
 *
 * The names are copied in rather than referenced: a log says what was true
 * when it was written, so a player renamed next week must not rewrite last
 * week's rows. The score the tap arrived at goes in for the same reason —
 * it is a fact about that moment, not a figure to be recomputed later.
 */
function writeLog(team, id, player, delta) {
  const after = evaluate(state);
  net.logAppend({
    at: Date.now(),
    match: state.matchNo,
    team,
    id,
    who: player.name,
    side: team === 'solo' ? '' : state.teams[team].name,
    delta,
    pts: player.points,
    a: after.mode === 'team' ? after.a : 0,
    b: after.mode === 'team' ? after.b : 0,
  });
}

function floatBump(el, color) {
  const box = el.getBoundingClientRect();
  const node = document.createElement('div');
  node.className = 'bump';
  node.textContent = '+1';
  node.style.left = `${box.left + box.width / 2}px`;
  node.style.top = `${box.top}px`;
  node.style.setProperty('--tc', color);
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 800);
}

/* ── render ────────────────────────────────────────────── */

const rosterSig = { a: null, b: null, solo: null };

function rosterSignature(key) {
  return rosterOf(state, key)
    .map((p) => `${p.id}|${p.name}|${p.photo.length}`)
    .join('~');
}

function buildRoster(team) {
  const host = rosterHost(team);
  host.textContent = '';
  const frag = document.createDocumentFragment();

  rosterOf(state, team).forEach((p, i) => {
    const card = document.createElement('button');
    card.className = 'player';
    card.dataset.id = p.id;
    card.dataset.team = team;
    card.setAttribute('aria-label', `ให้แต้ม ${p.name}`);

    const ava = document.createElement('div');
    ava.className = 'player__ava';
    if (p.photo) {
      const img = document.createElement('img');
      img.src = p.photo;
      img.alt = '';
      ava.appendChild(img);
    } else {
      ava.textContent = p.name.trim().slice(0, 1) || '?';
    }

    const name = document.createElement('div');
    name.className = 'player__name';
    name.textContent = p.name;

    const pts = document.createElement('div');
    pts.className = 'player__pts';
    pts.dataset.pts = p.id;
    setFigures(pts, p.points);

    const edit = document.createElement('span');
    edit.className = 'player__edit';
    edit.dataset.edit = p.id;
    edit.setAttribute('role', 'button');
    edit.setAttribute('tabindex', '0');
    edit.title = 'แก้ไขผู้เล่น';
    edit.textContent = '✎';

    const minus = document.createElement('span');
    minus.className = 'player__minus';
    minus.dataset.minus = p.id;
    minus.setAttribute('role', 'button');
    minus.setAttribute('tabindex', '0');
    minus.title = 'ลบหนึ่งแต้ม';
    minus.textContent = '−';

    const grip = document.createElement('span');
    grip.className = 'player__grip';
    grip.dataset.grip = p.id;
    grip.setAttribute('role', 'button');
    grip.setAttribute('tabindex', '0');
    grip.title = 'ลากเพื่อสลับลำดับ';
    grip.setAttribute('aria-label', `ลากเพื่อสลับลำดับ ${p.name}`);

    card.append(ava, name, pts, edit, minus, grip);

    if (team === 'solo') {
      // Each competitor carries their own colour; there is no team to inherit
      // from, and it travels with them when the running order changes.
      card.style.setProperty('--tc', p.color || soloColor(i));
      const rank = document.createElement('span');
      rank.className = 'player__rank';
      rank.dataset.rank = p.id;
      card.appendChild(rank);
    }

    if (KEYS[team][i]) {
      const key = document.createElement('span');
      key.className = 'player__key';
      key.textContent = KEYS[team][i];
      card.appendChild(key);
    }
    frag.appendChild(card);
  });

  const add = document.createElement('button');
  add.className = 'addPlayer';
  add.dataset.add = team;
  add.innerHTML = '<b>+</b>เพิ่มผู้เล่น';
  frag.appendChild(add);

  host.appendChild(frag);
}

function render() {
  wearTheme();
  const s = evaluate(state);
  const solo = s.mode === 'solo';

  document.body.classList.toggle('solo', solo);
  document.body.classList.toggle('track', Boolean(s.track));
  $('soloWrap').hidden = !solo;
  $('teamRosters').hidden = solo;

  for (const key of rosterKeys()) {
    const sig = rosterSignature(key);
    // Rebuilding mid-drag would delete the card the operator is holding.
    // The signature stays stale, so the rebuild happens the moment they drop.
    if (sig !== rosterSig[key] && !isSorting()) {
      rosterSig[key] = sig;
      buildRoster(key);
    }
    rosterOf(state, key).forEach((p) => {
      const el = document.querySelector(`[data-pts="${p.id}"]`);
      // setFigures, not textContent: a plain assignment here would throw away
      // the figure cells buildRoster put in and let the number breathe again
      // the first time it changed.
      if (el) setFigures(el, p.points);
    });
  }

  if (solo) renderSolo(s);
  else renderTeams(s);

  $('matchLabel').textContent = `แมตช์ ${state.matchNo}`;
  renderRulesPlate(s);
  $('undoBtn').disabled = !net.logCanUndo(undoable);
  renderWinner(s);

  // Writing back a change that came from another screen would ping-pong forever.
  //
  // Not gated on being signed in: the score has to be written whoever is at
  // the keyboard, because it is written to this machine and nowhere else.
  // api.js decides what, if anything, goes on to Firestore.
  if (!booting && !applyingRemote) {
    const shape = shapeSignature();
    const scoresOnly = shape === lastShape;
    lastShape = shape;
    net.saveMatch(state, scoresOnly ? scoreMap() : null);
  }
}

/**
 * Everything about the match except the numbers. Built from ids and lengths
 * rather than the values themselves so it stays cheap to compute on every
 * tap — photos are hundreds of kilobytes and must never be stringified here.
 */
function shapeSignature() {
  const r = state.rules;
  const roster = (key) =>
    rosterOf(state, key)
      .map((p) => `${p.id}:${p.name}:${p.photo.length}`)
      .join(',');
  return [
    state.mode,
    state.matchNo,
    state.sound ? 1 : 0,
    r.target,
    r.deuce ? 1 : 0,
    r.cap,
    r.track ? 1 : 0,
    state.teams.a.name,
    state.teams.a.color,
    state.teams.b.name,
    state.teams.b.color,
    roster('a'),
    roster('b'),
    roster('solo'),
  ].join('|');
}

function scoreMap() {
  const out = {};
  for (const key of ['a', 'b', 'solo']) {
    for (const p of rosterOf(state, key)) out[p.id] = p.points;
  }
  return out;
}

/**
 * Write a number as fixed-width figure cells.
 *
 * Neither display face — Chakra Petch nor Kanit — ships tabular figures, so
 * `font-variant-numeric: tabular-nums` has nothing to switch on and a score
 * changes width as it counts: measured on the live board, the score's edge
 * walks 40 px between 10 and 11. Each digit gets a cell one `ch` wide instead.
 * `ch` is the advance of "0", which is the widest figure in both faces, so
 * nothing is clipped and the typeface is left exactly as the theme chose it.
 *
 * สกอร์แบทเทิล leans on these cells for a second job: each one is a flip-board
 * tile, which only works because every digit already owns a box of its own.
 */
function setFigures(el, value) {
  const text = String(value);
  if (el.dataset.figures === text) return;
  el.dataset.figures = text;
  el.textContent = '';
  for (const ch of text) {
    if (ch >= '0' && ch <= '9') {
      const cell = document.createElement('i');
      cell.textContent = ch;
      el.append(cell);
    } else {
      el.append(ch);
    }
  }
}

function bumpScore(el, value) {
  if (el.dataset.figures === String(value)) return;
  setFigures(el, value);
  el.classList.add('pop');
  setTimeout(() => el.classList.remove('pop'), 200);
}

const highScore = (s) => (s.mode === 'solo' ? s.top : Math.max(s.a, s.b));

/**
 * How far apart two scores must be before the seam is pinned to one edge.
 * With no target to measure against, it scales to the match so far.
 */
function seamSpan(s) {
  return s.track ? Math.max(5, highScore(s) * 0.6) : Math.max(3, state.rules.target * 0.6);
}

const clampUnit = (v) => Math.max(-1, Math.min(1, v));

function renderTeams(s) {
  for (const team of ['a', 'b']) {
    const t = state.teams[team];
    const up = team === 'a' ? 'A' : 'B';
    document.documentElement.style.setProperty(`--${team}`, t.color);
    $(`name${up}`).textContent = t.name;
    bumpScore($(`score${up}`), team === 'a' ? s.a : s.b);

    const mp = team === 'a' ? s.matchPointA : s.matchPointB;
    const label = s.winner === team ? 'ชนะ' : mp ? 'แมตช์พอยต์' : '';
    const stateEl = $(`state${up}`);
    if (stateEl.dataset.label !== label) {
      stateEl.dataset.label = label;
      stateEl.innerHTML = label ? `<i></i><b>${label}</b><i></i>` : '';
    }
    stateEl.classList.toggle('on', Boolean(label));
    stateEl.classList.toggle('mp', mp);
    document.querySelector(`.team--${team}`).classList.toggle('mp', mp);
  }

  arena.setAlert(
    s.matchPointA && s.matchPointB ? 'both' : s.matchPointA ? 'a' : s.matchPointB ? 'b' : null
  );
  arena.setColors(state.teams.a.color, state.teams.b.color);
  arena.setSeam(clampUnit((s.a - s.b) / seamSpan(s)));
  const top = Math.max(s.a, s.b, 1);
  arena.setEnergy(s.a / top, s.b / top);
}

function renderSolo(s) {
  const order = new Map(s.ranked.map((p, i) => [p.id, i]));
  const showRank = s.top > 0;

  for (const p of state.solo.players) {
    const card = document.querySelector(`#rosterSolo .player[data-id="${p.id}"]`);
    if (!card) continue;
    const rankEl = card.querySelector('.player__rank');
    if (rankEl) rankEl.textContent = showRank ? `#${(order.get(p.id) ?? 0) + 1}` : '';
    card.classList.toggle('player--lead', p.id === s.leaderId);
    card.classList.toggle('player--mp', s.matchPoints.has(p.id));
    card.classList.toggle('player--won', s.winner === p.id);
  }

  // The arena still tells one story: the leader pushing the runner-up back.
  const lead = s.ranked[0];
  const second = s.ranked[1];
  arena.setColors(
    lead ? colorOf('solo', lead.id) : '#3B6BFF',
    second ? colorOf('solo', second.id) : '#FF4438'
  );
  arena.setSeam(clampUnit(((lead?.points ?? 0) - (second?.points ?? 0)) / seamSpan(s)));
  const top = Math.max(s.top, 1);
  arena.setEnergy(1, (second?.points ?? 0) / top || 0.45);

  const flagged = [...s.matchPoints];
  arena.setAlert(
    flagged.length > 1 ? 'both' : flagged.length === 1 ? (flagged[0] === lead?.id ? 'a' : 'b') : null
  );
}

function renderRulesPlate(s) {
  const target = $('targetLabel');
  const word = $('targetWord');
  const deuceEl = $('deuceLabel');

  // With no finish line there is nothing to count towards — so the plate
  // counts what has happened instead. One point is one thing somebody won, so
  // the running total IS how many have been played, which is the thing the
  // floor keeps asking about between takes. The unit comes from the game:
  // intro counts ข้อ, another game might count ลูก or รอบ.
  if (s.track) {
    target.hidden = false;
    deuceEl.hidden = false;
    target.textContent = s.played;
    word.textContent = `${state.game.unit}แล้ว`;
    deuceEl.textContent = 'นับคะแนนอย่างเดียว';
    deuceEl.classList.remove('live');
    return;
  }
  target.hidden = false;
  deuceEl.hidden = false;
  target.textContent = state.rules.target;
  word.textContent = 'แต้มชนะ';
  deuceEl.textContent = state.rules.deuce ? (s.deuceActive ? 'ดิวส์' : 'ดิวส์ เปิด') : 'ดิวส์ ปิด';
  deuceEl.classList.toggle('live', s.deuceActive);
}

function renderWinner(s) {
  const showWin = s.key && s.key !== dismissedWinKey;
  document.body.classList.toggle('won', Boolean(showWin));
  if (!showWin) {
    if (!s.key) lastWinKey = null;
    return;
  }
  const color =
    s.mode === 'solo' ? colorOf('solo', s.winner) : state.teams[s.winner].color;
  $('winnerName').textContent = s.winnerName;
  setFigures(
    $('winnerScore'),
    s.mode === 'solo' ? `${s.top} – ${s.ranked[1]?.points ?? 0}` : `${s.a} – ${s.b}`
  );
  $('winner').style.setProperty('--wc', color);
  if (s.key !== lastWinKey) {
    lastWinKey = s.key;
    arena.burst(color);
    if (state.sound) sfx.win();
  }
}

/* ── roster interaction ────────────────────────────────── */

document.querySelector('.board').addEventListener('click', (e) => {
  const editId = e.target.closest('[data-edit]')?.dataset.edit;
  const minusId = e.target.closest('[data-minus]')?.dataset.minus;
  const addTeam = e.target.closest('[data-add]')?.dataset.add;
  const card = e.target.closest('.player');

  if (addTeam) return openPlayerSheet(addTeam, null);
  if (editId) {
    e.stopPropagation();
    return openPlayerSheet(card.dataset.team, editId);
  }
  if (minusId) {
    e.stopPropagation();
    return award(card.dataset.team, minusId, -1);
  }
  if (e.target.closest('[data-grip]')) return e.stopPropagation();
  if (card) award(card.dataset.team, card.dataset.id, 1, card);
});

/* ── running order ─────────────────────────────────────── */

/**
 * Drag a card to change the running order.
 *
 * Pointer events rather than HTML5 drag-and-drop: the operator works from an
 * iPad and iOS has never supported that API. A touch may only start a drag
 * from the grip, because the board scrolls on a short screen and a swipe that
 * began on a card has to stay a scroll. A mouse has a wheel for that, so it
 * can pick the card up anywhere.
 *
 * A card is only ever moved among its own roster element's children, and that
 * is the whole of the "same team only" rule — team A and team B are separate
 * elements, so there is nowhere else for a card to go.
 */

/** How far the pointer must travel before a tap becomes a drag. */
const DRAG_SLOP = 9;

const sorting = { card: null, host: null, key: null, id: 0, grabX: 0, grabY: 0, baseX: 0, baseY: 0, moved: false };

const isSorting = () => Boolean(sorting.card);

/** Set after a drag so the click it ends with doesn't also score a point. */
let swallowClickUntil = 0;

const cardsIn = (host) => [...host.querySelectorAll('.player')];

/** Where the card sits with its drag transform taken off. */
function restingRect(el) {
  const had = el.style.transform;
  el.style.transform = 'none';
  const box = el.getBoundingClientRect();
  el.style.transform = had;
  return box;
}

function setRoster(key, players) {
  if (key === 'solo') state.solo.players = players;
  else state.teams[key].players = players;
}

/**
 * How many cards the pointer has travelled past, counted in reading order.
 * Cards wrap onto more than one row, so a card is behind the pointer when the
 * pointer is on a later row, or on the same row and past the card's middle.
 */
function dropIndex(px, py) {
  let index = 0;
  for (const el of cardsIn(sorting.host)) {
    if (el === sorting.card) continue;
    const r = el.getBoundingClientRect();
    if (py > r.bottom || (py >= r.top && px > r.left + r.width / 2)) index++;
  }
  return index;
}

/** Move the held card to `index` and slide the cards it displaced. */
function applyOrder(index) {
  const all = cardsIn(sorting.host);
  if (all.indexOf(sorting.card) === index) return;
  const others = all.filter((el) => el !== sorting.card);
  const before = new Map(others.map((el) => [el, el.getBoundingClientRect()]));

  sorting.host.insertBefore(sorting.card, others[index] || sorting.host.querySelector('.addPlayer'));

  // Clear any shuffle still in flight first, so the rects read below are the
  // real resting places rather than one frame of the last animation.
  for (const el of others) {
    el.style.transition = 'none';
    el.style.transform = '';
  }
  const after = new Map(others.map((el) => [el, el.getBoundingClientRect()]));

  // Start each displaced card where it just was, then let it travel.
  for (const el of others) {
    const was = before.get(el);
    const now = after.get(el);
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (dx || dy) el.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  void sorting.host.offsetWidth; // one reflow commits those as the start state
  for (const el of others) {
    el.style.transition = '';
    el.style.transform = '';
  }

  // The held card now rests somewhere else; re-anchor it so it stays under
  // the pointer instead of jumping by the width of a card.
  const rest = restingRect(sorting.card);
  sorting.baseX = rest.left;
  sorting.baseY = rest.top;
}

function startSort(e) {
  if (isSorting() || e.button > 0) return;
  const card = e.target.closest('.player');
  if (!card || e.target.closest('[data-edit], [data-minus]')) return;
  // Touch and pen have to grab the grip; a swipe over the card body is a scroll.
  if (e.pointerType !== 'mouse' && !e.target.closest('[data-grip]')) return;
  const host = card.parentElement;
  if (cardsIn(host).length < 2) return; // nothing to trade places with
  if (!requireSetup()) return;

  const box = card.getBoundingClientRect();
  sorting.card = card;
  sorting.host = host;
  sorting.key = card.dataset.team;
  sorting.id = e.pointerId;
  sorting.grabX = e.clientX - box.left;
  sorting.grabY = e.clientY - box.top;
  sorting.baseX = box.left;
  sorting.baseY = box.top;
  sorting.moved = false;
  // Keeps the moves coming even when the pointer outruns the card. Browsers
  // throw here for a pointer that has already gone; losing capture is
  // survivable, dropping the drag is not.
  try {
    card.setPointerCapture(e.pointerId);
  } catch {
    /* no capture: the window listeners still see the moves */
  }
}

function moveSort(e) {
  if (!isSorting() || e.pointerId !== sorting.id) return;

  if (!sorting.moved) {
    const dx = e.clientX - sorting.grabX - sorting.baseX;
    const dy = e.clientY - sorting.grabY - sorting.baseY;
    if (Math.hypot(dx, dy) < DRAG_SLOP) return; // a tap that wobbled is still a tap
    sorting.moved = true;
    sorting.card.classList.add('is-dragging');
    sorting.host.classList.add('roster--sorting');
    document.body.classList.add('sorting');
  }

  e.preventDefault();
  applyOrder(dropIndex(e.clientX, e.clientY));
  sorting.card.style.transform = `translate(${e.clientX - sorting.grabX - sorting.baseX}px, ${
    e.clientY - sorting.grabY - sorting.baseY
  }px)`;
}

function endSort(e) {
  if (!isSorting() || (e && e.pointerId !== sorting.id)) return;
  const { card, host, key, moved } = sorting;
  try {
    card.releasePointerCapture(sorting.id);
  } catch {
    /* never captured, or already gone */
  }
  card.style.transform = '';
  card.classList.remove('is-dragging');
  host.classList.remove('roster--sorting');
  document.body.classList.remove('sorting');
  sorting.card = null;
  if (!moved) return;

  swallowClickUntil = performance.now() + 400;
  const order = cardsIn(host).map((el) => el.dataset.id);
  const list = rosterOf(state, key);
  const next = order.map((id) => list.find((p) => p.id === id)).filter(Boolean);
  // Anything unaccounted for means the DOM and the match disagree; the match
  // wins, and the rebuild below puts the cards back where it says they go.
  if (next.length === list.length && next.some((p, i) => p !== list[i])) setRoster(key, next);
  rosterSig[key] = null;
  render();
}

/** Put the cards back the way the match has them and forget the drag. */
function cancelSort() {
  if (!isSorting()) return;
  const key = sorting.key;
  sorting.moved = false;
  endSort();
  rosterSig[key] = null;
  render();
}

/** Move one player a single place, for anyone working without a pointer. */
function nudgeOrder(key, id, step) {
  if (!requireSetup()) return;
  const list = rosterOf(state, key);
  const from = list.findIndex((p) => p.id === id);
  const to = from + step;
  if (from === -1 || to < 0 || to >= list.length) return;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  setRoster(key, next);
  render();
  // The rebuild replaced the node, so hand focus back to the card that moved.
  document.querySelector(`.player[data-id="${id}"]`)?.focus();
}

$('board').addEventListener('pointerdown', startSort);
window.addEventListener('pointermove', moveSort);
window.addEventListener('pointerup', endSort);
window.addEventListener('pointercancel', endSort);

// A drag ends in a click on the card underneath. Catch it before the board's
// own handler turns the drop into a point nobody scored.
document.addEventListener(
  'click',
  (e) => {
    if (performance.now() > swallowClickUntil) return;
    swallowClickUntil = 0;
    e.stopPropagation();
    e.preventDefault();
  },
  true
);

/* ── player sheet ──────────────────────────────────────── */

const sheet = $('playerSheet');
let editing = { team: 'a', id: null };

function openPlayerSheet(team, id) {
  if (!requireSetup()) return;
  const existing = id ? playerById(team, id) : null;
  editing = { team, id };
  if (existing) {
    sheet.showModal();
    showEditPane(existing);
  } else {
    showPickPane();
    sheet.showModal();
  }
}

/** Choosing from the database — the usual way someone joins a match. */
function showPickPane() {
  $('sheetTitle').textContent = 'เลือกผู้เล่น';
  $('pickPane').hidden = false;
  $('editPane').hidden = true;
  $('deletePlayer').hidden = true;
  $('newPerson').hidden = false;
  $('savePlayer').hidden = true;
  $('cancelPlayer').textContent = 'ปิด';
  renderLibrary();
}

/** Creating someone new, or correcting a player already in the match. */
function showEditPane(existing) {
  $('sheetTitle').textContent = existing ? 'แก้ไขผู้เล่น' : 'เพิ่มคนใหม่';
  $('pickPane').hidden = true;
  $('editPane').hidden = false;
  $('deletePlayer').hidden = !existing;
  $('newPerson').hidden = true;
  $('savePlayer').hidden = false;
  $('cancelPlayer').textContent = 'ยกเลิก';
  $('playerName').value = existing?.name || '';
  if (existing?.photo) loadCropSource(existing.photo);
  else clearCrop();
  setTimeout(() => $('playerName').focus(), 40);
}

$('newPerson').addEventListener('click', () => showEditPane(null));

/* ── crop ──────────────────────────────────────────────────
   The operator frames the shot here: drag to pan, scroll or
   drag the slider to zoom. What sits inside the circle is
   exactly what gets exported.
   ───────────────────────────────────────────────────────── */

const cropBox = $('cropBox');
const cropImg = $('cropImg');
const cropZoom = $('cropZoom');
const OUT_SIZE = 512;

const crop = { src: '', natW: 0, natH: 0, base: 1, zoom: 1, x: 0, y: 0 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const boxSize = () => cropBox.getBoundingClientRect().width || 260;

function clearCrop() {
  crop.src = '';
  crop.zoom = 1;
  crop.x = crop.y = 0;
  cropImg.hidden = true;
  cropImg.removeAttribute('src');
  $('cropEmpty').hidden = false;
  $('removePhoto').hidden = true;
  $('cropEmptyLabel').textContent = 'เลือกไฟล์จากเครื่อง';
  $('cropHint').hidden = true;
  cropZoom.disabled = true;
  cropZoom.value = '1';
}

function loadCropSource(src) {
  crop.src = src;
  crop.zoom = 1;
  crop.x = crop.y = 0;
  cropImg.hidden = false;
  cropImg.src = src;
  $('cropEmpty').hidden = true;
  $('removePhoto').hidden = false;
  $('cropHint').hidden = false;
  cropZoom.disabled = false;
  cropZoom.value = '1';
  const apply = () => {
    crop.natW = cropImg.naturalWidth;
    crop.natH = cropImg.naturalHeight;
    layoutCrop();
  };
  if (cropImg.complete && cropImg.naturalWidth) apply();
  else cropImg.onload = apply;
}

function layoutCrop() {
  if (!crop.src || !crop.natW) return;
  const box = boxSize();
  crop.base = Math.max(box / crop.natW, box / crop.natH); // cover
  const k = crop.base * crop.zoom;
  const w = crop.natW * k;
  const h = crop.natH * k;
  const maxX = Math.max(0, (w - box) / 2);
  const maxY = Math.max(0, (h - box) / 2);
  crop.x = clamp(crop.x, -maxX, maxX);
  crop.y = clamp(crop.y, -maxY, maxY);
  cropImg.style.width = `${w}px`;
  cropImg.style.height = `${h}px`;
  cropImg.style.transform = `translate(calc(-50% + ${crop.x}px), calc(-50% + ${crop.y}px))`;
}

function setZoom(z) {
  const next = clamp(z, 1, 4);
  const ratio = next / crop.zoom;
  crop.x *= ratio;
  crop.y *= ratio;
  crop.zoom = next;
  cropZoom.value = String(next);
  layoutCrop();
}

/** Render the circle's contents at OUT_SIZE, matching the on-screen framing exactly. */
function exportCrop() {
  if (!crop.src || !crop.natW) return '';
  const box = boxSize();
  const scale = OUT_SIZE / box;
  const k = crop.base * crop.zoom * scale;
  const w = crop.natW * k;
  const h = crop.natH * k;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = OUT_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cropImg, (OUT_SIZE - w) / 2 + crop.x * scale, (OUT_SIZE - h) / 2 + crop.y * scale, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Cap the source before cropping so a 48 MP phone photo doesn't sit in memory. */
async function prepareSource(file, max = 1400) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.9);
}

let dragFrom = null;

cropBox.addEventListener('pointerdown', (e) => {
  if (!crop.src) return;
  dragFrom = { x: e.clientX, y: e.clientY };
  cropBox.setPointerCapture(e.pointerId);
});

cropBox.addEventListener('pointermove', (e) => {
  if (!dragFrom) return;
  crop.x += e.clientX - dragFrom.x;
  crop.y += e.clientY - dragFrom.y;
  dragFrom = { x: e.clientX, y: e.clientY };
  layoutCrop();
});

for (const evt of ['pointerup', 'pointercancel']) {
  cropBox.addEventListener(evt, () => {
    dragFrom = null;
  });
}

cropBox.addEventListener(
  'wheel',
  (e) => {
    if (!crop.src) return;
    e.preventDefault();
    setZoom(crop.zoom * (e.deltaY < 0 ? 1.09 : 1 / 1.09));
  },
  { passive: false }
);

cropZoom.addEventListener('input', () => setZoom(parseFloat(cropZoom.value)));

$('cropEmpty').addEventListener('click', () => $('photoInput').click());
$('avatarPick').addEventListener('click', () => $('photoInput').click());

$('photoInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  loadCropSource(await prepareSource(file));
});

$('removePhoto').addEventListener('click', clearCrop);

$('playerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('playerName').value.trim();
  if (!name) return;
  const photo = exportCrop();
  if (editing.id) {
    const p = playerById(editing.team, editing.id);
    p.name = name;
    p.photo = photo;
  } else {
    const p = makePlayer(name);
    p.photo = photo;
    joinRoster(editing.team, p);
  }
  sheet.close();
  render();

  // Anyone typed in once joins the database, so the next taping starts full.
  net
    .library('add', { name, photo }, { cast, hidden: hiddenPhotos })
    .then((next) => {
      cast = next.cast;
      hiddenPhotos = next.hidden;
    })
    .catch(() => {
      /* the match is already saved; the entry can be added again later */
    });
});

$('cancelPlayer').addEventListener('click', () => sheet.close());

$('deletePlayer').addEventListener('click', () => {
  const p = playerById(editing.team, editing.id);
  if (!p) return;
  const where = editing.team === 'solo' ? 'การแข่ง' : state.teams[editing.team].name;
  if (!confirm(`ลบ ${p.name} ออกจาก${where}?`)) return;
  if (editing.team === 'solo') {
    state.solo.players = state.solo.players.filter((x) => x.id !== editing.id);
  } else {
    state.teams[editing.team].players = state.teams[editing.team].players.filter(
      (x) => x.id !== editing.id
    );
  }
  sheet.close();
  render();
});

/* ── settings drawer ───────────────────────────────────── */

function openDrawer(open) {
  document.body.classList.toggle('drawer-open', open);
  $('drawer').setAttribute('aria-hidden', String(!open));
  if (open) $('inputNameA').focus();
}

$('settingsBtn').addEventListener('click', () => requireSetup() && openDrawer(true));
$('closeDrawer').addEventListener('click', () => openDrawer(false));
$('scrim').addEventListener('click', () => openDrawer(false));

// The unit shows up on camera, so an empty box must still read as something.
// Falling back to the neutral word beats falling back to one game's vocabulary.
$('inputGameName').addEventListener('input', (e) => {
  state.game.name = e.target.value;
  render();
});

$('inputGameUnit').addEventListener('input', (e) => {
  state.game.unit = e.target.value.trim() || defaultGame().unit;
  render();
});

for (const team of ['a', 'b']) {
  const up = team === 'a' ? 'A' : 'B';
  const input = $(`inputName${up}`);
  input.addEventListener('input', () => {
    state.teams[team].name = input.value || (team === 'a' ? 'ทีมซ้าย' : 'ทีมขวา');
    render();
  });

  const host = $(`swatch${up}`);
  SWATCHES.forEach((hex) => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.type = 'button';
    b.style.background = hex;
    b.style.color = hex;
    b.dataset.hex = hex;
    b.setAttribute('aria-label', hex);
    b.addEventListener('click', () => {
      state.teams[team].color = hex;
      syncDrawer();
      render();
    });
    host.appendChild(b);
  });
}

$('inputTarget').addEventListener('input', () => {
  const v = parseInt($('inputTarget').value, 10);
  state.rules.target = Number.isFinite(v) ? Math.min(999, Math.max(1, v)) : 1;
  dismissedWinKey = null;
  render();
});

document.querySelectorAll('[data-step]').forEach((btn) =>
  btn.addEventListener('click', () => {
    state.rules.target = Math.min(999, Math.max(1, state.rules.target + +btn.dataset.step));
    dismissedWinKey = null;
    syncDrawer();
    render();
  })
);

document.querySelectorAll('[data-cap]').forEach((btn) =>
  btn.addEventListener('click', () => {
    const next = state.rules.cap + +btn.dataset.cap;
    state.rules.cap = next <= 0 ? 0 : Math.min(999, Math.max(2, next));
    dismissedWinKey = null;
    syncDrawer();
    render();
  })
);

$('inputCap').addEventListener('input', () => {
  const v = parseInt($('inputCap').value, 10);
  state.rules.cap = Number.isFinite(v) && v > 0 ? Math.min(999, Math.max(2, v)) : 0;
  dismissedWinKey = null;
  render();
});

document.querySelectorAll('#modePick button').forEach((btn) =>
  btn.addEventListener('click', () => {
    if (state.mode === btn.dataset.mode) return;
    state.mode = btn.dataset.mode;
    dismissedWinKey = lastWinKey = null;
    rosterSig.a = rosterSig.b = rosterSig.solo = null;
    syncDrawer();
    render();
  })
);

document.querySelectorAll('#trackPick button').forEach((btn) =>
  btn.addEventListener('click', () => {
    state.rules.track = btn.dataset.track === '1';
    dismissedWinKey = lastWinKey = null;
    syncDrawer();
    render();
  })
);

$('inputDeuce').addEventListener('change', () => {
  state.rules.deuce = $('inputDeuce').checked;
  dismissedWinKey = null;
  syncDrawer();
  render();
});

$('resetScores').addEventListener('click', () => {
  newMatch();
  openDrawer(false);
});

$('resetAll').addEventListener('click', () => {
  if (!confirm('ลบผู้เล่นทั้งหมด ล้างประวัติการให้แต้ม และตั้งกติกากลับค่าเริ่มต้น?')) return;
  state = reset();
  net.logClear();
  dismissedWinKey = lastWinKey = null;
  rosterSig.a = rosterSig.b = rosterSig.solo = null;
  syncDrawer();
  render();
  openDrawer(false);
});

function syncDrawer() {
  const solo = state.mode === 'solo';
  const track = Boolean(state.rules.track);

  document
    .querySelectorAll('#modePick button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
  document
    .querySelectorAll('#trackPick button')
    .forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.track === '1') === track)));

  // Nothing in the rules group means anything without a finish line.
  $('rulesGroup').hidden = track;
  $('formatHint').textContent = track
    ? 'นับคะแนนไปเรื่อย ๆ ไม่มีผู้ชนะ ไม่มีแมตช์พอยต์ เหมาะกับช่วงสะสมแต้ม'
    : solo
      ? 'ทุกคนแข่งกันเอง คนแรกที่ถึงแต้มชนะเป็นผู้ชนะ'
      : 'สองทีม คะแนนทีมคือผลรวมของทุกคนในทีม';

  $('inputGameName').value = state.game.name;
  $('inputGameUnit').value = state.game.unit;
  $('inputNameA').value = state.teams.a.name;
  $('inputNameB').value = state.teams.b.name;
  $('inputTarget').value = state.rules.target;
  $('inputCap').value = state.rules.cap || 0;
  $('inputDeuce').checked = state.rules.deuce;
  $('capField').classList.toggle('off', !state.rules.deuce);
  for (const team of ['a', 'b']) {
    const up = team === 'a' ? 'A' : 'B';
    $(`swatch${up}`)
      .querySelectorAll('.swatch')
      .forEach((b) =>
        b.setAttribute(
          'aria-pressed',
          String(b.dataset.hex.toLowerCase() === state.teams[team].color.toLowerCase())
        )
      );
  }
}

/* ── match lifecycle ───────────────────────────────────── */

function newMatch() {
  for (const key of ['a', 'b', 'solo']) rosterOf(state, key).forEach((p) => (p.points = 0));
  state.matchNo += 1;
  dismissedWinKey = lastWinKey = null;
  render();
}

$('playAgain').addEventListener('click', newMatch);

$('editScore').addEventListener('click', () => {
  dismissedWinKey = evaluate(state).key;
  render();
});

/* ── rail ──────────────────────────────────────────────── */

$('undoBtn').addEventListener('click', undo);

$('soundBtn').addEventListener('click', () => {
  state.sound = !state.sound;
  $('soundBtn').setAttribute('aria-pressed', String(state.sound));
  // Whether this machine plays a sting is this machine's business, so it is
  // remembered whether or not anybody is signed in.
  net.saveMatch(state, scoreMap());
});

/* ── the log ───────────────────────────────────────────── */

const logSheet = $('logSheet');

const clockOf = (ms) =>
  new Date(ms).toLocaleTimeString('th-TH', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

function openLog() {
  renderLog();
  logSheet.showModal();
}

/**
 * Draw the log, newest first.
 *
 * Newest first because of when it gets opened: somebody has just tapped and
 * wants to check that tap, so the row they came for is the one under the
 * heading and nobody scrolls for it.
 *
 * Cancelled rows are kept but folded away behind a tick box. Shown by default
 * they would be most of what an operator reads on a bad night, and the
 * question they open this for is what the score IS; shown on request they are
 * the only way to answer what the score briefly SAID.
 */
function renderLog() {
  const unit = state.game.unit || 'แต้ม';
  const showUndone = $('logShowUndone').checked;
  const all = numberEntries(net.logEntries());
  const rows = showUndone ? all : all.filter((e) => !e.undone);
  const live = all.filter((e) => !e.undone).length;
  const cancelled = all.length - live;

  $('logCount').textContent = cancelled
    ? `${live} รายการ · ยกเลิกไป ${cancelled}`
    : `${live} รายการ`;
  $('logEmpty').hidden = all.length > 0;
  $('logCsv').disabled = all.length === 0;
  // Nothing to show and nothing to hide: the tick box is only a question once
  // something has been cancelled.
  $('logShowUndone').closest('.toggle').hidden = cancelled === 0 && !showUndone;

  const host = $('logList');
  host.textContent = '';
  host.hidden = rows.length === 0;
  if (!rows.length) return;

  const frag = document.createDocumentFragment();
  const head = document.createElement('div');
  head.className = 'logrow logrow--head';
  // The first column counts questions, so it wears the game's word for one.
  // The fourth is what that tap moved, which is a figure and not a question.
  for (const label of [`${unit}ที่`, 'เวลา', 'ใคร', 'ได้', 'คะแนน']) {
    const cell = document.createElement('span');
    cell.textContent = label;
    head.appendChild(cell);
  }
  frag.appendChild(head);

  let match = null;
  for (let i = rows.length - 1; i >= 0; i--) {
    const e = rows[i];
    if (e.match !== match) {
      match = e.match;
      const played = all.filter((x) => x.match === match && !x.undone).reduce((n, x) => n + x.delta, 0);
      const title = document.createElement('div');
      title.className = 'log__match';
      title.textContent = `แมตช์ ${match} · ${Math.max(0, played)} ${unit}`;
      frag.appendChild(title);
    }

    const row = document.createElement('div');
    row.className = 'logrow';
    if (e.undone) row.classList.add('logrow--undone');
    if (e.delta < 0) row.classList.add('logrow--minus');

    const no = document.createElement('span');
    no.className = 'logrow__no';
    no.textContent = e.no || '—';

    const time = document.createElement('span');
    time.className = 'logrow__time';
    time.textContent = clockOf(e.at);

    // The name is its own element rather than a bare text node so it can be
    // cut with an ellipsis: Thai wraps between characters, so a long name left
    // loose turns one row into five on a narrow window.
    const who = document.createElement('span');
    who.className = 'logrow__who';
    const name = document.createElement('b');
    name.textContent = e.who || '—';
    who.appendChild(name);
    if (e.side) {
      const side = document.createElement('em');
      side.textContent = e.side;
      who.appendChild(side);
    }

    const delta = document.createElement('span');
    delta.className = 'logrow__delta';
    // A real minus sign, as the minus control on the card uses. The CSV keeps
    // the hyphen, because a spreadsheet will not read U+2212 as a number.
    delta.textContent = e.delta > 0 ? `+${e.delta}` : `−${Math.abs(e.delta)}`;

    const after = document.createElement('span');
    after.className = 'logrow__after';
    after.textContent = e.team === 'solo' ? `${e.pts}` : `${e.a}–${e.b}`;

    row.append(no, time, who, delta, after);
    frag.appendChild(row);
  }

  host.appendChild(frag);
}

/** A filename the edit suite can find again: the board, then the day. */
function logFilename() {
  const name = (state.name || state.game.name || 'scoreboard').replace(/[\\/:*?"<>|]+/g, '-').trim();
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${name} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
}

$('logBtn').addEventListener('click', openLog);
$('logClose').addEventListener('click', () => logSheet.close());
$('logShowUndone').addEventListener('change', renderLog);

$('logCsv').addEventListener('click', () => {
  const blob = new Blob([toCsv(net.logEntries(), { unit: state.game.unit })], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = logFilename();
  a.click();
  // Revoked late: Safari has been known to cancel a download whose blob url
  // went away in the same tick the click fired.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});

$('cleanBtn').addEventListener('click', toggleClean);

function toggleClean() {
  const on = document.body.classList.toggle('clean');
  $('cleanBtn').setAttribute('aria-pressed', String(on));
}

$('fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});

/* ── keyboard ──────────────────────────────────────────── */

/** Prefer the physical key position; fall back to the character it produced. */
const isKey = (e, code, letter) => (e.code ? e.code === code : e.key.toUpperCase() === letter);

function slotFor(e, team) {
  if (e.code) {
    const i = CODES[team].indexOf(e.code);
    if (i !== -1) return i;
  }
  return KEYS[team].indexOf(e.key.toUpperCase());
}

window.addEventListener('keydown', (e) => {
  // Any open dialog takes the keyboard, not just the player sheet: a Q typed
  // over the log or the login box must never land a point on the board behind.
  const busy = e.target.matches?.('input, textarea') || document.querySelector('dialog[open]');
  if (busy) return;
  // The front door shares this page with the board. None of these keys mean
  // anything there, and L would open an empty log over the list of boards.
  if (document.body.classList.contains('on-home')) return;

  if ((e.metaKey || e.ctrlKey) && isKey(e, 'KeyZ', 'Z')) {
    e.preventDefault();
    return undo();
  }
  // Alt+← / Alt+→ walks the focused card along its own roster, so the running
  // order can be set without a pointer at all.
  if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const card = document.activeElement?.closest?.('.player');
    if (!card) return;
    e.preventDefault();
    return nudgeOrder(card.dataset.team, card.dataset.id, e.key === 'ArrowLeft' ? -1 : 1);
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (isKey(e, 'KeyH', 'H')) {
    e.preventDefault();
    return toggleClean();
  }
  if (isKey(e, 'KeyL', 'L')) {
    e.preventDefault();
    return openLog();
  }
  if (e.key === 'Escape') {
    if (isSorting()) return cancelSort();
    return openDrawer(false);
  }

  for (const team of rosterKeys()) {
    const i = slotFor(e, team);
    if (i === -1) continue;
    const p = rosterOf(state, team)[i];
    if (!p) return;
    e.preventDefault();
    const card = document.querySelector(`.player[data-id="${p.id}"]`);
    award(team, p.id, 1, card);
    return;
  }
});

/* ── the player database ───────────────────────────────── */

/**
 * One list, two sources: photos baked in from `photos/` at build time, and
 * people added here. An operator should never have to know which is which —
 * both are tappable and both are removable. Removing a baked-in photo hides
 * it, because a web page cannot delete a file that shipped with the build.
 */
function libraryEntries() {
  const gone = new Set(hiddenPhotos);
  const added = cast.map((c) => ({ id: c.id, name: c.name, photo: c.photo, kind: 'cast' }));
  const names = new Set(added.map((a) => a.name));
  const folder = PHOTOS.filter((p) => !gone.has(p.name) && !names.has(p.name)).map((p) => ({
    name: p.name,
    photo: p.url,
    kind: 'folder',
  }));
  return [...added, ...folder].sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

async function mutateLibrary(action, payload) {
  try {
    const next = await net.library(action, payload, { cast, hidden: hiddenPhotos });
    cast = next.cast;
    hiddenPhotos = next.hidden;
    renderLibrary();
  } catch (e) {
    alert(`แก้รายชื่อไม่สำเร็จ: ${e.message}`);
  }
}

function renderLibrary() {
  const host = $('castList');
  host.textContent = '';
  const people = libraryEntries();

  // The list stays on screen while empty — hiding it is how a feature ships
  // that nobody can find.
  $('castEmpty').hidden = people.length > 0;
  $('castHint').hidden = people.length === 0;

  const restore = $('restoreHidden');
  restore.hidden = hiddenPhotos.length === 0;
  restore.textContent = `คืนรูปที่ลบไป (${hiddenPhotos.length})`;

  for (const person of people) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'lib__item';
    card.title = `ใส่ ${person.name} ลงการแข่ง`;

    const ava = document.createElement('span');
    ava.className = 'lib__ava';
    if (person.photo) {
      const img = document.createElement('img');
      img.src = person.photo;
      img.alt = '';
      ava.appendChild(img);
    } else ava.textContent = person.name.slice(0, 1);

    const label = document.createElement('span');
    label.className = 'lib__name';
    label.textContent = person.name;

    const drop = document.createElement('span');
    drop.className = 'lib__drop';
    drop.textContent = '×';
    drop.title = 'ลบออกจากรายชื่อ';
    drop.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!confirm(`ลบ ${person.name} ออกจากรายชื่อผู้เล่น?`)) return;
      if (person.kind === 'cast') mutateLibrary('remove', { id: person.id });
      else mutateLibrary('hide', { name: person.name });
    });

    card.append(ava, label, drop);
    card.addEventListener('click', () => {
      const p = makePlayer(person.name);
      p.photo = person.photo;
      joinRoster(editing.team, p);
      sheet.close();
      render();
    });
    host.appendChild(card);
  }
}

$('restoreHidden').addEventListener('click', () => mutateLibrary('unhideAll', {}));

/* ── presets ───────────────────────────────────────────── */

function renderPresets() {
  const host = $('presetList');
  host.textContent = '';
  if (!presets.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'ยังไม่มีชุดที่บันทึกไว้';
    host.appendChild(empty);
    return;
  }

  for (const preset of presets) {
    const row = document.createElement('div');
    row.className = 'preset';

    const name = document.createElement('span');
    name.className = 'preset__name';
    name.textContent = preset.name;

    const meta = document.createElement('span');
    meta.className = 'preset__meta';
    // A solo preset keeps its line-up in `solo`, a team preset in `teams`.
    // Counting only the teams made every solo card read "0 คน".
    const count =
      preset.mode === 'solo'
        ? preset.solo?.length || 0
        : (preset.teams?.a?.players?.length || 0) + (preset.teams?.b?.players?.length || 0);
    meta.textContent = `${count} คน · ${preset.rules?.target ?? '?'} แต้ม`;

    const use = document.createElement('button');
    use.className = 'btn';
    use.type = 'button';
    use.textContent = 'ใช้';
    use.addEventListener('click', () => loadPreset(preset));

    const del = document.createElement('button');
    del.className = 'btn btn--danger';
    del.type = 'button';
    del.textContent = 'ลบ';
    del.addEventListener('click', async () => {
      if (!confirm(`ลบชุด "${preset.name}"?`)) return;
      presets = await net.deletePreset(preset.id, presets);
      renderPresets();
    });

    row.append(name, meta, use, del);
    host.appendChild(row);
  }
}

function snapshotTeam(team) {
  return {
    name: team.name,
    color: team.color,
    players: team.players.map((p) => ({ name: p.name, photo: p.photo })),
  };
}

const snapshotSolo = () => state.solo.players.map((p) => ({ name: p.name, photo: p.photo, color: p.color }));

$('savePresetBtn').addEventListener('click', async () => {
  if (!requireSetup()) return;
  const field = $('presetName');
  const name = field.value.trim();
  if (!name) {
    field.focus();
    return;
  }
  try {
    presets = await net.savePreset(
      {
        name,
        mode: state.mode,
        // A show's look is part of the show, so it rides along with its
        // line-up and rules rather than having to be picked again every tape.
        theme: state.theme,
        rules: { ...state.rules },
        teams: { a: snapshotTeam(state.teams.a), b: snapshotTeam(state.teams.b) },
        solo: snapshotSolo(),
      },
      presets
    );
    field.value = '';
    renderPresets();
  } catch (e) {
    alert(`บันทึกชุดไม่สำเร็จ: ${e.message}`);
  }
});

function loadPreset(preset) {
  if (!requireSetup()) return;
  if (!confirm(`โหลดชุด "${preset.name}"? คะแนนปัจจุบันจะถูกล้าง`)) return;
  const build = (side) => {
    const src = preset.teams?.[side] || {};
    return {
      name: src.name || (side === 'a' ? 'ทีมซ้าย' : 'ทีมขวา'),
      color: src.color || defaults().teams[side].color,
      players: (src.players || []).map((p) => {
        const made = makePlayer(p.name);
        made.photo = p.photo || '';
        return made;
      }),
    };
  };
  const revive = (list) => {
    const out = [];
    for (const p of list || []) {
      const made = makePlayer(p.name);
      made.photo = p.photo || '';
      // An older preset has no colours saved; hand out what is still free.
      made.color = p.color || freeSoloColor(out);
      out.push(made);
    }
    return out;
  };

  state = hydrate({
    matchNo: state.matchNo + 1,
    sound: state.sound,
    mode: preset.mode || 'team',
    rules: { ...defaults().rules, ...preset.rules },
    teams: { a: build('a'), b: build('b') },
    solo: { players: revive(preset.solo) },
  });
  dismissedWinKey = lastWinKey = null;
  rosterSig.a = rosterSig.b = rosterSig.solo = null;
  syncDrawer();
  render();
  openDrawer(false);
}

/* ── control access ────────────────────────────────────── */

async function askForCode() {
  if (!(await unlock())) return false;
  applyAccess();
  render();
  return true;
}

$('lockBtn').addEventListener('click', async () => {
  if (net.api.authed) {
    await net.logout();
    applyAccess();
    render();
  } else if (await askForCode()) {
    // Straight into the drawer. Nobody unlocks a board to admire the lock —
    // the only thing the code buys is the setup panel, and while the board is
    // locked the button that opens it is hidden, so without this they would
    // type the code and then have to hunt for a button that was not there a
    // second ago.
    openDrawer(true);
  }
});

function applyAccess() {
  const label = $('modeLabel');
  if (net.api.degraded) {
    // Firestore keeps its own on-disk copy, so reaching here means worse than
    // a flaky connection. Say it out loud rather than let the operator find
    // out when an edit fails to travel.
    label.hidden = false;
    label.textContent = 'ต่อฐานข้อมูลไม่ได้ — ใช้สำเนาในเครื่องนี้';
  } else if (net.api.notListed) {
    // The code was right. Retyping it will not help, so do not let the screen
    // imply that it might.
    label.hidden = false;
    label.textContent = 'บัญชีกลางยังไม่อยู่ใน allowlist';
  } else {
    label.hidden = true;
  }
  $('lockBtn').hidden = false;
  $('lockBtn').textContent = net.api.authed ? 'ล็อก' : 'ปลดล็อก';
  document.body.classList.toggle('locked', !net.api.authed);
}

/* ── boot ──────────────────────────────────────────────── */

(async () => {
  // One code box serves both pages, so it is wired before the route is read.
  startGate();

  // No board id in the URL means the front door, not a scoreboard. The two
  // share one page because Vite builds a single entry; the route decides.
  if (!net.boardIdFromUrl()) {
    await net.whenReady();
    await startHome();
    return;
  }

  const data = await net.bootstrap(defaults);

  if (net.api.missing) {
    document.body.classList.add('on-home');
    $('board').hidden = true;
    $('home').hidden = false;
    $('homeSay').textContent = 'ไม่พบกระดานนี้ อาจถูกลบไปแล้ว หรือลิงก์พิมพ์ผิด';
    $('homeSay').className = 'home__say home__say--bad';
    await startHome();
    return;
  }

  // index.html ships the board hidden so the front door never opens with a
   // flash of a scoreboard. This is the one place that says otherwise.
  $('board').hidden = false;

  state = hydrate(data.match);
  presets = data.presets || [];
  cast = data.cast || [];
  hiddenPhotos = data.hidden || [];

  net.onSaveError((msg) => {
    const label = $('modeLabel');
    label.hidden = false;
    label.textContent = `บันทึกไม่ขึ้น server (${msg})`;
  });

  net.subscribe({
    match: (msg) => {
      state = hydrate(msg.match);
      rosterSig.a = rosterSig.b = rosterSig.solo = null;
      applyingRemote = true;
      syncDrawer();
      render();
      applyingRemote = false;
    },
    presets: (msg) => {
      presets = msg.presets;
      renderPresets();
    },
    scores: (msg) => {
      for (const key of ['a', 'b', 'solo']) {
        for (const p of rosterOf(state, key)) {
          const next = msg.scores?.[p.id];
          if (Number.isFinite(next)) p.points = next;
        }
      }
      applyingRemote = true;
      render();
      applyingRemote = false;
    },
    library: (msg) => {
      cast = msg.cast;
      hiddenPhotos = msg.hidden || [];
      if (sheet.open && !$('pickPane').hidden) renderLibrary();
    },
  });

  applyAccess();
  net.onAccessChange(() => {
    applyAccess();
    render();
  });
  $('soundBtn').setAttribute('aria-pressed', String(state.sound));
  syncDrawer();
  renderPresets();
  render();
  booting = false;
})();
