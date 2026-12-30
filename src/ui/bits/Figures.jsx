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
 */
export function Figures({ value, class: cls = '' }) {
  const text = String(value ?? '');
  return (
    <span class={cls}>
      {[...text].map((ch, i) => (
        <span key={`${i}-${ch}`} class={ch >= '0' && ch <= '9' ? 'figure' : 'figure figure--sep'}>
          {ch}
        </span>
      ))}
    </span>
  );
}
