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
 * and two more that only older boards hold, both of them a url this build
 * does not serve, written into Firestore back when the picker stored urls:
 *
 *   /photos/%E0%B8%81….jpg          what the DEV SERVER answers to
 *   /assets/%E0%B8%81…-BPL6UcEZ.jpg what ONE BUILD answered to
 *
 * The second is the nastier of the two and it is why this function keeps
 * growing: a board set up on a deployed site stored the hashed url of the
 * build that happened to be live, and the next deploy renamed the file. The
 * name is still in there, in front of the hash, so it is still recoverable —
 * which is the whole reason faces are stored by NAME now.
 */
export const REF = 'stock:';

export const stockRef = (name) => REF + name;

/** Vite's content hash: a dash, then 8 of its alphabet, at the end. */
const HASH = /-[A-Za-z0-9_-]{8}$/;

/** The folder name inside a stored value, or '' when it is not one of ours. */
export function stockName(photo) {
  if (!photo) return '';
  if (photo.startsWith(REF)) return photo.slice(REF.length);

  const dev = photo.startsWith('/photos/');
  const built = photo.startsWith('/assets/');
  if (!dev && !built) return '';

  const file = photo.split('/').pop();
  if (!file) return '';

  let name;
  try {
    name = decodeURIComponent(file);
  } catch {
    // A path that is not valid percent-encoding is not a name we wrote.
    return '';
  }

  name = name.replace(/\.[^.]+$/, '');
  // Only a built url carries a hash. Stripping one from /photos/ would eat
  // the tail of any real name that happens to end in "-" plus eight letters.
  return built ? name.replace(HASH, '') : name;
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
