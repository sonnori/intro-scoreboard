import { useEffect, useRef } from 'preact/hooks';
import './Stage.css';

/**
 * The 3D floor, loaded only by the themes that have one.
 *
 * three.js is about 600 kB of the bundle and สกอร์แบทเทิล — the default look
 * — does not use a single byte of it. So the arena is a dynamic import: a
 * paper board never downloads it, and an arena board gets it a moment after
 * the scores are already on screen, which is the right order. The board must
 * be readable before it is pretty.
 *
 * Everything imperative about the canvas is sealed in here. The rest of the
 * board is components and signals, and nothing else in the app knows that
 * three.js exists.
 */
export function Stage({ stage, teamA, teamB, lead, alert, energy, pulse, burst }) {
  const canvas = useRef(null);
  const arena = useRef(null);

  // Build it once, when a theme first asks for a floor.
  useEffect(() => {
    if (!stage?.visible || arena.current || !canvas.current) return undefined;
    let dead = false;
    import('../../stage/arena.js')
      .then(({ createArena }) => {
        if (dead || !canvas.current) return;
        arena.current = createArena(canvas.current);
        arena.current.setStage(stage);
      })
      .catch((err) => console.warn('เปิดฉาก 3 มิติไม่ได้ กระดานยังใช้ได้ตามปกติ', err));
    return () => {
      dead = true;
    };
  }, [stage?.visible]);

  // Tear down on unmount, not on every prop change.
  useEffect(
    () => () => {
      arena.current?.dispose();
      arena.current = null;
    },
    [],
  );

  useEffect(() => {
    if (stage) arena.current?.setStage(stage);
  }, [stage]);
  useEffect(() => {
    arena.current?.setColors(teamA, teamB);
  }, [teamA, teamB]);
  useEffect(() => {
    arena.current?.setSeam(lead ?? 0);
  }, [lead]);
  useEffect(() => {
    arena.current?.setAlert(alert ?? null);
  }, [alert]);
  useEffect(() => {
    if (energy) arena.current?.setEnergy(energy.a, energy.b);
  }, [energy?.a, energy?.b]);

  // A tap and a win are moments, not state: they arrive as a changing token
  // rather than as a value, so replaying the same score never re-fires them.
  useEffect(() => {
    if (pulse?.side) arena.current?.pulse(pulse.side);
  }, [pulse?.at]);
  useEffect(() => {
    if (burst?.color) arena.current?.burst(burst.color);
  }, [burst?.at]);

  if (!stage?.visible) return null;
  return <canvas class="stage" ref={canvas} aria-hidden="true" />;
}
