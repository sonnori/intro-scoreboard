/**
 * Looks — what JS still knows about them.
 *
 * It used to be everything: thirty CSS custom properties per theme, written
 * onto <html> by applyTheme() after the module graph had booted. That is why
 * a สกอร์แบทเทิล board opened with a flash of black — the picture could not
 * exist until JS ran, and JS runs after the browser has already painted.
 *
 * The picture now lives in styles/themes.css, where the browser has it before
 * the first pixel. What is left here is the half CSS cannot hold:
 *
 *   name, blurb   words for the picker
 *   stage         the three.js floor, or the absence of one
 *
 * There are no colours in this file. Not one. A theme's palette, type, radii
 * and starting team colours are all in the stylesheet, including the seed pair
 * the picker previews — so there is nothing here to drift out of step with it.
 *
 * Adding a theme is an entry here plus a block in themes.css.
 */

/**
 * The stage every theme starts from, so a new one can be three lines.
 *
 * Only อารีน่านีออน has a floor today. The defaults describe that floor
 * because a board that asks for a stage without saying what kind should get
 * the one we have, and a board that wants none says `visible: false`.
 */
const BASE_STAGE = {
  visible: true,
  clear: '#05060d',
  fog: '#05060d',
  fogDensity: 0.018,
  gridFine: 1,
  gridMajor: 1,
  pool: 1,
  warm: 0,
  seam: 'team', // 'team' | a css colour, for the filament at the line
  seamGain: 1, // how hard that filament burns
  turf: '#ffffff', // a ground colour of the stage's own
  turfMix: 0, // how much of it shows through the team light
  dust: 1,
  bloom: { strength: 0.46, radius: 0.75, threshold: 0.5 },
  camera: { fov: 46, y: 9.4, z: 17.5 },
};

/**
 * Two looks, deliberately far apart.
 *
 * A quiz in a black box and a variety show on paper-white staging should not
 * be the same web page with different team colours. Six themes that only
 * swapped colours taught that lesson and were deleted for it, so the bar for
 * a third is a different KIND of board, not a different hue.
 *
 * สกอร์แบทเทิล is first because it is the default, and themeById() falls back
 * to themes[0] — the fallback and the default being the same object is one
 * less thing that can disagree.
 */
const THEMES = [
  {
    id: 'battle',
    name: 'สกอร์แบทเทิล',
    blurb:
      'กระดาษครีม หมึกกรมท่า ขอบทอง เลขอยู่บนป้ายพลิก — สว่าง อ่านขาด เหมาะกับรายการวาไรตี้ที่ถ่ายในสตูดิโอสว่าง',
    // No stage: this board is a printed thing on a lit page, and a 3D floor
    // under it would be a window cut into the paper.
    stage: { visible: false, clear: '#fffbef' },
  },
  {
    id: 'arena',
    name: 'อารีน่านีออน',
    blurb:
      'ฉากแข่งขัน พื้นตารางทอดลึก ไฟแรง ตัวเลขคมชัด — เหมาะกับเกมเร็วและรายการที่ต้องการความเร้าใจ',
    stage: {},
  },
];

const merge = (base, over) => ({ ...base, ...over });

export const themes = THEMES.map((t) => ({
  ...t,
  stage: merge(BASE_STAGE, {
    ...t.stage,
    bloom: merge(BASE_STAGE.bloom, t.stage?.bloom),
    camera: merge(BASE_STAGE.camera, t.stage?.camera),
  }),
}));

/**
 * What a new board wears.
 *
 * Written a second time, as a literal, in index.html's boot script — an
 * inline script cannot import, and importing is the thing it exists to beat.
 * test/boot.test.mjs fails if the two drift apart.
 */
export const DEFAULT_THEME = 'battle';

/** Unknown id falls back rather than rendering an unstyled board. */
export const themeById = (id) => themes.find((t) => t.id === id) || themes[0];

/**
 * Dress the document.
 *
 * One attribute. The stylesheet holds every value it selects, so this is a
 * whole theme change in one assignment with no reflow of custom properties —
 * and because index.html has already set it from the cached board, calling
 * this at boot is usually a no-op rather than a repaint.
 *
 * Returns the theme so the caller can hand `stage` to the arena. This
 * function deliberately does not reach into three.js.
 */
export function applyTheme(id, root = document.documentElement) {
  const theme = themeById(id);
  if (root.dataset.theme !== theme.id) root.dataset.theme = theme.id;

  // The browser's own chrome — the one surface CSS cannot reach. Read the
  // answer back out of the stylesheet so a theme never states it twice.
  const tag = typeof document !== 'undefined' && document.querySelector('meta[name="theme-color"]');
  if (tag && root.ownerDocument?.defaultView) {
    const paint = root.ownerDocument.defaultView
      .getComputedStyle(root)
      .getPropertyValue('--stage-void')
      .trim();
    if (paint) tag.setAttribute('content', paint);
  }

  return theme;
}
