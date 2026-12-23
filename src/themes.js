/**
 * Looks.
 *
 * One scoreboard, several shows. A quiz recorded in a black box studio and a
 * prime-time game show on a gold set should not look like the same web page
 * with different team colours, so a theme here owns the whole picture: the
 * surfaces and type in CSS, and the stage behind them in three.js.
 *
 * A theme is part of a board's SETUP, not of the machine showing it. Pick the
 * look when you build the board the day before, and every laptop that opens
 * it in the studio is already dressed for that show.
 *
 * Adding one is this file and nothing else. Every rule in style.css reads
 * these variables rather than naming a colour, and the arena takes its whole
 * character from `stage`.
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
    id: 'prime',
    name: 'เวทีไพรม์ไทม์',
    blurb: 'เวทีจริง แสงสปอตไลต์ ทองบนกำมะหยี่ เส้นบางหรูหรา — เหมาะกับรายการใหญ่ช่วงหลัก',
    vars: {
      '--void': '#0b0507',
      '--deck': '38, 17, 23',
      '--deck-hi': '54, 25, 33',
      '--edge': 'rgba(233, 196, 118, 0.2)',
      '--edge-hi': 'rgba(233, 196, 118, 0.45)',
      '--hair': 'rgba(233, 196, 118, 0.16)',
      '--chalk': '#fcf4e6',
      '--mute': '#bb9f80',
      '--accent': '#e9c476',
      '--accent-ink': '#1d1006',
      '--display': "'Noto Serif Thai', Georgia, serif",
      '--score-weight': '700',
      '--score-tracking': '0.005em',
      '--label-tracking': '0.26em',
      '--r-card': '18px',
      '--r-chip': '999px',
      '--r-plate': '22px',
      '--plate': 'linear-gradient(180deg, rgba(var(--deck-hi), 0.78), rgba(var(--deck), 0.72))',
      '--plate-edge': 'rgba(233, 196, 118, 0.3)',
      '--lift': '0 26px 70px -30px rgba(0, 0, 0, 0.95), 0 0 0 1px rgba(233, 196, 118, 0.08)',
      '--sheen': 'linear-gradient(100deg, transparent 38%, rgba(233, 196, 118, 0.1) 50%, transparent 62%)',
    },
    teams: { a: '#3f7fd0', b: '#c33b52' },
    stage: {
      clear: '#0b0507',
      fog: '#190a0f',
      fogDensity: 0.026,
      gridFine: 0,
      gridMajor: 0.46,
      pool: 1.9,
      warm: 0.5,
      seam: '#f3d99a',
      seamGain: 0.42,
      dust: 0.55,
      bloom: { strength: 0.34, radius: 1.05, threshold: 0.62 },
      camera: { fov: 42, y: 8.2, z: 18.5 },
    },
  },

  {
    id: 'minimal',
    name: 'มินิมอลพรีเมียม',
    blurb: 'ไม่มีฉาก ไม่มีลูกเล่น เหลือแต่ตัวเลขกับที่ว่าง อ่านง่ายที่สุดจากระยะไกล — เข้าได้กับทุกรายการ',
    vars: {
      '--void': '#0a0a0b',
      '--deck': '19, 19, 21',
      '--deck-hi': '28, 28, 31',
      '--edge': 'rgba(255, 255, 255, 0.13)',
      '--edge-hi': 'rgba(255, 255, 255, 0.34)',
      '--hair': 'rgba(255, 255, 255, 0.1)',
      '--chalk': '#fbfbfc',
      '--mute': '#8b8b93',
      '--accent': '#fbfbfc',
      '--accent-ink': '#0a0a0b',
      '--display': "'Anuphan Variable', 'Anuphan', system-ui, sans-serif",
      '--score-weight': '300',
      '--score-tracking': '-0.04em',
      '--label-tracking': '0.3em',
      '--r-card': '3px',
      '--r-chip': '3px',
      '--r-plate': '3px',
      '--plate': 'transparent',
      '--plate-edge': 'transparent',
      '--lift': 'none',
    },
    // White against one warm accent: restrained, but still two scores a camera
    // can tell apart across a studio. Two greys would not be.
    teams: { a: '#fafafa', b: '#ff5c45' },
    stage: { visible: false, clear: '#0a0a0b' },
  },

  {
    id: 'stadium',
    name: 'สนามแข่ง',
    blurb: 'ถ่ายทอดสดกีฬา ไฟสปอตไลต์ส่องสนามหญ้า เส้นขาวคมชัด คะแนนอยู่ในแถบเดียวกันแบบสกอร์บั๊ก — เหมาะกับเกมแข่งขันที่มีผู้ชมในสนาม',
    vars: {
      '--void': '#04100a',
      '--deck': '10, 26, 19',
      '--deck-hi': '16, 38, 28',
      '--edge': 'rgba(255, 255, 255, 0.16)',
      '--edge-hi': 'rgba(255, 255, 255, 0.4)',
      '--hair': 'rgba(255, 255, 255, 0.12)',
      '--chalk': '#ffffff',
      '--mute': '#8fae9d',
      '--accent': '#eaff3c',
      '--accent-ink': '#0c1a07',
      '--display': "'Bai Jamjuree', system-ui, sans-serif",
      '--score-weight': '700',
      '--score-tracking': '-0.015em',
      '--label-tracking': '0.18em',
      '--r-card': '8px',
      '--r-chip': '4px',
      '--r-plate': '10px',
      '--plate': 'rgba(var(--deck), 0.88)',
      '--plate-edge': 'rgba(255, 255, 255, 0.2)',
      '--lift': '0 20px 54px -26px rgba(0, 0, 0, 0.95)',
    },
    teams: { a: '#2f6fe4', b: '#e23c2f' },
    stage: {
      clear: '#04100a',
      fog: '#07180f',
      fogDensity: 0.02,
      // No fine lattice: a pitch is marked, not gridded.
      gridFine: 0,
      gridMajor: 1.5,
      pool: 2.2,
      warm: 0.22,
      seam: '#ffffff',
      seamGain: 0.6,
      turf: '#1f7a3d',
      turfMix: 0.72,
      dust: 0.5,
      bloom: { strength: 0.5, radius: 0.7, threshold: 0.55 },
      // Lower and further out: a camera in the stand, not above the stage.
      camera: { fov: 50, y: 7.4, z: 20 },
    },
  },

  {
    id: 'broadway',
    name: 'บรอดเวย์',
    blurb: 'โรงละคร ม่านกำมะหยี่ ไฟสปอตไลต์ดวงเดียวจับกลางเวที ชื่อผู้เล่นขึ้นป้ายแบบโปสเตอร์ละคร — เหมาะกับรายการร้องเพลงและโชว์เดี่ยว',
    vars: {
      '--void': '#120416',
      '--deck': '38, 12, 42',
      '--deck-hi': '58, 20, 62',
      '--edge': 'rgba(255, 207, 139, 0.22)',
      '--edge-hi': 'rgba(255, 207, 139, 0.5)',
      '--hair': 'rgba(255, 207, 139, 0.16)',
      '--chalk': '#fdeede',
      '--mute': '#c6a2b8',
      '--accent': '#ffcf6b',
      '--accent-ink': '#2a1206',
      '--display': "'Charm', 'Noto Serif Thai', serif",
      '--score-weight': '700',
      '--score-tracking': '0em',
      '--label-tracking': '0.3em',
      '--r-card': '14px',
      '--r-chip': '999px',
      '--r-plate': '18px',
      '--plate': 'rgba(var(--deck), 0.9)',
      '--plate-edge': 'rgba(255, 207, 139, 0.3)',
      '--lift': '0 30px 70px -30px rgba(0, 0, 0, 0.95)',
      '--sheen':
        'radial-gradient(130% 80% at 50% -10%, rgba(255, 207, 139, 0.16), transparent 60%)',
    },
    teams: { a: '#58c7d8', b: '#ff7ab8' },
    stage: {
      clear: '#120416',
      fog: '#24082a',
      fogDensity: 0.03,
      // Stage boards, not a lattice. One pool of light, thrown warm.
      gridFine: 0,
      gridMajor: 0.3,
      pool: 2.6,
      warm: 0.85,
      seam: '#ffcf6b',
      seamGain: 0.3,
      turf: '#5a1840',
      turfMix: 0.5,
      dust: 1.6,
      bloom: { strength: 0.62, radius: 1.15, threshold: 0.4 },
      camera: { fov: 40, y: 8.6, z: 17 },
    },
  },

  {
    id: 'gala',
    name: 'แกรนด์ฮอลล์',
    blurb: 'เวทีหรูผสมพลังนีออน ม่วงลึกตัดทอง มีมิติแต่ยังเร้าใจ — ทางสายกลางที่ใช้ได้เกือบทุกงาน',
    vars: {
      '--void': '#07061a',
      '--deck': '23, 20, 52',
      '--deck-hi': '34, 29, 74',
      '--edge': 'rgba(196, 174, 255, 0.18)',
      '--edge-hi': 'rgba(196, 174, 255, 0.42)',
      '--hair': 'rgba(196, 174, 255, 0.12)',
      '--chalk': '#f2edff',
      '--mute': '#9a93c8',
      '--accent': '#f0cf8a',
      '--accent-ink': '#1a1230',
      '--display': "'Kanit', system-ui, sans-serif",
      '--score-weight': '500',
      '--label-tracking': '0.2em',
      '--r-card': '14px',
      '--r-plate': '18px',
      '--plate': 'linear-gradient(180deg, rgba(var(--deck-hi), 0.72), rgba(var(--deck), 0.66))',
      '--plate-edge': 'rgba(196, 174, 255, 0.26)',
      '--lift': '0 24px 64px -28px rgba(0, 0, 0, 0.95)',
      '--sheen': 'linear-gradient(100deg, transparent 40%, rgba(240, 207, 138, 0.08) 50%, transparent 60%)',
    },
    teams: { a: '#5f8cff', b: '#ff5ea8' },
    stage: {
      clear: '#07061a',
      fog: '#0e0a2c',
      fogDensity: 0.022,
      gridFine: 0.5,
      gridMajor: 0.8,
      pool: 1.7,
      warm: 0.35,
      seam: '#f0cf8a',
      seamGain: 0.75,
      dust: 1.3,
      bloom: { strength: 0.58, radius: 0.95, threshold: 0.44 },
      camera: { fov: 44, y: 9, z: 18 },
    },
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
