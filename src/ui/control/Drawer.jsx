import { useState } from 'preact/hooks';
import { cast, commit, hidden, match, presets, say } from '../../state/board.js';
import { themes } from '../../core/themes.js';
import { SWATCHES } from '../../core/palette.js';
import * as session from '../../data/session.js';
import { Sheet } from '../bits/Sheet.jsx';
import { Button } from '../bits/Button.jsx';
import { Field, Input, Toggle } from '../bits/Field.jsx';
import { LookChip } from '../portal/LookChip.jsx';
import './Drawer.css';

/**
 * Everything about this board that is not a score.
 *
 * All of it is SETUP, so all of it goes to the server — which is why getting
 * in here needs the crew code and giving a point does not. The board page
 * holds that gate; by the time this renders, the question has been answered.
 */
export function Drawer({ open, onClose }) {
  const state = match.value;
  const [busy, setBusy] = useState(false);
  if (!state) return null;

  const set = (change) => commit({ ...state, ...change });
  const setRules = (change) => set({ rules: { ...state.rules, ...change } });
  const setGame = (change) => set({ game: { ...state.game, ...change } });
  const setTeam = (side, change) =>
    set({ teams: { ...state.teams, [side]: { ...state.teams[side], ...change } } });

  async function keepPreset() {
    const name = state.name || state.game.name;
    if (!name) return say('ตั้งชื่อกระดานก่อน จะได้รู้ว่าพรีเซ็ตนี้คืออะไร', 'bad');
    setBusy(true);
    try {
      presets.value = await session.savePreset(
        {
          name,
          mode: state.mode,
          game: { ...state.game },
          rules: { ...state.rules },
          teams: {
            a: { ...state.teams.a, players: state.teams.a.players.map(strip) },
            b: { ...state.teams.b, players: state.teams.b.players.map(strip) },
          },
          solo: { players: state.solo.players.map(strip) },
        },
        presets.value,
      );
      say(`เก็บ ${name} เป็นพรีเซ็ตแล้ว`, 'good');
    } catch (err) {
      say(`เก็บพรีเซ็ตไม่ได้: ${err.message}`, 'bad');
    }
    setBusy(false);
    return undefined;
  }

  async function dropPreset(id, name) {
    setBusy(true);
    try {
      presets.value = await session.deletePreset(id, presets.value);
      say(`ลบพรีเซ็ต ${name} แล้ว`);
    } catch (err) {
      say(`ลบไม่ได้: ${err.message}`, 'bad');
    }
    setBusy(false);
  }

  async function shelve(action, payload) {
    setBusy(true);
    try {
      const next = await session.library(action, payload, { cast: cast.value, hidden: hidden.value });
      cast.value = next.cast;
      hidden.value = next.hidden;
    } catch (err) {
      say(`แก้คลังคนไม่ได้: ${err.message}`, 'bad');
    }
    setBusy(false);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      surface="stage"
      wide
      title="ตั้งค่ากระดาน"
      lede="ทุกอย่างตรงนี้ขึ้นเซิร์ฟเวอร์ เครื่องอื่นที่เปิดกระดานนี้จะเห็นตาม — คะแนนไม่ขึ้น อยู่ในเครื่องนี้เท่านั้น"
      foot={
        <Button surface="stage" tone="solid" onClick={onClose}>
          เสร็จแล้ว
        </Button>
      }
    >
      <div class="drawer">
        <Part title="กระดานนี้">
          <Field label="ชื่อกระดาน" id="dName">
            <Input
              id="dName"
              maxLength={40}
              value={state.name || ''}
              onInput={(e) => set({ name: e.currentTarget.value })}
            />
          </Field>
          <div class="drawer__modes" role="group" aria-label="รูปแบบการเล่น">
            {[
              ['team', 'สองทีม'],
              ['solo', 'เดี่ยว'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                class={`drawer__mode ${state.mode === id ? 'is-on' : ''}`}
                aria-pressed={state.mode === id}
                onClick={() => set({ mode: id })}
              >
                {label}
              </button>
            ))}
          </div>
        </Part>

        <Part title="เกม">
          <Field label="ชื่อเกม" id="dGame" hint="ขึ้นบนป้ายกติกา เช่น ทายอินโทร">
            <Input
              id="dGame"
              maxLength={30}
              value={state.game.name}
              onInput={(e) => setGame({ name: e.currentTarget.value })}
            />
          </Field>
          <Field label="เรียกแต้มว่า" id="dUnit" hint="เช่น ข้อ แต้ม คะแนน">
            <Input
              id="dUnit"
              maxLength={10}
              value={state.game.unit}
              onInput={(e) => setGame({ unit: e.currentTarget.value || 'แต้ม' })}
            />
          </Field>
        </Part>

        <Part title="กติกา">
          <Toggle
            id="dTrack"
            label="นับไปเรื่อย ๆ"
            hint="ไม่มีเส้นชัย ไม่มีผู้ชนะ ไม่มีแต้มตัดสิน — เหมาะกับรายการที่นับสะสมทั้งเทป"
            checked={state.rules.track}
            onChange={(on) => setRules({ track: on })}
          />
          {state.rules.track ? null : (
            <>
              <Field label="ถึงกี่แต้มชนะ" id="dTarget">
                <Input
                  id="dTarget"
                  type="number"
                  min="1"
                  max="99"
                  value={state.rules.target}
                  onInput={(e) => setRules({ target: Math.max(1, Number(e.currentTarget.value) || 1) })}
                />
              </Field>
              <Toggle
                id="dDeuce"
                label="ต้องห่าง 2 แต้ม"
                hint="ถึงเป้าแล้วแต่ห่างแต้มเดียว ยังไม่จบ"
                checked={state.rules.deuce}
                onChange={(on) => setRules({ deuce: on })}
              />
              {state.rules.deuce ? (
                <Field label="ตัดที่" id="dCap" hint="0 คือไม่ตัด ปล่อยให้ดิวซ์ไปเรื่อย ๆ">
                  <Input
                    id="dCap"
                    type="number"
                    min="0"
                    max="199"
                    value={state.rules.cap}
                    onInput={(e) => setRules({ cap: Math.max(0, Number(e.currentTarget.value) || 0) })}
                  />
                </Field>
              ) : null}
            </>
          )}
        </Part>

        {state.mode === 'team' ? (
          <Part title="ทีม">
            {['a', 'b'].map((side) => (
              <div class="drawer__team" key={side}>
                <Field label={side === 'a' ? 'ทีมซ้าย' : 'ทีมขวา'} id={`dTeam${side}`}>
                  <Input
                    id={`dTeam${side}`}
                    maxLength={24}
                    value={state.teams[side].name}
                    onInput={(e) => setTeam(side, { name: e.currentTarget.value })}
                  />
                </Field>
                <div class="drawer__swatches">
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      class={`psheet__swatch ${state.teams[side].color === hex ? 'is-on' : ''}`}
                      style={{ '--swatch': hex }}
                      onClick={() => setTeam(side, { color: hex })}
                      aria-label={`สีทีม ${hex}`}
                      aria-pressed={state.teams[side].color === hex}
                    />
                  ))}
                </div>
              </div>
            ))}
          </Part>
        ) : null}

        <Part title="หน้าตา">
          <div class="drawer__looks">
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                class={`drawer__look ${state.theme === t.id ? 'is-on' : ''}`}
                aria-pressed={state.theme === t.id}
                onClick={() => set({ theme: t.id })}
              >
                <LookChip theme={t.id} />
                <span class="drawer__lookText">
                  <strong>{t.name}</strong>
                  <span>{t.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        </Part>

        <Part title="พรีเซ็ต" hint="เก็บรายชื่อกับกติกาชุดนี้ไว้ ใช้ตั้งกระดานครั้งหน้าได้เลย">
          <Button surface="stage" tone="quiet" onClick={keepPreset} disabled={busy}>
            เก็บกระดานนี้เป็นพรีเซ็ต
          </Button>
          {presets.value.length ? (
            <ul class="drawer__list">
              {presets.value.map((p) => (
                <li key={p.id}>
                  <span>{p.name || 'ไม่มีชื่อ'}</span>
                  <Button
                    surface="stage"
                    size="sm"
                    tone="danger"
                    disabled={busy}
                    onClick={() => dropPreset(p.id, p.name)}
                  >
                    ลบ
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </Part>

        <Part title="คลังคน" hint="คนที่เคยขึ้นกระดาน เอาไปใส่กระดานอื่นได้">
          {cast.value.length ? (
            <ul class="drawer__list">
              {cast.value.map((person) => (
                <li key={person.id}>
                  <span>{person.name}</span>
                  <Button
                    surface="stage"
                    size="sm"
                    tone="danger"
                    disabled={busy}
                    onClick={() => shelve('remove', { id: person.id })}
                  >
                    ลบออกจากคลัง
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p class="drawer__none">ยังไม่มีใครในคลัง คนจะเข้ามาเองเมื่อใส่รูปให้ผู้เล่น</p>
          )}
          {hidden.value.length ? (
            <Button surface="stage" size="sm" tone="ghost" onClick={() => shelve('unhideAll')}>
              เอารูปที่ซ่อนไว้ {hidden.value.length} รูปกลับมา
            </Button>
          ) : null}
        </Part>
      </div>
    </Sheet>
  );
}

const strip = ({ points, ...rest }) => rest;

function Part({ title, hint, children }) {
  return (
    <section class="drawer__part">
      <h3 class="drawer__title">{title}</h3>
      {hint ? <p class="drawer__hint">{hint}</p> : null}
      <div class="drawer__fields">{children}</div>
    </section>
  );
}
