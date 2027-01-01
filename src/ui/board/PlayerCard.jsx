import { useEffect, useRef } from 'preact/hooks';
import { Face } from './Face.jsx';
import { Figures } from '../bits/Figures.jsx';
import { cancelHold, holding, landed } from '../../state/holding.js';
import './PlayerCard.css';

/** The same 6px that tells useReorder a tap has become a drag. */
const SLOP = 6;

/**
 * One person on the board.
 *
 * The card itself is the +1, because during a taping the operator is pressing
 * a key or stabbing at a face, not aiming at a 24px button. The −1 is a small
 * thing in the corner on purpose: taking a point back should need a moment's
 * aim, so a thumb on the way past does not undo an answer.
 *
 * WHEN `hold` IS SET the card stops scoring on click and scores on a timer
 * instead, and the two must not both fire. The click is not merely ignored:
 * with a hold running, the point has already been given by the time the
 * finger comes up, so a click handler that still ran would award a second
 * one. See the guard in `tap` for the single exception — a keyboard
 * activation, which has no press to measure.
 *
 * The press is watched on `window`, not on this button, and deliberately
 * without pointer capture. Capturing here would reintroduce the bug
 * useReorder.js documents at length: the browser fires `click` on the capture
 * element, so a captured face never receives its own click and a tap scores
 * nothing. Window listeners see the finger wherever it goes and change
 * nothing about where the click lands.
 */
export function PlayerCard({
  player,
  color,
  hotkey,
  size,
  matchPoint,
  leading,
  unit,
  hold,
  onAward,
  onHoldStart,
  onOpen,
  onDragStart,
  dragging,
  shifted,
}) {
  const from = useRef(null);
  const held = holding.value?.id === player.id;
  const popped = landed.value?.id === player.id;

  // Listeners live only while a press is running. A board of twelve faces
  // would otherwise carry twelve idle subscriptions to every pointermove on
  // the page, which on a touchscreen is every frame of every drag.
  useEffect(() => {
    if (!held) return undefined;

    const moved = (e) => {
      const start = from.current;
      if (!start) return;
      // Past the slop this gesture is a drag, and useReorder has taken it.
      // A point given while the card is being carried to a new slot is a
      // point nobody asked for.
      if (Math.abs(e.clientX - start.x) > SLOP || Math.abs(e.clientY - start.y) > SLOP) {
        cancelHold();
      }
    };
    const up = () => cancelHold();

    window.addEventListener('pointermove', moved);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [held]);

  function press(e) {
    onDragStart(e);
    if (!hold) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    from.current = { x: e.clientX, y: e.clientY };
    onHoldStart();
  }

  function tap(e) {
    // `detail` is 0 when a button is activated from the keyboard. That press
    // has no duration to measure and the operator had to reach it with Tab
    // first, so it scores at once rather than being silently dropped — a
    // guard against a stray thumb should not lock out a keyboard.
    if (hold && e.detail > 0) return;
    onAward(1);
  }

  return (
    <div
      class={`pcard ${dragging ? 'is-lifted' : ''} ${matchPoint ? 'is-matchpoint' : ''} ${
        leading ? 'is-leading' : ''
      } ${held ? 'is-holding' : ''} ${popped ? 'is-scored' : ''}`}
      style={{ '--team': color, '--shift': `${shifted || 0}px` }}
      data-id={player.id}
    >
      <button
        class="pcard__hit"
        type="button"
        onClick={tap}
        onPointerDown={press}
        aria-label={
          hold
            ? `กดค้างเพื่อให้ ${unit} กับ ${player.name}`
            : `ให้ ${unit} กับ ${player.name}`
        }
      >
        <span class="pcard__ringwrap">
          <Face photo={player.photo} name={player.name} color={color} size={size} />
          {hold ? (
            <span
              class={`pcard__arc ${held ? 'is-filling' : ''} ${popped ? 'is-done' : ''}`}
              style={{ '--hold': `${hold}ms` }}
              aria-hidden="true"
            />
          ) : null}
        </span>
      </button>

      <p class="pcard__name" title={player.name}>
        {player.name}
      </p>

      <Figures class="pcard__pts" value={player.points} />

      <div class="pcard__tools">
        <button
          class="pcard__minus"
          type="button"
          onClick={() => onAward(-1)}
          disabled={!player.points}
          aria-label={`หัก ${unit} ของ ${player.name}`}
        >
          −
        </button>
        {hotkey ? <kbd class="pcard__key">{hotkey}</kbd> : null}
        <button class="pcard__edit" type="button" onClick={onOpen} aria-label={`แก้ ${player.name}`}>
          แก้
        </button>
      </div>
    </div>
  );
}
