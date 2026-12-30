import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../bits/Button.jsx';
import './Cropper.css';

/** What a face is saved at. Big enough for a 4K screen, small enough that
 *  eight of them stay well clear of Firestore's 1 MB document ceiling. */
const OUT = 320;
const BOX = 260;

/**
 * Crop a portrait to a square.
 *
 * Drag to move, slider to zoom, and the circle shows exactly what the board
 * will show — the preview is the same transform as the export, computed from
 * one scale factor, so what somebody frames is what gets saved. The old crop
 * tool drew the preview and the output through separate maths and the two
 * disagreed by a few pixels at high zoom.
 *
 * Saved as JPEG, not PNG: a photograph as PNG is three to five times the
 * bytes for no visible gain, and these go into a document with a size limit.
 */
export function Cropper({ src, onDone, onCancel }) {
  const canvas = useRef(null);
  const image = useRef(null);
  const drag = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);

  // Load once per source.
  useEffect(() => {
    setReady(false);
    const img = new Image();
    img.onload = () => {
      image.current = img;
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setReady(true);
    };
    img.onerror = () => onCancel?.('รูปนี้เปิดไม่ได้');
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  /** The scale at which the image just covers the square, times the zoom. */
  const scaleFor = (img, size) => (size / Math.min(img.naturalWidth, img.naturalHeight)) * zoom;

  /** Paint `size` pixels of the framed square onto a context. */
  function paint(ctx, size) {
    const img = image.current;
    if (!img) return;
    const s = scaleFor(img, size);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    const ratio = size / BOX; // the preview and the export share one geometry
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, (size - w) / 2 + pan.x * ratio, (size - h) / 2 + pan.y * ratio, w, h);
  }

  useEffect(() => {
    if (!ready || !canvas.current) return;
    const ctx = canvas.current.getContext('2d');
    paint(ctx, BOX);
  }, [ready, zoom, pan.x, pan.y]);

  function down(e) {
    drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPan({ x: e.clientX - d.x, y: e.clientY - d.y });
  }

  function up(e) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }

  function save() {
    const out = document.createElement('canvas');
    out.width = OUT;
    out.height = OUT;
    paint(out.getContext('2d'), OUT);
    onDone(out.toDataURL('image/jpeg', 0.82));
  }

  return (
    <div class="crop">
      <div
        class="crop__box"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <canvas ref={canvas} width={BOX} height={BOX} class="crop__canvas" />
        <div class="crop__mask" aria-hidden="true" />
      </div>

      <label class="crop__zoom">
        <span class="sr">ย่อขยาย</span>
        <input
          type="range"
          min="1"
          max="3"
          step="0.02"
          value={zoom}
          onInput={(e) => setZoom(Number(e.currentTarget.value))}
        />
      </label>

      <p class="crop__hint">ลากเพื่อเลื่อน เลื่อนแถบเพื่อซูม วงกลมคือสิ่งที่กระดานจะเห็น</p>

      <div class="crop__acts">
        <Button surface="stage" tone="ghost" onClick={() => onCancel?.()}>
          ยกเลิก
        </Button>
        <Button surface="stage" tone="solid" onClick={save} disabled={!ready}>
          ใช้รูปนี้
        </Button>
      </div>
    </div>
  );
}
