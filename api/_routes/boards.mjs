/**
 * The board collection — what the home page talks to.
 *
 * Reading is open. The studio screen has never needed a password to show a
 * board, and that is deliberate: a display that can be locked out is a display
 * that will be locked out, at the worst possible moment. Changing anything
 * needs the control cookie, same as everywhere else.
 */
import { json, body } from '../_store.mjs';
import { listBoards, createBoard, deleteBoard, readTemplates } from '../_db.mjs';
import { authed } from '../_auth.mjs';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return json(res, 200, { boards: await listBoards() });
  }

  if (!authed(req)) return json(res, 401, { error: 'ต้องปลดล็อกก่อน' });

  if (req.method === 'POST') {
    const { name, templateId } = await body(req);
    const clean = String(name || '').trim();
    if (!clean) return json(res, 400, { error: 'ต้องตั้งชื่อกระดาน' });

    // A template is a starting point, not a link — the board gets a copy and
    // the two go their own ways after that. Editing a template later must not
    // reach into a board that is mid-taping.
    let seed;
    if (templateId) {
      const template = (await readTemplates()).find((t) => t.id === templateId);
      if (!template) return json(res, 404, { error: 'ไม่พบชุดการแข่งนี้' });
      seed = structuredClone({
        mode: template.mode,
        rules: template.rules,
        teams: template.teams,
        solo: { players: template.solo || [] },
        game: template.game,
      });
    }

    const { id, board } = await createBoard(clean, seed);
    return json(res, 200, { id, board });
  }

  if (req.method === 'DELETE') {
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    if (!id) return json(res, 400, { error: 'ต้องบอกว่าลบกระดานไหน' });
    await deleteBoard(id);
    return json(res, 200, { ลบแล้ว: id });
  }

  return json(res, 405, { error: 'ใช้ method นี้ไม่ได้' });
}
