import './Button.css';

/**
 * One button, four voices.
 *
 * `tone` is what it means, not what it looks like — a caller asks for "this
 * is the thing to press" or "this destroys something", and the stylesheet
 * decides what that is on paper. `surface` says which token family to read:
 * the app is fixed light, the board wears a theme, and a button that read the
 * wrong one is the bug this whole rewrite is about.
 */
export function Button({
  tone = 'quiet',
  surface = 'ui',
  size = 'md',
  class: cls = '',
  children,
  ...rest
}) {
  return (
    <button
      type="button"
      class={`btn btn--${tone} btn--${size} btn--on-${surface} ${cls}`}
      {...rest}
    >
      {children}
    </button>
  );
}
