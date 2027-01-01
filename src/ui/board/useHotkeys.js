import { useEffect } from 'preact/hooks';
import { CODES, KEYS } from '../../core/keys.js';

/**
 * The keyboard, which is how a taping is actually run.
 *
 * Bound to physical key POSITIONS, not characters: an operator on a Thai
 * layout still gets Q W E R T where the caps say so, because `event.code`
 * names the key and `event.key` names what it printed.
 *
 * It bails on anything that means somebody is typing — a field, a dialog, a
 * contenteditable. A board that scored a point every time a crew member typed
 * "ทีม" into a name box would be worse than no shortcuts at all.
 *
 * WHEN กดค้าง IS ON the letter keys hold too, and that is not symmetry for
 * its own sake. The accident a held press prevents on a touchscreen is a
 * stray thumb; on a keyboard it is W when the operator meant Q, which is the
 * worse of the two because the point goes to a real person who did not earn
 * it. The ring fills on the face that is about to get the point, so the
 * wrong one can be seen and let go of. Shift (−1) stays instant: taking a
 * point back is already the deliberate gesture this guard is trying to make
 * the giving one.
 */
export function useHotkeys(active, handlers) {
  useEffect(() => {
    if (!active) return undefined;

    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open]')) return;

      const code = (want, letter) => (e.code ? e.code === want : e.key?.toUpperCase() === letter);

      if (code('KeyZ', 'Z') || e.key === 'Backspace') {
        e.preventDefault();
        return handlers.undo?.();
      }
      if (code('KeyN', 'N')) {
        e.preventDefault();
        return handlers.newMatch?.();
      }
      if (code('KeyL', 'L')) {
        e.preventDefault();
        return handlers.log?.();
      }
      if (code('KeyS', 'S')) {
        e.preventDefault();
        return handlers.settings?.();
      }

      for (const roster of handlers.rosters || []) {
        const at = e.code
          ? CODES[roster].indexOf(e.code)
          : KEYS[roster].indexOf(String(e.key || '').toUpperCase());
        if (at !== -1) {
          e.preventDefault();
          if (e.shiftKey) return handlers.award?.(roster, at, -1);
          // A key held down repeats. That is one press of one finger, not a
          // stream of them, so everything after the first is dropped —
          // without this the hold would restart forty times a second and the
          // ring would never close.
          if (e.repeat) return undefined;
          // holdSlot answers true when it actually started one. When กดค้าง
          // is off it answers false and the key scores at once, which is how
          // this board has always worked.
          if (handlers.holdSlot?.(roster, at)) return undefined;
          return handlers.award?.(roster, at, 1);
        }
      }
      return undefined;
    };

    // Let go, and nothing happened. Not gated like `onKey` above: a press
    // that is already running has to be cancellable even if the finger that
    // releases it lands somewhere this hook would otherwise ignore.
    const onUp = () => handlers.release?.();

    // Alt-tab with a finger down and the keyup never arrives — the board
    // would score when the operator was no longer looking at it.
    const onBlur = () => handlers.release?.();

    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [active, handlers.rosters?.join(',')]);
}
