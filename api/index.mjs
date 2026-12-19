/**
 * Every API route, behind one serverless function.
 *
 * Vercel turns each file under `api/` into its own function, and the Hobby
 * plan allows twelve. The board had nine, then boards, a board, a poll and a
 * migration arrived and the thirteenth stopped the deploy dead — the site kept
 * serving the previous build, which is the worst kind of failure because
 * nothing looks broken.
 *
 * Rather than count functions forever — the plan still owes an OAuth callback,
 * an admin screen and an upload endpoint — the routes moved to `api/_routes/`,
 * which Vercel ignores because of the underscore, and this file dispatches to
 * them. The handlers are unchanged: they were already `(req, res)` functions.
 *
 * `vercel.json` rewrites `/api/<anything>` here, so the pathname is still the
 * router's input and nothing about the URLs the client calls has moved.
 */

import { json } from './_store.mjs';

import board from './_routes/board.mjs';
import boards from './_routes/boards.mjs';
import bootstrap from './_routes/bootstrap.mjs';
import diag from './_routes/diag.mjs';
import library from './_routes/library.mjs';
import login from './_routes/login.mjs';
import logout from './_routes/logout.mjs';
import match from './_routes/match.mjs';
import migrate from './_routes/migrate.mjs';
import poll from './_routes/poll.mjs';
import presets from './_routes/presets.mjs';
import scores from './_routes/scores.mjs';
import version from './_routes/version.mjs';

const routes = {
  board,
  boards,
  bootstrap,
  diag,
  library,
  login,
  logout,
  match,
  migrate,
  poll,
  presets,
  scores,
  version,
};

export default async function handler(req, res) {
  // `req.url` arrives as the original path, rewrite or not, so the last
  // segment still names the route the client asked for.
  const { pathname } = new URL(req.url, 'http://x');
  // Decoded, so a mistyped route is quoted back in the characters the person
  // actually typed rather than as a string of percent escapes.
  const name = decodeURIComponent(pathname.replace(/^\/api\/?/, '').split('/')[0]);
  const route = routes[name];
  if (!route) return json(res, 404, { error: `ไม่มีปลายทาง /api/${name}` });

  try {
    return await route(req, res);
  } catch (err) {
    // A thrown error used to surface as Vercel's own 500 page, which says
    // nothing a person can act on. The board's own diagnosis depends on
    // reading why something failed, not just that it did.
    return json(res, 500, { error: String(err?.message || err).slice(0, 300) });
  }
}
