import { useEffect, useState } from 'preact/hooks';
import { access, match, phase, theme, view, commit, say } from '../../state/board.js';
import { award, awardSlot, burst, newMatch, pulse, undo } from '../../state/scoring.js';
import { cancelHold, holdSlot } from '../../state/holding.js';
import { nextHold } from '../../core/hold.js';
import { openBoard } from '../../state/board.js';
import { unlock } from '../../state/gate.js';
import * as session from '../../data/session.js';
import { lead, rosterKeys, rosterOf } from '../../core/match.js';
import { Stage } from './Stage.jsx';
import { Rail } from './Rail.jsx';
import { Scoreline } from './Scoreline.jsx';
import { SoloTable } from './SoloTable.jsx';
import { Roster } from './Roster.jsx';
import { RulesPlate } from './RulesPlate.jsx';
import { Winner } from './Winner.jsx';
import { Celebrate } from './Celebrate.jsx';
import { useHotkeys } from './useHotkeys.js';
import { Drawer } from '../control/Drawer.jsx';
import { LogSheet } from '../control/LogSheet.jsx';
import { PlayerSheet } from '../control/PlayerSheet.jsx';
import { withRoster } from '../../state/board.js';
import './Board.css';

/**
 * The board.
 *
 * Mounted already dressed: index.html set data-theme from the cached mirror
 * before the first paint, so this component never sees an undressed frame and
 * never has to hide itself to avoid showing one. The old app hid the board
 * behind `hidden` and revealed it after boot, which fixed the front door and
 * left the board flashing black — the same bug, half fixed, which is what
 * started this rewrite.
 */
