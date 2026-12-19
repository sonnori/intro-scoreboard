/**
 * "Has anything changed?" — the call an open board makes every 1.2 seconds.
 *
 * It is its own file on purpose. The last time this question was answered by a
 * function that also read documents, every open board pulled a megabyte per
 * second out of the store and the plan's bandwidth ran out mid-production.
 * Keeping it alone makes it obvious that nothing here may ever grow into
 * reading a board.
 *
 * Two counters, one round trip, a few bytes back.
 */
import { json } from '../_store.mjs';
import { readVersions } from '../_db.mjs';

export default async function handler(req, res) {
  const id = new URL(req.url, 'http://x').searchParams.get('board');
  const { board, meta } = await readVersions(id || '');
  return json(res, 200, {
    board,
    meta,
    build: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'dev',
  });
}
