import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const ACCENT = [0x24, 0x71, 0xED];
const OUT_DIR = path.resolve('public');

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function roundedRectCoverage(x, y, size, radius) {
  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);
  const d = Math.hypot(x - cx, y - cy);
  return Math.max(0, Math.min(1, radius - d + 0.5));
}

function drawIcon(size, { fullBleed = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = fullBleed ? 0 : size * 0.22;

  // The letter sits inside the central 60% so platform maskers can crop safely.
  const apexY = size * 0.30;
  const footY = size * 0.71;
  const halfW = size * 0.155;
  const cx = size / 2;
  const stroke = size * 0.082;
  const barY = apexY + (footY - apexY) * 0.63;
  const barHalf = halfW * ((barY - apexY) / (footY - apexY)) - stroke * 0.15;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const bg = fullBleed ? 1 : roundedRectCoverage(px, py, size, radius);

      const dLeft = distToSegment(px, py, cx, apexY, cx - halfW, footY);
      const dRight = distToSegment(px, py, cx, apexY, cx + halfW, footY);
      const dBar = distToSegment(px, py, cx - barHalf, barY, cx + barHalf, barY);
      const d = Math.min(dLeft, dRight, dBar);
      const letter = Math.max(0, Math.min(1, stroke / 2 - d + 0.5));

      const i = (y * size + x) * 4;
      const mix = letter * bg;
      buf[i] = Math.round(ACCENT[0] * (1 - mix) + 255 * mix);
      buf[i + 1] = Math.round(ACCENT[1] * (1 - mix) + 255 * mix);
      buf[i + 2] = Math.round(ACCENT[2] * (1 - mix) + 255 * mix);
      buf[i + 3] = Math.round(bg * 255);
    }
  }
  return encodePng(size, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const targets = [
  ['pwa-192x192.png', 192, {}],
  ['pwa-512x512.png', 512, {}],
  ['pwa-maskable-512x512.png', 512, { fullBleed: true }],
  ['apple-touch-icon.png', 180, {}],
  ['favicon-32x32.png', 32, {}],
];

for (const [name, size, opts] of targets) {
  const png = drawIcon(size, opts);
  fs.writeFileSync(path.join(OUT_DIR, name), png);
  console.log(`${name.padEnd(28)} ${size}x${size}  ${(png.length / 1024).toFixed(1)} kB`);
}
