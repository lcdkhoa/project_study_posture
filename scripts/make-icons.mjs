// One-off generator for the PWA icons (Node built-ins only). Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [0x4f, 0x46, 0xe5];
const FG = [255, 255, 255];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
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
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x / size, y / size);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Distance from point to segment, for the tick stroke
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Shield with a tick, drawn in a box of half-size `s` centred at 0.5 (s = 0.5 is the full icon)
function glyph(s) {
  return (u, v) => {
    const x = (u - 0.5) / s, y = (v - 0.5) / s; // -1..1 inside the glyph box
    // Shield: width shrinks toward the bottom point
    const top = -0.8, bottom = 0.85;
    let inShield = false;
    if (y >= top && y <= bottom) {
      const t = (y - top) / (bottom - top);
      const half = y < 0.1 ? 0.62 : 0.62 * Math.max(0, 1 - (y - 0.1) / 0.75) ** 0.8;
      inShield = Math.abs(x) <= half + 0 * t;
    }
    if (!inShield) return BG;
    const d = Math.min(segDist(x, y, -0.3, 0.02, -0.08, 0.26), segDist(x, y, -0.08, 0.26, 0.3, -0.22));
    return d < 0.085 ? BG : FG;
  };
}

mkdirSync('public/icons', { recursive: true });
// "any" icons: glyph fills most of the canvas. Maskable: glyph inside the central 80% safe zone.
writeFileSync('public/icons/icon-192.png', png(192, glyph(0.46)));
writeFileSync('public/icons/icon-512.png', png(512, glyph(0.46)));
writeFileSync('public/icons/icon-maskable-512.png', png(512, glyph(0.34)));
console.log('icons written to public/icons');
