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
          return handlers.award?.(roster, at, e.shiftKey ? -1 : 1);
        }
      }
      return undefined;
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, handlers.rosters?.join(',')]);
}
