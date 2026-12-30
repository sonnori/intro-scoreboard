import { Figures } from '../bits/Figures.jsx';
import './SoloTable.css';

/**
 * The standings, for a solo match.
 *
 * Shown under the cards rather than instead of them: the cards are what the
 * operator presses and what the audience recognises, and the table is what
 * answers "who is actually ahead" when eight people are within two points.
 *
 * A tie at the top is nobody's lead, and the table says so by crowning no
 * one — the same rule core/match.js applies when deciding `leaderId`.
 */
export function SoloTable({ view, unit }) {
  if (!view.ranked.length) return null;

  return (
    <ol class="solo">
      {view.ranked.map((player, i) => (
        <li
          key={player.id}
          class={`solo__row ${view.leaderId === player.id ? 'is-leader' : ''}`}
          style={{ '--team': player.color }}
        >
          <span class="solo__place">{i + 1}</span>
          <span class="solo__who" title={player.name}>
            {player.name}
          </span>
          {view.matchPoints?.has(player.id) ? (
            <span class="solo__flag">อีก 1 {unit} จบ</span>
          ) : null}
          <Figures class="solo__pts" value={player.points} />
        </li>
      ))}
    </ol>
  );
}
