import { holdLabel } from '../../core/hold.js';
import { Button } from '../bits/Button.jsx';
import './Rail.css';

/**
 * The strip across the top.
 *
 * It carries the one thing the old board had no way of doing at all: getting
 * back to the list of boards. There was no link, no button and no gesture —
 * the only way out was editing the address bar, which is not a thing you ask
 * somebody to do with a camera running.
 */
export function Rail({
  state,
  view,
  authed,
  degraded,
  canUndo,
  onUndo,
  onLog,
  onSettings,
  onNewMatch,
  onSound,
  onHold,
  onUnlock,
}) {
  return (
    <header class="rail">
      <div class="rail__left">
        <a class="rail__back" href="/">
          <span class="rail__arrow" aria-hidden="true">
            ←
          </span>
          กระดานทั้งหมด
        </a>
        <span class="rail__sep" aria-hidden="true" />
        <span class="rail__match">แมตช์ {state.matchNo}</span>
        {state.name ? <span class="rail__name">{state.name}</span> : null}
      </div>

      <div class="rail__right">
        {degraded ? <span class="rail__warn">ออฟไลน์ — ใช้สำเนาในเครื่อง</span> : null}

        <Button surface="stage" size="sm" tone="ghost" onClick={onSound}>
          {state.sound ? 'เสียง: เปิด' : 'เสียง: ปิด'}
        </Button>
        {/*
          Next to the sound, not behind the crew code, and that placement is
          the argument. Both are settings of the MACHINE — they stay in this
          browser, they change nothing for anybody else, and an operator has
          to be able to reach them with the camera running. Everything behind
          ตั้งค่า goes to the server and needs the password; this would be the
          one thing in there that did not. See core/hold.js.
        */}
        <Button surface="stage" size="sm" tone="ghost" onClick={onHold}>
          กดค้าง: {holdLabel(state.hold)}
        </Button>
        <Button surface="stage" size="sm" tone="quiet" onClick={onUndo} disabled={!canUndo}>
          ย้อน
        </Button>
        <Button surface="stage" size="sm" tone="quiet" onClick={onLog}>
          บันทึก
        </Button>
        <Button surface="stage" size="sm" tone="quiet" onClick={onNewMatch} disabled={!view.played}>
          แมตช์ใหม่
        </Button>
        {authed ? (
          <Button surface="stage" size="sm" tone="solid" onClick={onSettings}>
            ตั้งค่า
          </Button>
        ) : (
          <Button surface="stage" size="sm" tone="quiet" onClick={onUnlock}>
            ปลดล็อกเพื่อแก้
          </Button>
        )}
      </div>
    </header>
  );
}
