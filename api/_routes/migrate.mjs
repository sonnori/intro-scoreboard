/**
 * Copy the single-board database into the multi-board shape. One time.
 *
 * It runs here, on Vercel, rather than as a script on somebody's laptop,
 * because the database credentials already live here. Nobody has to copy a
 * token anywhere to move the data, and there is no moment where the key to the
 * database is sitting in a shell history.
 *
 * The one rule this file obeys: it never writes to `scoreboard:db` and never
 * deletes it. The old key keeps the board being used for shoots, exactly as it
 * is, until the new shape has been through a real taping. If any of this turns
 * out to be wrong, the way back is to deploy the old code — the data it wants
 * never moved.
 *
 * GET  reports what would happen. POST does it. Both need the control cookie.
 */

import { read, json } from '../_store.mjs';
import {
  listBoards,
  writeBoard,
  readLibrary,
  writeLibrary,
  readTemplates,
  writeTemplates,
  blankBoard,
  newId,
} from '../_db.mjs';
import { authed } from '../_auth.mjs';

/**
 * The match that was being played, as a board in its own right.
 *
 * A match saved before games had names was the intro game, because that was
 * the only one — the same assumption `hydrate` makes in the client.
 */
function boardFromMatch(match, name) {
  const base = blankBoard(name);
  return {
    ...base,
    ...match,
    name,
    game: match.game || { name: 'ทายอินโทร', unit: 'ข้อ' },
    version: 0,
  };
}

export default async function handler(req, res) {
  if (!authed(req)) return json(res, 401, { error: 'ต้องปลดล็อกก่อน' });

  const old = await read();
  const boards = await listBoards();

  const plan = {
    จะย้าย: {
      กระดาน: 1,
      คนในคลัง: old.cast?.length || 0,
      รูปที่ซ่อนไว้: old.hidden?.length || 0,
      ชุดการแข่ง: old.presets?.length || 0,
    },
    ของเดิม: {
      key: 'scoreboard:db',
      version: old.version || 0,
      แตะไหม: 'ไม่แตะ ไม่ลบ ไม่เขียนทับ',
    },
    กระดานที่มีอยู่แล้วในโครงใหม่: boards.length,
  };

  if (req.method !== 'POST') {
    return json(res, 200, { ...plan, วิธีรันจริง: 'POST มาที่ URL เดิมนี้' });
  }

  // Running it twice would deal a second copy of every board and every person.
  // The index being non-empty is the honest signal that it already ran.
  if (boards.length) {
    return json(res, 409, {
      error: 'โครงใหม่มีกระดานอยู่แล้ว ไม่ย้ายซ้ำ',
      ...plan,
      ถ้าตั้งใจจะย้ายใหม่: 'ต้องลบกระดานในโครงใหม่ออกก่อน ของเดิมยังอยู่ครบ',
    });
  }

  const id = newId('B');
  const name = old.match?.game?.name || 'ทายอินโทร';
  await writeBoard(id, boardFromMatch(old.match || {}, name));

  const library = await readLibrary();
  await writeLibrary({
    players: [...(library.players || []), ...(old.cast || [])],
    hidden: [...(library.hidden || []), ...(old.hidden || [])],
  });

  const templates = await readTemplates();
  await writeTemplates([...templates, ...(old.presets || [])]);

  return json(res, 200, { ย้ายแล้ว: true, กระดานใหม่: { id, name }, ...plan });
}
