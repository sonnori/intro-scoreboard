/**
 * Which digits of a score actually moved.
 *
 * Pure, and in core/ rather than inside <Figures>, for the same reason
 * core/photoref.js is: it is a rule with an edge, and a rule with an edge is
 * worth a test. The component around it is hooks and a canvas's worth of DOM;
 * this is six lines that can be wrong.
 *
 * The edge is that a score grows on the LEFT. Compared from the left,
 * 9 → 10 looks like every digit changed (9≠1, nothing≠0) and a flip-board
 * would turn both flaps for a move that only added a tens place. Compared
 * from the RIGHT — which is what `shift` does — 9 → 10 marks the new 1 and
 * the 0 that the 9 rolled over into, and 19 → 20 marks both, which is exactly
 * what the real board's flaps do.
 *
 * Returns a Set of indices into `after`.
 */
export function turnedCells(before, after) {
  const hit = new Set();
  const shift = before.length - after.length;
  for (let i = 0; i < after.length; i += 1) {
    if (before[i + shift] !== after[i]) hit.add(i);
  }
  return hit;
}
