/**
 * The photos folder, read at build time — the faces that ship with the build.
 *
 * A browser can't list a directory, so Vite walks `photos/` while building and
 * bakes the result in here. Drop files in the folder, build, and they show up
 * in the picker — no upload endpoint, no storage to manage, no separate copy
 * of the images to keep in sync.
 *
 * The filename is the player's name: `ก้อง.jpg` → "ก้อง".
 *
 * THE BUG THIS FIXES. These URLs are not the same string in dev and in the
 * deploy. `npm run dev` serves the file where it lies, so the url is
 * `/photos/ไนซ์.jpg`; `npm run build` emits a hashed copy and the url becomes
 * `/assets/ไนซ์-BXLDhGm.jpg`. The picker used to write whichever one it was
 * holding straight into the board, and a board is set up on a laptop in dev
 * and opened in the studio from the deploy. So every face picked from the
 * folder came out of Firestore pointing at `/photos/…`, which the deploy does
 * not serve — and because hosting rewrites everything to the app, the browser
 * got index.html with a 200 on it, failed to decode an HTML file as a JPEG,
 * and showed a letter where somebody's face should be.
 *
 * So what is STORED is `stock:ไนซ์` — the name, which does not move — and
 * `photoSrc` turns it into whichever url this build actually serves. Boards
 * written before this still hold `/photos/…`; photoSrc reads those too.
 */
import { resolvePhoto } from './photoref.js';

export { REF, stockRef } from './photoref.js';

const files = import.meta.glob('/photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const STOCK = Object.entries(files)
  .map(([path, url]) => ({
    name: decodeURIComponent(path.split('/').pop().replace(/\.[^.]+$/, '')),
    url,
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'th'));

const byName = new Map(STOCK.map((p) => [p.name, p.url]));

/** What to put in an <img src>; see core/photoref.js for the rules. */
export const photoSrc = (photo) => resolvePhoto(photo, byName);
