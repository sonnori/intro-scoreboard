import { Face } from './Face.jsx';
import { Figures } from '../bits/Figures.jsx';
import './PlayerCard.css';

/**
 * One person on the board.
 *
 * The card itself is the +1, because during a taping the operator is pressing
 * a key or stabbing at a face, not aiming at a 24px button. The −1 is a small
 * thing in the corner on purpose: taking a point back should need a moment's
 * aim, so a thumb on the way past does not undo an answer.
 */
export function PlayerCard({
  player,
  color,
  hotkey,
  size,
  matchPoint,
  leading,
  unit,
  onAward,
  onOpen,
  onDragStart,
  dragging,
  shifted,
}) {
  return (
    <div
      class={`pcard ${dragging ? 'is-lifted' : ''} ${matchPoint ? 'is-matchpoint' : ''} ${
        leading ? 'is-leading' : ''
      }`}
      style={{ '--team': color, '--shift': `${shifted || 0}px` }}
      data-id={player.id}
    >
      <button
        class="pcard__hit"
        type="button"
        onClick={() => onAward(1)}
        onPointerDown={onDragStart}
        aria-label={`ให้ ${unit} กับ ${player.name}`}
      >
        <Face photo={player.photo} name={player.name} color={color} size={size} />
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
