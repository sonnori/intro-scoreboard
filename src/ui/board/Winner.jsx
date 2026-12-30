import './Winner.css';

/**
 * Who won, over the top of everything.
 *
 * Not a modal: a dialog would steal focus and make the operator dismiss
 * something before they could start the next match. It is a banner that sits
 * there until the score changes or somebody starts match two.
 */
export function Winner({ view, teams, onNext }) {
  if (!view.winner) return null;

  const color =
    view.mode === 'solo'
      ? view.ranked.find((p) => p.id === view.winner)?.color
      : teams[view.winner].color;

  return (
    <div class="winner" style={{ '--team': color }} role="status">
      <p class="winner__label">ผู้ชนะ</p>
      <p class="winner__who">{view.winnerName}</p>
      <button class="winner__next" type="button" onClick={onNext}>
        เริ่มแมตช์ถัดไป
      </button>
    </div>
  );
}
