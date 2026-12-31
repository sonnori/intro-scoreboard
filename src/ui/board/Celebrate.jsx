import { useEffect, useRef } from 'preact/hooks';
import './Celebrate.css';

/**
 * Paper in the air when somebody wins.
 *
 * Mounted on every board and costing nothing on any of them until the first
 * win: the canvas is here from the start — a canvas that appears has to lay
 * out and composite in the same frame the paper is supposed to launch — but
 * three.js is a dynamic import fired by the `burst` moment, so a board that
 * is never won never downloads it. อารีน่า already loads three.js for its
 * floor, so there it costs an import of a module the browser has; สกอร์แบทเทิล
 * loads none until the moment it is worth 600 kB.
 *
 * `burst` is a MOMENT, not a value — it carries the clock it happened at, and
 * this watches that rather than the colour, so re-rendering the same winning
 * score never throws the paper twice. See state/scoring.js.
 */
export function Celebrate({ burst, colors }) {
  const canvas = useRef(null);
  const show = useRef(null);
  const latest = useRef(colors);
  latest.current = colors;

  useEffect(
    () => () => {
      show.current?.dispose();
      show.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!burst?.at || !canvas.current) return;
    let dead = false;

    const throwIt = (it) => {
      // Winner's colour first, so most of what is in the air is theirs.
      const rest = (latest.current || []).filter((c) => c && c !== burst.color);
      it.fire([burst.color, ...rest]);
    };

    if (show.current) {
      throwIt(show.current);
      return;
    }

    import('../../stage/confetti.js')
      .then(({ createConfetti }) => {
        if (dead || !canvas.current) return;
        show.current = createConfetti(canvas.current);
        throwIt(show.current);
      })
      // A celebration that fails to load is a celebration nobody misses. The
      // winner's name is on the screen either way.
      .catch((err) => console.warn('เปิดเอฟเฟกต์ฉลองไม่ได้ กระดานยังใช้ได้ตามปกติ', err));

    return () => {
      dead = true;
    };
  }, [burst?.at]);

  return <canvas class="celebrate" ref={canvas} aria-hidden="true" />;
}
