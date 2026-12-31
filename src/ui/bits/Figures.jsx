import { useEffect, useRef, useState } from 'preact/hooks';
import { turnedCells } from '../../core/figures.js';

/**
 * A number whose digits do not move.
 *
 * None of the four display faces ships tabular figures, so a 1 really is
 * narrower than an 8 in Kanit and in Chakra Petch, and a score running
 * 9 → 10 → 9 jogs sideways on camera. `font-variant-numeric: tabular-nums`
 * is a request a font without the table simply declines.
 *
 * So every digit gets a cell of exactly one ch and sits in the middle of it.
 * Separators (a dash, a colon) keep their natural width, because a hyphen
 * stretched to a digit's cell looks like a mistake.
 *
 * This was tried as CSS first. It does not work. Do not replace it with a
 * property.
 *
 * A cell that has just CHANGED is marked `data-turn`, for about the length of
 * an animation, and the marking is all this does — no transition, no
 * transform, no opinion about what a changing digit should look like. That is
 * a look's business: สกอร์แบทเทิล flips the cell like a split-flap board,
 * อารีน่า does nothing with it. Which cells those are is core/figures.js.
 */
export function Figures({ value, class: cls = '' }) {
  const text = String(value ?? '');
  const was = useRef(text);
  const [turned, setTurned] = useState(null);

  useEffect(() => {
    const before = was.current;
    was.current = text;
    if (before === text) return undefined;

    setTurned(turnedCells(before, text));

    // Long enough for the slowest look's animation, then gone — a mark left
    // on the cell would replay the flip the next time anything re-renders.
    const done = setTimeout(() => setTurned(null), 500);
    return () => clearTimeout(done);
  }, [text]);

  return (
    <span class={cls}>
      {[...text].map((ch, i) => (
        <span
          key={`${i}-${ch}`}
          class={ch >= '0' && ch <= '9' ? 'figure' : 'figure figure--sep'}
          data-turn={turned?.has(i) ? '' : undefined}
        >
          {ch}
        </span>
      ))}
    </span>
  );
}
