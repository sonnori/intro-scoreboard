import { useRef, useState } from 'preact/hooks';

/**
 * Drag a card into a different place in the running order.
 *
 * Measured once at pick-up, not continuously: the cards are a fixed-width row,
 * so one midpoint per card at the start answers "which slot is the pointer
 * over" for the whole gesture — and re-measuring mid-drag would read back the
 * transforms the drag itself is applying.
 *
 * Only reorders. It never changes a score. But the order IS setup, so the
 * commit on drop goes to the server like any other setup change.
 */
export function useReorder(players, onOrder) {
  // What the pointer is doing, for the render. `grip` is the same gesture as
  // the handlers see it — a ref, because a pointermove must not wait for a
  // re-render to know where it started.
  const [held, setHeld] = useState(null);
  const grip = useRef(null);

  function start(event, id) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const row = event.currentTarget.closest('[data-roster]');
    if (!row) return;

    const at = players.findIndex((p) => p.id === id);
    if (at === -1) return;

    const cards = [...row.querySelectorAll('[data-id]')].map((el) => {
      const box = el.getBoundingClientRect();
      return { id: el.dataset.id, mid: box.left + box.width / 2 };
    });

    grip.current = { row, cards, at, id, x0: event.clientX, moved: false, pointer: event.pointerId };
    // NO pointer capture here, and that is the whole point. The face is a
    // button that awards +1 on click, and a captured pointer drags `click`
    // along with it: the browser fires the click on the CAPTURE ELEMENT, not
    // on what the finger was over. Capturing the row on pointerdown therefore
    // sent every click to the row, the button's handler never ran, and
    // pressing a face silently scored nothing. Capture is taken in `move`,
    // once the gesture has proved itself a drag.
    setHeld({ id, at, to: at, dx: 0 });
  }

  function move(event) {
    const g = grip.current;
    if (!g || g.pointer !== event.pointerId) return;

    const dx = event.clientX - g.x0;
    // A click is a point, a drag is a journey. Under 6px it is still a tap, so
    // the card stays put and the +1 underneath still fires on release.
    if (!g.moved) {
      if (Math.abs(dx) < 6) return;
      g.moved = true;
      // Now it is a drag, so take the pointer. Two things follow, and both are
      // wanted: moves keep arriving after the finger leaves the row, and the
      // release lands on the row instead of the face — so carrying a card to a
      // new slot does not also award a point on the way down.
      g.row.setPointerCapture?.(event.pointerId);
    }

    const over = g.cards.filter((c) => c.mid < event.clientX).length;
    setHeld({
      id: g.id,
      at: g.at,
      to: Math.max(0, Math.min(players.length - 1, over)),
      dx,
      moved: true,
    });
  }

  function end(event) {
    const g = grip.current;
    if (!g || g.pointer !== event.pointerId) return;

    const to = held?.to ?? g.at;
    // Only if it was ever taken: a tap never captures.
    if (g.row.hasPointerCapture?.(event.pointerId)) g.row.releasePointerCapture(event.pointerId);
    grip.current = null;
    setHeld(null);

    if (g.moved && to !== g.at) {
      const next = players.slice();
      next.splice(to, 0, next.splice(g.at, 1)[0]);
      onOrder(next);
    }
  }

  /** How far a card should slide to make room for the one being carried. */
  function shift(index) {
    if (!held?.moved || held.at === held.to) return 0;
    if (index === held.at) return held.dx;
    const step = 100; // a card plus its gap — enough to read as "move over"
    if (held.at < held.to && index > held.at && index <= held.to) return -step;
    if (held.at > held.to && index < held.at && index >= held.to) return step;
    return 0;
  }

  return {
    start,
    move,
    end,
    shift,
    dragging: (id) => Boolean(held?.moved) && held.id === id,
  };
}