export function BoardPage() {
  const [sheet, setSheet] = useState(null); // 'settings' | 'log' | null
  const [editing, setEditing] = useState(null); // { rosterKey, id|null }

  useEffect(() => {
    openBoard().catch((err) => {
      console.error(err);
      say(`เปิดกระดานไม่ได้: ${err.message}`, 'bad');
    });
  }, []);

  const state = match.value;
  const v = view.value;
  const rosters = state ? rosterKeys(state) : [];

  // A sheet opening over the board takes the press with it: the ring would
  // keep filling behind a dialog and land a point on a face nobody can see.
  useEffect(() => {
    if (sheet || editing) cancelHold();
  }, [sheet, editing]);

  useHotkeys(Boolean(state) && !sheet && !editing, {
    rosters,
    award: awardSlot,
    // Passed as it is, never wrapped in an arrow that reads `state`: the
    // listener below is bound once, so a closure written here would keep
    // reporting the setting this board opened with.
    holdSlot,
    release: cancelHold,
    undo,
    newMatch,
    log: () => setSheet('log'),
    settings: () => guard(() => setSheet('settings')),
  });

  async function guard(run) {
    if (access.value.authed || (await unlock())) run();
  }

  if (phase.value === 'missing') {
    return (
      <div class="stage-root board board--say">
        <p class="board__big">ไม่พบกระดานนี้</p>
        <p class="board__small">ลิงก์อาจพิมพ์ผิด หรือกระดานถูกลบไปแล้ว</p>
        <a class="board__home" href="/">
          ← กลับไปรายการกระดาน
        </a>
      </div>
    );
  }

  if (!state || !v) {
    return (
      <div class="stage-root board board--say">
        <p class="board__small">กำลังเปิดกระดาน…</p>
      </div>
    );
  }

  const unit = state.game.unit || 'แต้ม';
  const solo = state.mode === 'solo';

  const setOrder = (rosterKey, players) => commit(withRoster(state, rosterKey, players));

  const alert = solo
    ? v.matchPoints?.size
      ? 'both'
      : null
    : v.matchPointA && v.matchPointB
      ? 'both'
      : v.matchPointA
        ? 'a'
        : v.matchPointB
          ? 'b'
          : null;

  return (
    <>
      <div class={`stage-root board ${solo ? 'board--solo' : ''}`}>
        {/*
          The look's own canvas. Empty on purpose: a theme paints its page
          furniture here — สกอร์แบทเทิล puts the woven paper tint and the two
          corner ribbons on it — without any of that reaching the DOM a
          component owns. Decoration, so it is hidden from assistive tech and
          takes no pointer.

          It is `board__look`, not `look`. `look` is the portal's swatch, and
          while this file called its canvas that too, EVERY swatch on a
          สกอร์แบทเทิล page — all 22 on the front door, the one in the
          settings sheet — matched `[data-theme='battle'] .look` through
          <html> and turned into a viewport-sized fixed overlay with ribbons
          across it. Two components, one class name, and the theme leaked out
          over the whole app.
        */}
        <div class="board__look" aria-hidden="true" />

        <Stage
          stage={theme.value.stage}
          teamA={state.teams.a.color}
          teamB={state.teams.b.color}
          lead={lead(v)}
          alert={alert}
          energy={{
            a: Math.min(1, (solo ? v.top : v.a) / Math.max(1, state.rules.target)),
            b: Math.min(1, (solo ? v.top : v.b) / Math.max(1, state.rules.target)),
          }}
          pulse={pulse.value}
          burst={burst.value}
        />

        <Rail
          state={state}
          view={v}
          authed={access.value.authed}
          degraded={access.value.degraded}
          canUndo={session.logCanUndo(
            (e) => e.match === state.matchNo && (e.team === 'solo') === solo,
          )}
          onUndo={undo}
          onLog={() => setSheet('log')}
          onSettings={() => guard(() => setSheet('settings'))}
          onNewMatch={newMatch}
          onSound={() => commit({ ...state, sound: !state.sound }, { scores: true })}
          onHold={() => {
            cancelHold();
            commit({ ...state, hold: nextHold(state.hold) }, { scores: true });
          }}
          onUnlock={() => unlock()}
        />

        <main class="board__main">
          {solo ? (
            <>
              <Roster
                rosterKey="solo"
                players={state.solo.players}
                colorOf={(p) => p.color}
                unit={unit}
                view={v}
                hold={state.hold}
                onAward={award}
                onOpen={(key, id) => guard(() => setEditing({ rosterKey: key, id }))}
                onOrder={(players) => setOrder('solo', players)}
              />
              <SoloTable view={v} unit={unit} />
            </>
          ) : (
            <>
              <Scoreline teams={state.teams} view={v} unit={unit} />
              <div class="board__sides">
                {['a', 'b'].map((side) => (
                  // The side carries its team's colour so a look can dress the
                  // wrapper itself — สกอร์แบทเทิล fuses it to the panel above
                  // into one card and closes it with a bar in this colour.
                  // Only the cards inside knew it before, and a wrapper cannot
                  // read a child's inline style.
                  <section
                    class="board__side"
                    key={side}
                    style={{ '--team': state.teams[side].color }}
                  >
                    <Roster
                      rosterKey={side}
                      players={state.teams[side].players}
                      color={state.teams[side].color}
                      unit={unit}
                      view={v}
                      hold={state.hold}
                      onAward={award}
                      onOpen={(key, id) => guard(() => setEditing({ rosterKey: key, id }))}
                      onOrder={(players) => setOrder(side, players)}
                    />
                  </section>
                ))}
              </div>
            </>
          )}

          <div class="board__foot">
            <RulesPlate state={state} view={v} />
          </div>
        </main>

        <Winner view={v} teams={state.teams} onNext={newMatch} />

        {/* Inside the board, because a win belongs to the board — but above
            everything in it, and deaf to the pointer. See Celebrate.css. */}
        <Celebrate
          burst={burst.value}
          colors={
            solo
              ? state.solo.players.map((p) => p.color)
              : [state.teams.a.color, state.teams.b.color]
          }
        />
      </div>

      {/*
        OUTSIDE the board, and that is the second half of the same fix. A
        look may only style what is inside `.board`; leaving the sheets in
        there would have let สกอร์แบทเทิล re-lay-out the settings form the
        day somebody put a .pcard in it. A modal is the app's, not the
        board's — it carries `sheet--on-stage` when it wants the theme's
        colours, which is a choice it makes for itself.
      */}
      <Drawer open={sheet === 'settings'} onClose={() => setSheet(null)} />
      <LogSheet open={sheet === 'log'} onClose={() => setSheet(null)} />
      <PlayerSheet
        open={Boolean(editing)}
        seat={editing}
        onClose={() => setEditing(null)}
      />
    </>
  );
}
