import { Figures } from '../bits/Figures.jsx';
import './Scoreline.css';

/**
 * The number the camera is pointed at.
 *
 * Two totals and the names they belong to. Everything else a board might want
 * to say — match point, deuce, who won — is said elsewhere, because the one
 * thing this has to do is be legible from the back of a studio.
 */
export function Scoreline({ teams, view, unit }) {
  // Who is ahead, as a class rather than as a picture. A look decides what to
  // do with it: สกอร์แบทเทิล crowns the leader and gives the other team its
  // stars, อารีน่า ignores it entirely. Level pegging crowns nobody — a crown
  // that flickers between two sides on every tap is worse than no crown.
  const ahead = view.a > view.b ? 'a' : view.b > view.a ? 'b' : null;

  return (
    <div class="scoreline">
      <Side
        name={teams.a.name}
        color={teams.a.color}
        score={view.a}
        flag={view.matchPointA}
        leading={ahead === 'a'}
        unit={unit}
      />
      <div class="scoreline__mid">
        <span class="scoreline__v">—</span>
        {view.deuceActive ? <span class="scoreline__deuce">ดิวซ์</span> : null}
      </div>
      <Side
        name={teams.b.name}
        color={teams.b.color}
        score={view.b}
        flag={view.matchPointB}
        leading={ahead === 'b'}
        unit={unit}
        mirror
      />
    </div>
  );
}

function Side({ name, color, score, flag, leading = false, unit, mirror = false }) {
  return (
    <div
      class={`scoreline__side ${mirror ? 'scoreline__side--b' : ''} ${
        leading ? 'is-leading' : ''
      }`}
      style={{ '--team': color }}
    >
      {/*
        Two slots a look may furnish, both display:none in Scoreline.css so
        อารีน่า renders exactly the three things it always rendered. They are
        real elements and not pseudos because the name, the flag and the score
        have two pseudos each and สกอร์แบทเทิล spends all six: tiles, hinge
        rod, bulb rows, checks, and the two ends of the badge.
      */}
      <span class="scoreline__kick" aria-hidden="true" />
      <span class="scoreline__crest" aria-hidden="true" />

      <p class="scoreline__name" title={name}>
        {name}
      </p>
      <Figures class="scoreline__pts" value={score} />
      {/* Empty when there is nothing to say, not a non-breaking space: `:empty`
          is how a look knows whether to draw a badge at all, and the row keeps
          its height from min-height either way. */}
      <p class="scoreline__flag">{flag ? `อีก 1 ${unit} จบ` : ''}</p>
    </div>
  );
}
