/**
 * One board: read it, or save it.
 *
 * Reading is open so a studio screen can show a board without signing in.
 * Saving needs the control cookie.
 */
import { json, body } from '../_store.mjs';
import { readBoard, writeBoard } from '../_db.mjs';
import { authed } from '../_auth.mjs';

const idOf = (req) => new URL(req.url, 'http://x').searchParams.get('id');

export default async function handler(req, res) {
  const id = idOf(req);
  if (!id) return json(res, 400, { error: 'ต้องบอกว่ากระดานไหน' });

  if (req.method === 'GET') {
    const board = await readBoard(id);
    if (!board) return json(res, 404, { error: 'ไม่พบกระดานนี้' });
    return json(res, 200, { id, board });
  }

  if (!authed(req)) return json(res, 401, { error: 'ต้องปลดล็อกก่อน' });

  if (req.method === 'POST') {
    const incoming = await body(req);
    const current = await readBoard(id);
    if (!current) return json(res, 404, { error: 'ไม่พบกระดานนี้' });

    // `version` is the store's to manage, not the client's: the counter is what
    // every open board polls, and letting a stale tab post an old number back
    // would make the studio screen stop noticing changes. The name is the
    // client's — a board gets renamed between tapings — but it has to stay
    // non-empty, because it is the only thing the home page has to show.
    const { version, name, ...rest } = incoming;
    const clean = typeof name === 'string' ? name.trim() : '';
    const saved = await writeBoard(id, { ...current, ...rest, name: clean || current.name });
    return json(res, 200, { id, board: saved });
  }

  return json(res, 405, { error: 'ใช้ method นี้ไม่ได้' });
}
