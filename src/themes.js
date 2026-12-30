/**
 * Looks.
 *
 * One scoreboard, several shows. A quiz recorded in a black box studio and a
 * bright variety show shot on paper-white staging should not look like the
 * same web page with different team colours, so a theme here owns the whole
 * picture: the surfaces and type in CSS, and the stage behind them in
 * three.js — including whether there is a stage at all.
 *
 * A theme is part of a board's SETUP, not of the machine showing it. Pick the
 * look when you build the board the day before, and every laptop that opens
 * it in the studio is already dressed for that show.
 *
 * Adding one is this file and the `[data-theme]` block at the foot of
 * style.css. Every rule above that block reads these variables rather than
 * naming a colour, and the arena takes its whole character from `stage`.
 *
 * Two looks, deliberately far apart: a dark arena with a 3D floor, and a
 * printed-paper board with no stage at all. A theme that only swaps colours
 * is not a different show, and six of those taught us the lesson.
 */

/** Fallback for anything a theme leaves out, so a new theme can be three lines. */
const BASE = {
  vars: {
    '--void': '#05060d',
    '--deck': '13, 16, 30',
    '--deck-hi': '22, 26, 46',
    '--edge': 'rgba(255, 255, 255, 0.09)',
    '--edge-hi': 'rgba(255, 255, 255, 0.2)',
    '--hair': 'rgba(255, 255, 255, 0.07)',
    '--chalk': '#eaf0ff',
    '--mute': '#7d89ab',
    '--accent': '#12e3e3',
    '--accent-ink': '#04131a',

    '--display': "'Chakra Petch', system-ui, sans-serif",
    '--body': "'Anuphan Variable', 'Anuphan', system-ui, sans-serif",
    '--score-weight': '700',
    '--score-tracking': '-0.02em',
    '--label-tracking': '0.14em',
    '--label-case': 'uppercase',

    '--r-card': '12px',
    '--r-chip': '6px',
    '--r-plate': '16px',
    '--rail-h': '92px',
    '--crop-box': '260px',

    '--plate': 'rgba(var(--deck), 0.62)',
    '--plate-edge': 'var(--edge)',
    '--lift': '0 18px 48px -24px rgba(0, 0, 0, 0.9)',
    '--sheen': 'none',
  },
  /** Defaults a board starts with, overridable per team in the drawer. */
  teams: { a: '#12e3e3', b: '#ff2e88' },
  stage: {
    visible: true,
    clear: '#05060d',
    fog: '#05060d',
    fogDensity: 0.018,
    gridFine: 1,
    gridMajor: 1,
    pool: 1,
    warm: 0,
    seam: 'team', // 'team' | a css colour, for the filament at the line
    seamGain: 1,  // how hard that filament burns
    turf: '#ffffff', // a ground colour of the stage's own
    turfMix: 0,      // how much of it shows through the team light
    dust: 1,
    bloom: { strength: 0.46, radius: 0.75, threshold: 0.5 },
    camera: { fov: 46, y: 9.4, z: 17.5 },
  },
};

const THEMES = [
  {
    id: 'arena',
    name: 'อารีน่านีออน',
    blurb: 'ฉากแข่งขัน พื้นตารางทอดลึก ไฟแรง ตัวเลขคมชัด — เหมาะกับเกมเร็วและรายการที่ต้องการความเร้าใจ',
    vars: {},
    teams: { a: '#12e3e3', b: '#ff2e88' },
    stage: {},
  },

  {
    id: 'battle',
    name: 'สกอร์แบทเทิล',
    blurb: 'กระดาษครีม หมึกกรมท่า ขอบทอง เลขอยู่บนป้ายพลิก — สว่าง อ่านขาด เหมาะกับรายการวาไรตี้ที่ถ่ายในสตูดิโอสว่าง',
    vars: {
      // Paper, not a void. Everything below follows from that one decision:
      // the page is lit, so the ink is dark and the lift is a cast shadow
      // instead of a glow.
      '--void': '#fffbef',
      '--deck': '255, 255, 255',
      '--deck-hi': '255, 255, 255',
      '--edge': 'rgba(16, 30, 53, 0.1)',
      '--edge-hi': 'rgba(16, 30, 53, 0.24)',
      '--hair': 'rgba(16, 30, 53, 0.08)',
      '--chalk': '#101e35',
      '--mute': '#6d7b95',
      '--accent': '#ffce4b',
      '--accent-ink': '#101e35',

      '--display': "'Kanit', system-ui, sans-serif",
      '--body': "'Kanit', system-ui, sans-serif",
      '--score-weight': '800',
      '--score-tracking': '0',
      '--label-tracking': '0.16em',

      '--r-card': '16px',
      '--r-chip': '999px',
      '--r-plate': '18px',

      '--plate': '#ffffff',
      '--plate-edge': 'rgba(16, 30, 53, 0.12)',
      '--lift': '0 16px 34px -20px rgba(16, 30, 53, 0.5)',
      '--sheen': 'none',
    },
    teams: { a: '#0969d8', b: '#e63631' },
    // No stage: this board is a printed thing on a lit page, and a 3D floor
    // under it would be a window cut into the paper.
    stage: { visible: false, clear: '#fffbef' },
  },
];

const merge = (base, over) => ({ ...base, ...over });

/** Every theme, ready to render as a picker. */
export const themes = THEMES.map((t) => ({
  ...t,
  vars: merge(BASE.vars, t.vars),
  teams: merge(BASE.teams, t.teams),
  stage: merge(BASE.stage, {
    ...t.stage,
    bloom: merge(BASE.stage.bloom, t.stage?.bloom),
    camera: merge(BASE.stage.camera, t.stage?.camera),
  }),
}));

export const DEFAULT_THEME = 'arena';

/** Unknown id falls back rather than rendering an unstyled page. */
export const themeById = (id) => themes.find((t) => t.id === id) || themes[0];

/**
 * Dress the document. Returns the stage settings so the caller can hand them
 * to the arena — this function deliberately does not reach into three.js.
 */
export function applyTheme(id, root = document.documentElement) {
  const theme = themeById(id);
  for (const [key, value] of Object.entries(theme.vars)) root.style.setProperty(key, value);

  // The team colours a board is actually wearing are written over these the
  // moment a match renders. Setting them here is for the pages that have no
  // teams yet — the home page, the picker — so they are never left glowing in
  // the colours of whichever theme happened to load first.
  root.style.setProperty('--a', theme.teams.a);
  root.style.setProperty('--b', theme.teams.b);
  root.style.setProperty('--a-lo', `color-mix(in srgb, ${theme.teams.a} 16%, transparent)`);
  root.style.setProperty('--b-lo', `color-mix(in srgb, ${theme.teams.b} 16%, transparent)`);

  root.dataset.theme = theme.id;
  return theme;
}
