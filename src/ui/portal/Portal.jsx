import { useEffect, useRef, useState } from 'preact/hooks';
import * as session from '../../data/session.js';
import { readPresets } from '../../data/people.js';
import { themes, DEFAULT_THEME } from '../../core/themes.js';
import { readExport, describeExport } from '../../core/import.js';
import { ago } from '../../core/when.js';
import { all, loading, shown, term, showArchived, archivedCount, liveCount } from '../../state/portal.js';
import { unlock } from '../../state/gate.js';
import { access, say } from '../../state/board.js';
import { Button } from '../bits/Button.jsx';
import { Field, Input, Select } from '../bits/Field.jsx';
import { Sheet } from '../bits/Sheet.jsx';
import { LookChip } from './LookChip.jsx';
import { BoardCard } from './BoardCard.jsx';
import './Portal.css';

/**
 * The front door.
 *
 * Fixed light, always, whatever board was opened last. The old one painted
 * itself in whichever theme happened to load first, so arriving here looked
 * like arriving at a scoreboard — and that is why the app and the board no
 * longer share a single colour name between them.
 */
export function Portal() {
  const [presets, setPresets] = useState([]);
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [look, setLook] = useState(DEFAULT_THEME);
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState(null);
  const file = useRef(null);

  useEffect(() => {
    session.whenReady().then(() =>
      access.value = {
        authed: session.api.authed,
        email: session.api.email,
        notListed: session.api.notListed,
        degraded: session.api.degraded,
      },
    );
    session.onAccessChange(() => {
      access.value = { ...access.value, authed: session.api.authed, email: session.api.email };
    });

    const stop = session.watchBoards(
      (list) => {
        all.value = list;
        loading.value = false;
      },
      (err) => {
        loading.value = false;
        say(`อ่านรายการกระดานไม่ได้: ${err.message}`, 'bad');
      },
    );
    readPresets().then(setPresets).catch(() => {});
    return () => stop?.();
  }, []);

  const go = (id) => {
    location.href = `/b/${id}`;
  };

  async function create() {
    const title = name.trim();
    if (!title) return say('ตั้งชื่อกระดานก่อน', 'bad');
    if (!(await unlock())) return undefined;

    setBusy(true);
    try {
      const seed = presets.find((p) => p.id === from) || null;
      go(await session.createBoard(title, seed, look));
    } catch (err) {
      say(`สร้างกระดานไม่ได้: ${err.message}`, 'bad');
      setBusy(false);
    }
    return undefined;
  }

  async function archive(board) {
    if (!(await unlock())) return;
    try {
      await session.setArchived(board.id, !board.archived);
      say(board.archived ? `เอา ${board.name} กลับมาแล้ว` : `เก็บ ${board.name} เข้ากรุแล้ว`, 'good');
    } catch (err) {
      say(`ทำไม่ได้: ${err.message}`, 'bad');
    }
  }

  async function destroy() {
    const board = doomed;
    setDoomed(null);
    if (!board || !(await unlock())) return;
    try {
      await session.deleteBoard(board.id);
      say(`ลบ ${board.name} แล้ว`, 'good');
    } catch (err) {
      say(`ลบไม่ได้: ${err.message}`, 'bad');
    }
  }

  async function bringIn(e) {
    const picked = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!picked) return;
    if (!(await unlock())) return;
    try {
      const parsed = readExport(await picked.text());
      say(describeExport(parsed));
      go(await session.importBoard(picked.name.replace(/\.json$/i, ''), parsed.state));
    } catch (err) {
      say(err.message, 'bad');
    }
  }

  const list = shown.value;

  return (
    <div class="portal">
      <header class="portal__top">
        <div>
          <h1 class="portal__title">Scoreboard</h1>
          <p class="portal__lede">ตั้งกระดานไว้ที่นี่ แล้วเปิดเล่นจากเครื่องไหนก็ได้</p>
        </div>
        <div class="portal__who">
          {access.value.authed ? (
            <>
              <span class="portal__badge">ปลดล็อกแล้ว</span>
              <Button size="sm" tone="ghost" onClick={() => session.logout()}>
                ล็อกกลับ
              </Button>
            </>
          ) : (
            <Button size="sm" tone="quiet" onClick={() => unlock()}>
              ใส่รหัสทีมงาน
            </Button>
          )}
        </div>
      </header>

      <section class="make" aria-labelledby="makeTitle">
        <h2 class="make__title" id="makeTitle">
          ตั้งกระดานใหม่
        </h2>
        <div class="make__row">
          <Field class="make__name" label="ชื่อกระดาน" id="newName">
            <Input
              id="newName"
              maxLength={40}
              placeholder="เช่น เทป 12 — ทายอินโทร"
              value={name}
              onInput={(e) => setName(e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && create()}
            />
          </Field>

          <Field class="make__from" label="เริ่มจาก" id="newFrom">
            <Select id="newFrom" value={from} onChange={(e) => setFrom(e.currentTarget.value)}>
              <option value="">กระดานเปล่า</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || 'พรีเซ็ตไม่มีชื่อ'}
                </option>
              ))}
            </Select>
          </Field>

          <Field class="make__look" label="หน้าตา" id="newLook">
            <div class="make__lookRow">
              <Select id="newLook" value={look} onChange={(e) => setLook(e.currentTarget.value)}>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              <LookChip theme={look} />
            </div>
          </Field>

          <Button class="make__go" tone="solid" onClick={create} disabled={busy}>
            {busy ? 'กำลังสร้าง…' : 'สร้างกระดาน'}
          </Button>
        </div>
        <p class="make__note">
          พิมพ์ชื่อได้เลย พอกดสร้างจะขอรหัสทีมงานก่อน เพราะกระดานขึ้นไปให้ทุกเครื่องเห็น
        </p>
      </section>

      <div class="portal__bar">
        <div class="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!showArchived.value}
            class={`tabs__tab ${showArchived.value ? '' : 'is-on'}`}
            onClick={() => (showArchived.value = false)}
          >
            ใช้อยู่ <span class="tabs__n">{liveCount.value}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showArchived.value}
            class={`tabs__tab ${showArchived.value ? 'is-on' : ''}`}
            onClick={() => (showArchived.value = true)}
          >
            ในกรุ <span class="tabs__n">{archivedCount.value}</span>
          </button>
        </div>

        <Input
          class="portal__find"
          type="search"
          placeholder="ค้นชื่อกระดานหรือชื่อเกม"
          aria-label="ค้นหากระดาน"
          value={term.value}
          onInput={(e) => (term.value = e.currentTarget.value)}
        />
      </div>

      {loading.value ? (
        <p class="portal__say">กำลังอ่านรายการกระดาน…</p>
      ) : list.length ? (
        <div class="portal__grid">
          {list.map((b) => (
            <BoardCard key={b.id} board={b} onArchive={archive} onDelete={setDoomed} busy={busy} />
          ))}
        </div>
      ) : (
        <p class="portal__say">
          {term.value.trim()
            ? 'ไม่เจอกระดานที่ชื่อตรงกับที่ค้น'
            : showArchived.value
              ? 'ยังไม่มีกระดานในกรุ'
              : 'ยังไม่มีกระดาน ตั้งอันแรกข้างบนได้เลย'}
        </p>
      )}

      <p class="portal__bring">
        มีข้อมูลจากระบบเก่า?
        <button type="button" class="portal__link" onClick={() => file.current?.click()}>
          นำเข้าจากไฟล์
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={bringIn}
        />
      </p>

      <Sheet
        open={Boolean(doomed)}
        onClose={() => setDoomed(null)}
        title={`ลบ ${doomed?.name || ''}?`}
        lede="ลบแล้วเอากลับไม่ได้ ทั้งรายชื่อและรูปในกระดานนี้จะหายไปด้วย — ถ้าแค่อยากให้พ้นหน้าแรก ใช้ เก็บเข้ากรุ แทน"
        foot={
          <>
            <Button tone="ghost" onClick={() => setDoomed(null)}>
              ไม่ลบ
            </Button>
            <Button tone="danger" onClick={destroy}>
              ลบถาวร
            </Button>
          </>
        }
      >
        <p class="portal__warn">
          กระดานนี้มีผู้เล่น {doomed?.players || 0} คน แก้ล่าสุด {doomed ? ago(doomed.updatedAt) : ''}
        </p>
      </Sheet>
    </div>
  );
}
