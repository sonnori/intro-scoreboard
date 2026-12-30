import './RulesPlate.css';

/**
 * What this match is, in one line.
 *
 * It answers the question somebody walking into the studio asks: how do you
 * win this? With `track` on there is no answer, because there is no finish
 * line — so it says that instead of showing a target nobody is racing to.
 */
export function RulesPlate({ state, view }) {
  const { rules, game } = state;
  const unit = game.unit || 'แต้ม';

  const bits = rules.track
    ? ['นับไปเรื่อย ๆ ไม่มีเส้นชัย']
    : [
        `ถึง ${rules.target} ${unit}`,
        rules.deuce ? 'ต้องห่าง 2' : null,
        rules.cap > 0 ? `ตัดที่ ${rules.cap}` : null,
      ].filter(Boolean);

  return (
    <aside class="plate">
      {game.name ? <span class="plate__game">{game.name}</span> : null}
      <span class="plate__rules">{bits.join(' · ')}</span>
      <span class="plate__count">
        {view.played} {unit}
      </span>
    </aside>
  );
}
