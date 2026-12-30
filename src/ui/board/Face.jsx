import './Face.css';

/**
 * Somebody's face, in a ring of their colour.
 *
 * THE BUG THIS FIXES. สกอร์แบทเทิล drew its ring with an outward box-shadow
 * — `0 0 0 3px #fff, 0 0 0 6px var(--team)` — on an avatar that already
 * filled its card, while the card above it carried `overflow: hidden`. An
 * avatar up to 188px plus 6px of ring on each side is 200px inside a 192px
 * box, so every face on the board came out sliced flat on the left and right.
 * อารีน่านีออน survived on 2px of luck.
 *
 * The ring is now the element's own border and the hairline is its padding,
 * so with border-box sizing the whole thing measures exactly --face-size
 * whatever a theme asks for. There is nothing outside the box to clip. A
 * theme can set --stage-ring to 12px and the only thing that changes is how
 * much of the photo you can see.
 *
 * Do not reintroduce an outward box-shadow here. That is the bug.
 */
export function Face({ photo, name, color, size }) {
  const initial = (name || '?').trim().charAt(0) || '?';
  return (
    <div
      class="face"
      style={{ '--team': color, '--face-size': size }}
      data-has-photo={photo ? 'yes' : 'no'}
    >
      <div class="face__inner">
        {photo ? (
          <img class="face__shot" src={photo} alt="" loading="lazy" decoding="async" />
        ) : (
          <span class="face__letter">{initial}</span>
        )}
      </div>
    </div>
  );
}
