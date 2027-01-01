import { KEYS } from '../../core/keys.js';
import { beginHold } from '../../state/holding.js';
import { PlayerCard } from './PlayerCard.jsx';
import { useReorder } from './useReorder.js';
import './Roster.css';

/**
 * A row of people.
 *
 * The cards are a fixed width rather than a fraction of the row, so adding a
 * ninth person makes the row wider instead of making eight faces smaller —
 * on a studio screen a face that shrank to fit would be the wrong trade.
 */
export function Roster({
  rosterKey,
  players,
  color,
  colorOf,
  unit,
  view,
  onAward,
  onOpen,
  onOrder,
  size,
  hold,
}) {
  const drag = useReorder(players, onOrder);
  const hotkeys = KEYS[rosterKey] || [];

  return (
    <div
      class="roster"
      data-roster={rosterKey}
      onPointerMove={drag.move}
      onPointerUp={drag.end}
      onPointerCancel={drag.end}
    >
      {players.map((player, i) => (
        <PlayerCard
          key={player.id}
          player={player}
          color={colorOf ? colorOf(player, i) : color}
          hotkey={hotkeys[i]}
          size={size}
          unit={unit}
          matchPoint={
            view?.mode === 'solo'
              ? view.matchPoints?.has(player.id)
              : rosterKey === 'a'
                ? view?.matchPointA
                : view?.matchPointB
          }
          leading={view?.mode === 'solo' && view.leaderId === player.id}
          dragging={drag.dragging(player.id)}
          shifted={drag.shift(i)}
          hold={hold}
          onAward={(delta) => onAward(rosterKey, player.id, delta)}
          onHoldStart={() => beginHold(rosterKey, player.id, hold)}
          onOpen={() => onOpen(rosterKey, player.id)}
          onDragStart={(e) => drag.start(e, player.id)}
        />
      ))}

      <button class="roster__add" type="button" onClick={() => onOpen(rosterKey, null)}>
        <span class="roster__plus">+</span>
        เพิ่มคน
      </button>
    </div>
  );
}
