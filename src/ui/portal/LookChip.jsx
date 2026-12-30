import './LookChip.css';

/**
 * What a look looks like, without wearing it.
 *
 * The front door used to preview a theme by putting it ON — which is how the
 * whole app ended up dressed as a scoreboard. It cannot do that any more: the
 * app's colours are fixed light and a theme has no way to reach them.
 *
 * So the chip wears the attribute instead of the page. themes.css selects
 * `[data-theme='x']` as well as `html[data-theme='x']`, so this element — and
 * only this element — resolves that theme's tokens, and the preview is the
 * real values rather than a copy of them kept in JS.
 */
export function LookChip({ theme, size = 'md' }) {
  if (!theme) return null;
  return <span class={`look look--${size}`} data-theme={theme} aria-hidden="true" />;
}
