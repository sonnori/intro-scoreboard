import { ago } from '../../core/when.js';
import { LookChip } from './LookChip.jsx';
import { Button } from '../bits/Button.jsx';
import './BoardCard.css';

/**
 * One board in the list.
 *
 * The whole card is the link, so opening a board is a click anywhere on it
 * rather than a hunt for a word. The two things that are not "open" — put
 * away and delete — sit in their own row and stop the click from reaching the
 * link, because an archive button that also navigates is a trap.
 */
export function BoardCard({ board, onArchive, onDelete, busy }) {
  const { id, name, game, mode, players, theme, archived, updatedAt } = board;

  return (
    <article class={`bcard ${archived ? 'bcard--put-away' : ''}`}>
      <a class="bcard__open" href={`/b/${id}`}>
        <span class="sr">เปิดกระดาน {name}</span>
      </a>

      <div class="bcard__head">
        <LookChip theme={theme} size="sm" />
        <span class="bcard__when">{ago(updatedAt)}</span>
      </div>

      <h3 class="bcard__name">{name}</h3>
      {game ? <p class="bcard__game">{game}</p> : null}

      <dl class="bcard__facts">
        <div>
          <dt>รูปแบบ</dt>
          <dd>{mode === 'solo' ? 'เดี่ยว' : 'สองทีม'}</dd>
        </div>
        <div>
          <dt>ผู้เล่น</dt>
          <dd>{players ? `${players} คน` : 'ยังไม่ใส่'}</dd>
        </div>
      </dl>

      <div class="bcard__acts">
        <Button
          size="sm"
          tone="ghost"
          disabled={busy}
          onClick={(e) => {
            e.preventDefault();
            onArchive(board);
          }}
        >
          {archived ? 'เอากลับมา' : 'เก็บเข้ากรุ'}
        </Button>
        <Button
          size="sm"
          tone="danger"
          disabled={busy}
          onClick={(e) => {
            e.preventDefault();
            onDelete(board);
          }}
        >
          ลบ
        </Button>
      </div>
    </article>
  );
}
