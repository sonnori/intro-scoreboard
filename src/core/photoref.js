/**
 * What a stored photo means, with no build tooling in the way.
 *
 * Split out of core/stock.js so it can be tested: stock.js opens with
 * `import.meta.glob`, which only exists inside Vite, so nothing in a plain
 * node test can import it. The rules below are the part worth testing, and
 * they are pure — a stored value and a lookup go in, an <img src> comes out.
 *
 * Three things can sit in a player's `photo`:
 *
 *   ''                 nobody has given this person a face
 *   data:image/jpeg…   a portrait somebody uploaded and cropped
 *   stock:ก้อง         a face that ships in photos/, named not addressed
 *
 * and one more that only older boards hold:
 *
 *   /photos/%E0%B8%81….jpg   the dev server's url, written into Firestore
 *                            back when the picker stored urls. See stock.js.
 */
export const REF = 'stock:';

export const stockRef = (name) => REF + name;

/** The folder name inside a stored value, or '' when it is not one of ours. */
export function stockName(photo) {
  if (!photo) return '';
  if (photo.startsWith(REF)) return photo.slice(REF.length);
  if (photo.startsWith('/photos/')) {
    const file = photo.split('/').pop();
    if (!file) return '';
    try {
      return decodeURIComponent(file).replace(/\.[^.]+$/, '');
    } catch {
      // A path that is not valid percent-encoding is not a name we wrote.
      return '';
    }
  }
  return '';
}

/**
 * The url to put in an <img>, given what this build has.
 *
 * A base64 portrait comes back unchanged. A face from the folder is looked up
 * by name, so it resolves to this build's url whether that is the dev path or
 * the hashed asset. A name the folder no longer has returns '' — the board
 * then shows the letter, which is the honest answer: the file is gone, and a
 * dead <img> would be an empty ring on a studio screen.
 */
export function resolvePhoto(photo, lookup) {
  if (!photo) return '';
  const name = stockName(photo);
  if (!name) return photo;
  return lookup.get(name) || '';
}
