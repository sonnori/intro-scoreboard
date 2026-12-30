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
    row.setPointerCapture?.(event.pointerId);
    setHeld({ id, at, to: at, dx: 0 });
  }

  function move(event) {
    const g = grip.current;
    if (!g || g.pointer !== event.pointerId) return;

    const dx = event.clientX - g.x0;
    // A click is a point, a drag is a journey. Under 6px it is still a tap, so
    // the card stays put and the +1 underneath still fires on release.
    if (!g.moved && Math.abs(dx) < 6) return;
    g.moved = true;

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
    g.row.releasePointerCapture?.(event.pointerId);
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
