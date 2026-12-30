import { useState } from 'preact/hooks';
import { logRows, match, say } from '../../state/board.js';
import { numberEntries, toCsv } from '../../core/log.js';
import { download, safeName } from '../../core/download.js';
import { Sheet } from '../bits/Sheet.jsx';
import { Button } from '../bits/Button.jsx';
import { Toggle } from '../bits/Field.jsx';
import './LogSheet.css';

/**
 * What happened, in order, with the clock on it.
 *
 * The question an operator actually asks between takes — "hang on, who got
 * that one, and which question were we on?" — had no answer anywhere before
 * this existed. Every row is one tap, appended and never rewritten.
 *
 * Cancelled rows stay in the list, marked. Deleting them would read more
 * tidily and would be dishonest: the point of a record is that it still shows
 * the board briefly said something else. The question numbers close over the
 * gap instead, because `numberEntries` counts standing rows rather than
 * storing a number that would drift the moment one was cancelled.
 */
export function LogSheet({ open, onClose }) {
  const [onlyThis, setOnlyThis] = useState(true);
  const state = match.value;
  if (!state) return null;

  const unit = state.game.unit || 'แต้ม';
  const all = numberEntries(logRows.value);
  const rows = (onlyThis ? all.filter((e) => e.match === state.matchNo) : all).slice().reverse();

  const clock = (ms) =>
    new Date(ms).toLocaleTimeString('th-TH', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  function save() {
    if (!logRows.value.length) return say('ยังไม่มีอะไรให้บันทึก', 'bad');
    download(
      safeName([state.name || state.game.name, `แมตช์ ${state.matchNo}`], 'csv'),
      toCsv(logRows.value, { unit }),
    );
    return say('ดาวน์โหลดไฟล์แล้ว', 'good');
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      surface="stage"
      wide
      title="บันทึกการให้แต้ม"
      lede="ทุกแถวคือหนึ่งการกด เวลาจริงติดไปด้วย เอาไปเทียบกับไทม์โค้ดกล้องได้"
      foot={
        <>
          <Button surface="stage" tone="ghost" onClick={onClose}>
            ปิด
          </Button>
          <Button surface="stage" tone="solid" onClick={save}>
            โหลดเป็น CSV
          </Button>
        </>
      }
    >
      <div class="log">
        <Toggle
          id="logOnlyThis"
          label={`เฉพาะแมตช์ ${state.matchNo}`}
          hint="ปิดเพื่อดูทุกแมตช์ที่เล่นบนเครื่องนี้"
          checked={onlyThis}
          onChange={setOnlyThis}
        />

        {rows.length ? (
          <table class="log__table">
            <thead>
              <tr>
                <th scope="col">ข้อที่</th>
                <th scope="col">เวลา</th>
                <th scope="col">ผู้เล่น</th>
                <th scope="col">แต้ม</th>
                <th scope="col">คะแนน</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.seq} class={e.undone ? 'is-undone' : ''}>
                  <td class="log__no">{e.no || '—'}</td>
                  <td class="log__clock">{clock(e.at)}</td>
                  <td class="log__who">
                    {e.who}
                    {onlyThis ? null : <span class="log__match"> · แมตช์ {e.match}</span>}
                  </td>
                  <td class="log__delta">{e.delta > 0 ? `+${e.delta}` : e.delta}</td>
                  <td class="log__score">{e.team === 'solo' ? e.pts : `${e.a}–${e.b}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p class="log__empty">ยังไม่มีการให้แต้มในแมตช์นี้</p>
        )}
      </div>
    </Sheet>
  );
}
