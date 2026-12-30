import { useRef } from 'preact/hooks';
import { busy, dismiss, error, open, submit } from '../state/gate.js';
import { Sheet } from './bits/Sheet.jsx';
import { Button } from './bits/Button.jsx';
import { Field, Input } from './bits/Field.jsx';

/**
 * One dialog for both surfaces, because the moment it is needed is the same
 * in both: somebody is about to change something the other machines will see.
 *
 * Scoring never comes here. That is this app's one real line and it is drawn
 * in data/session.js.
 */
export function Gate() {
  const box = useRef(null);

  const send = (e) => {
    e.preventDefault();
    submit(box.current?.value);
    if (box.current) box.current.value = '';
  };

  return (
    <Sheet
      open={open.value}
      onClose={dismiss}
      title="ใส่รหัสทีมงาน"
      lede="รหัสเดียวกันทั้งกอง ใช้ตอนจะแก้อะไรที่เครื่องอื่นเห็นด้วย — กดแต้มไม่ต้องใช้"
    >
      <form onSubmit={send} class="gate">
        <Field label="รหัสทีมงาน" id="gateCode">
          <Input
            ref={box}
            id="gateCode"
            type="password"
            autocomplete="current-password"
            disabled={busy.value}
            autofocus
          />
        </Field>
        {error.value ? <p class="gate__error">{error.value}</p> : null}
        <div class="gate__row">
          <Button tone="ghost" onClick={dismiss} disabled={busy.value}>
            ยกเลิก
          </Button>
          <Button tone="solid" type="submit" disabled={busy.value}>
            {busy.value ? 'กำลังตรวจ…' : 'ปลดล็อก'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
