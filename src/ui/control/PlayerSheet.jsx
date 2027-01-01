import { useEffect, useState } from 'preact/hooks';
import { cast, commit, hidden, match, patchPlayer, say, withRoster } from '../../state/board.js';
import { freeSoloColor, SWATCHES } from '../../core/palette.js';
import { makePlayer, rosterOf } from '../../core/match.js';
import { STOCK, stockRef } from '../../core/stock.js';
import * as session from '../../data/session.js';
import { Sheet } from '../bits/Sheet.jsx';
import { Button } from '../bits/Button.jsx';
import { Field, Input } from '../bits/Field.jsx';
import { Face } from '../board/Face.jsx';
import { Cropper } from './Cropper.jsx';
import './PlayerSheet.css';

/**
 * Add somebody, or change somebody.
 *
 * Two jobs in one sheet because they are the same job from the operator's
 * side: the seat is either empty or it is not. `seat.id === null` means add.
 *
 * Adding offers the shared cast first and a blank name second. During a
 * taping the person joining has almost always been on this show before, and
 * typing a name that already exists in the library is how you end up with two
 * ก้อง and one of them with no photo.
 */
export function PlayerSheet({ open, seat, onClose }) {
  const state = match.value;
  const adding = seat && !seat.id;

  const [name, setName] = useState('');
  const [color, setColor] = useState(SWATCHES[0]);
  const [photo, setPhoto] = useState('');
  const [cropping, setCropping] = useState(null);
  const [busy, setBusy] = useState(false);

  const player =
    state && seat?.id ? rosterOf(state, seat.rosterKey).find((p) => p.id === seat.id) : null;

  // Load the seat into the form when the sheet opens on it.
  useEffect(() => {
    if (!open) return;
    setCropping(null);
    setName(player?.name || '');
    setPhoto(player?.photo || '');
    setColor(
      player?.color ||
        (seat?.rosterKey === 'solo' ? freeSoloColor(state?.solo.players || []) : SWATCHES[0]),
    );
  }, [open, seat?.id, seat?.rosterKey]);

  if (!state || !seat) return null;

  const solo = seat.rosterKey === 'solo';
  const roster = rosterOf(state, seat.rosterKey);
  const teamColor = solo ? color : state.teams[seat.rosterKey].color;
  const shelved = new Set(hidden.value);

  function pickFile(e) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropping(String(reader.result));
    reader.onerror = () => say('อ่านไฟล์รูปไม่ได้', 'bad');
    reader.readAsDataURL(file);
  }

  /** Put somebody in the seat, from the library or from the form. */
  function seatPerson(person) {
    const fresh = { ...makePlayer(person.name), photo: person.photo || '' };
    if (solo) fresh.color = freeSoloColor(roster);
    commit(withRoster(state, seat.rosterKey, [...roster, fresh]));
    onClose();
  }

  async function keep() {
    const typed = name.trim();
    if (!typed) return say('ใส่ชื่อก่อน', 'bad');

    if (adding) {
      seatPerson({ name: typed, photo });
    } else {
      commit(patchPlayer(seat.rosterKey, seat.id, { name: typed, photo, ...(solo ? { color } : {}) }));
      onClose();
    }

    // Remember the face for next time, quietly. A failure here must not undo
    // a line-up change the operator has already seen land on the board.
    if (photo) {
      setBusy(true);
      try {
        const next = await session.library('add', { name: typed, photo }, {
          cast: cast.value,
          hidden: hidden.value,
        });
        cast.value = next.cast;
        hidden.value = next.hidden;
      } catch {
        /* the board is right; the library can catch up later */
      }
      setBusy(false);
    }
    return undefined;
  }

  function drop() {
    commit(withRoster(state, seat.rosterKey, roster.filter((p) => p.id !== seat.id)));
    say(`เอา ${player?.name || 'คนนี้'} ออกจากกระดานแล้ว`);
    onClose();
  }

  const library = cast.value.filter(
    (p) => !shelved.has(p.name) && !roster.some((r) => r.name === p.name),
  );
  const shelf = STOCK.filter(
    (p) => !shelved.has(p.name) && !roster.some((r) => r.name === p.name),
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      surface="stage"
      wide={adding}
      title={adding ? 'เพิ่มคนเข้ากระดาน' : `แก้ ${player?.name || ''}`}
      lede={
        adding
          ? 'เลือกจากคลังที่เคยมา หรือพิมพ์ชื่อใหม่ข้างล่าง'
          : 'ชื่อ รูป และสีของคนนี้ — เปลี่ยนแล้วเครื่องอื่นเห็นด้วย'
      }
      foot={
        cropping ? null : (
          <>
            {player ? (
              <Button surface="stage" tone="danger" onClick={drop}>
                เอาออกจากกระดาน
              </Button>
            ) : null}
            <Button surface="stage" tone="ghost" onClick={onClose}>
              ปิด
            </Button>
            <Button surface="stage" tone="solid" onClick={keep} disabled={busy}>
              {adding ? 'เพิ่ม' : 'บันทึก'}
            </Button>
          </>
        )
      }
    >
      {cropping ? (
        <Cropper
          src={cropping}
          onDone={(data) => {
            setPhoto(data);
            setCropping(null);
          }}
          onCancel={(msg) => {
            setCropping(null);
            if (msg) say(msg, 'bad');
          }}
        />
      ) : (
        <div class="psheet">
          {adding && (library.length || shelf.length) ? (
            <section class="psheet__pick">
              <h3 class="psheet__h">มาจากคลัง</h3>
              <div class="psheet__grid">
                {library.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    class="psheet__person"
                    onClick={() => seatPerson(person)}
                  >
                    <Face
                      photo={person.photo}
                      name={person.name}
                      color={teamColor}
                      size="68px"
                      lazy
                    />
                    <span class="psheet__who">{person.name}</span>
                  </button>
                ))}
                {shelf.map((person) => (
                  <button
                    key={person.url}
                    type="button"
                    class="psheet__person"
                    onClick={() => seatPerson({ name: person.name, photo: stockRef(person.name) })}
                  >
                    <Face
                      photo={stockRef(person.name)}
                      name={person.name}
                      color={teamColor}
                      size="68px"
                      lazy
                    />
                    <span class="psheet__who">{person.name}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section class="psheet__form">
            {adding ? <h3 class="psheet__h">หรือพิมพ์ชื่อใหม่</h3> : null}

            <div class="psheet__row">
              <Face photo={photo} name={name} color={teamColor} size="104px" />

              <div class="psheet__fields">
                <Field label="ชื่อที่ขึ้นบนกระดาน" id="pName">
                  <Input
                    id="pName"
                    maxLength={24}
                    value={name}
                    onInput={(e) => setName(e.currentTarget.value)}
                    placeholder="เช่น ก้อง"
                  />
                </Field>

                <div class="psheet__photoActs">
                  <label class="psheet__file">
                    <input type="file" accept="image/*" hidden onChange={pickFile} />
                    {photo ? 'เปลี่ยนรูป' : 'ใส่รูป'}
                  </label>
                  {photo ? (
                    <Button surface="stage" size="sm" tone="ghost" onClick={() => setPhoto('')}>
                      เอารูปออก
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {solo ? (
              <Field label="สีประจำตัว" id="pColor">
                <div class="psheet__swatches" id="pColor">
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      class={`psheet__swatch ${hex === color ? 'is-on' : ''}`}
                      style={{ '--swatch': hex }}
                      onClick={() => setColor(hex)}
                      aria-label={`สี ${hex}`}
                      aria-pressed={hex === color}
                    />
                  ))}
                </div>
              </Field>
            ) : null}
          </section>
        </div>
      )}
    </Sheet>
  );
}
