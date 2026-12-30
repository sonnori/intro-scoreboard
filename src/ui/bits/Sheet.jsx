import { useEffect, useRef } from 'preact/hooks';
import './Sheet.css';

/**
 * A modal, on either surface.
 *
 * Built on <dialog> so the browser handles the focus trap, the inert
 * background and the top layer — all three of which the old app did by hand
 * and two of which it got wrong.
 *
 * `onClose` is wired to the element's own `close` event rather than to the
 * close button, because Escape and a backdrop click close a <dialog> without
 * telling anybody. The old gate dialog had exactly that bug: a caller
 * awaiting the answer hung forever when somebody pressed Escape.
 *
 * The scrim stays dark on both surfaces on purpose. Its job is to put the
 * board behind it in shadow, and a paper-coloured scrim over paper does not.
 */
export function Sheet({
  open,
  onClose,
  title,
  lede,
  surface = 'ui',
  wide = false,
  children,
  foot,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      class={`sheet sheet--on-${surface} ${wide ? 'sheet--wide' : ''}`}
      onClose={() => onClose?.()}
    >
      {open ? (
        <div class="sheet__body">
          <header class="sheet__top">
            <div>
              <h2 class="sheet__title">{title}</h2>
              {lede ? <p class="sheet__lede">{lede}</p> : null}
            </div>
            <button class="sheet__x" type="button" onClick={() => onClose?.()} aria-label="ปิด">
              ✕
            </button>
          </header>
          <div class="sheet__main">{children}</div>
          {foot ? <footer class="sheet__foot">{foot}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}
