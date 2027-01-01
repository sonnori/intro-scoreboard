import { useEffect, useState } from 'preact/hooks';
import { photoSrc } from '../../core/stock.js';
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
 *
 * What `photo` holds is a STORED value, not a src: a base64 portrait, or a
 * `stock:<name>` reference to a face in photos/. photoSrc turns it into the
 * url this build serves — see core/stock.js for why the two differ.
 *
 * A photo that fails to load falls back to the letter. Having a URL is not
 * the same as having a picture: a file renamed in photos/, a board carrying
 * a path from an older build, a slow phone that gives up — any of them left
 * a broken <img> in the ring and an empty circle on the screen, because the
 * choice between photo and letter was made once, from whether a URL existed
 * at all. On a stage that is somebody with no face at the moment they score.
 *
 * `lazy` is OFF by default, and that default is itself a fix. Every face in
 * this app carried loading="lazy" until now. On a board that buys nothing —
 * the faces ARE the board, there is nothing below the fold to save — and it
 * costs two things. It will not ask for the file until layout has run, and,
 * far worse, a page nobody is looking at never asks at all: measured on a
 * hidden tab, nine seconds after load, naturalWidth was still 0. Open a board
 * in a background tab to have it ready for a take, switch to it when the
 * camera rolls, and that is the moment the portraits start downloading.
 *
 * The picker's gallery passes `lazy`, because that one is a real list — the
 * whole player library plus every face in photos/, in a sheet that scrolls.
 */
export function Face({ photo, name, color, size, lazy = false }) {
  const initial = (name || '?').trim().charAt(0) || '?';
  const [broken, setBroken] = useState(false);
  const src = photoSrc(photo);

  // A different photo deserves its own chance; otherwise one failure would
  // stick to the seat and every later picture in it would show as a letter.
  useEffect(() => setBroken(false), [src]);

  const shot = src && !broken;
  return (
    <div
      class="face"
      style={{ '--team': color, '--face-size': size }}
      data-has-photo={shot ? 'yes' : 'no'}
    >
      <div class="face__inner">
        {shot ? (
          <img
            class="face__shot"
            src={src}
            alt=""
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            onError={() => setBroken(true)}
          />
        ) : (
          <span class="face__letter">{initial}</span>
        )}
      </div>
    </div>
  );
}
