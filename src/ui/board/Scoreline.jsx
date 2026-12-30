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
  return (
    <div class="scoreline">
      <Side name={teams.a.name} color={teams.a.color} score={view.a} flag={view.matchPointA} unit={unit} />
      <div class="scoreline__mid">
        <span class="scoreline__v">—</span>
        {view.deuceActive ? <span class="scoreline__deuce">ดิวซ์</span> : null}
      </div>
      <Side
        name={teams.b.name}
        color={teams.b.color}
        score={view.b}
        flag={view.matchPointB}
        unit={unit}
        mirror
      />
    </div>
  );
}

function Side({ name, color, score, flag, unit, mirror = false }) {
  return (
    <div class={`scoreline__side ${mirror ? 'scoreline__side--b' : ''}`} style={{ '--team': color }}>
      <p class="scoreline__name" title={name}>
        {name}
      </p>
      <Figures class="scoreline__pts" value={score} />
      <p class="scoreline__flag">{flag ? `อีก 1 ${unit} จบ` : '\u00a0'}</p>
    </div>
  );
}
