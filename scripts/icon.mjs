/**
 * The Scoreboard mark, drawn rather than shipped as a binary.
 *
 * Same two territories and the seam between them as the board itself, with
 * the seam pushed off centre because one side is winning. Keeping it as code
 * means every size is drawn at that size instead of resampled from one file,
 * and means a second consumer can ask for a different shape of the same art
 * without anybody redrawing it by hand.
 *
 * Two shapes:
 *   rounded (default) — macOS app icon: inset, rounded corners, transparent
 *                       outside the squircle.
 *   bleed             — a plain opaque square, art to all four edges, no
 *                       alpha channel at all. For catalogues and lists that
 *                       draw the picture as-is and add their own corners.
 */
import { deflateSync } from 'node:zlib';

/* ── PNG writer (no dependencies) ───────────────────────── */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/**
 * @param {number} size
 * @param {Buffer} pixels  size*size*channels, row-major
 * @param {number} channels 4 for RGBA (colour type 6), 3 for RGB (type 2)
 */
export function png(size, pixels, channels = 4) {
  const stride = size * channels;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = channels === 4 ? 6 : 2; // RGBA or RGB
  const raw = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    // sRGB, rendering intent 0. Named in the file so a consumer that asks for
    // sRGB does not have to take it on trust.
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ── the mark ───────────────────────────────────────────── */

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

const SEAM = 0.56; // pushed off centre: one side is winning
const TEAM_A = [59, 107, 255];
const TEAM_B = [255, 68, 56];
const INK = [11, 13, 24];

export function drawIcon(size, { bleed = false } = {}) {
  const channels = bleed ? 3 : 4;
  const px = Buffer.alloc(size * size * channels);
  const inset = size * 0.055;
  const radius = size * 0.225;
  const half = size / 2 - inset;
  const lineW = Math.max(1, size * 0.014);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let alpha = 1;
      if (!bleed) {
        const cx = Math.abs(x + 0.5 - size / 2) - (half - radius);
        const cy = Math.abs(y + 0.5 - size / 2) - (half - radius);
        const d =
          Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - radius;
        alpha = Math.max(0, Math.min(1, 0.5 - d));
      }

      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const team = u < SEAM ? TEAM_A : TEAM_B;
      const glow = 0.14 + 0.55 * Math.exp(-Math.abs(u - SEAM) * 4.2) * (0.3 + 0.7 * v);
      const offset = ((u - SEAM) * size) / lineW;
      const line = Math.exp(-(offset * offset));

      const i = (y * size + x) * channels;
      for (let c = 0; c < 3; c++) {
        px[i + c] = clamp255(INK[c] + team[c] * glow + 255 * line * 0.9);
      }
      if (!bleed) px[i + 3] = clamp255(alpha * 255);
    }
  }
  return png(size, px, channels);
}
