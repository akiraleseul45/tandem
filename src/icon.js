'use strict';
// Logo de Tandem dessiné en code : deux anneaux entrelacés sur un carré sombre arrondi.
// Sert pour l'icône de la zone de notification et pour le fichier .ico du raccourci.
const zlib = require('zlib');

const RING_A = [91, 157, 255];   // bleu
const RING_B = [201, 220, 255];  // bleu clair
const BG = [22, 26, 34];

function drawLogo(size, withBackground = true) {
  const px = Buffer.alloc(size * size * 4);
  const ss = 4; // sur-échantillonnage pour l'anticrénelage
  const r = 0.25 * size, t = 0.085 * size;
  const ca = { x: 0.385 * size, y: 0.5 * size };
  const cb = { x: 0.615 * size, y: 0.5 * size };
  const radius = 0.22 * size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const fx = x + (sx + 0.5) / ss, fy = y + (sy + 0.5) / ss;
          let col = null;
          const da = Math.hypot(fx - ca.x, fy - ca.y), db = Math.hypot(fx - cb.x, fy - cb.y);
          const inA = Math.abs(da - r) < t / 2, inB = Math.abs(db - r) < t / 2;
          if (inA && inB) col = fy < size / 2 ? RING_A : RING_B; // entrelacs
          else if (inA) col = RING_A;
          else if (inB) col = RING_B;
          else if (withBackground && insideRoundRect(fx, fy, size, radius)) col = BG;
          if (col) { acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2]; acc[3] += 255; }
        }
      }
      const n = ss * ss, i = (y * size + x) * 4, a = acc[3] / n;
      if (a > 0) {
        const cov = acc[3] / 255;
        px[i] = Math.round(acc[0] / cov); px[i + 1] = Math.round(acc[1] / cov); px[i + 2] = Math.round(acc[2] / cov);
      }
      px[i + 3] = Math.round(a);
    }
  }
  return px;
}

function insideRoundRect(x, y, size, rad) {
  const m = size * 0.04;
  const x0 = m, y0 = m, x1 = size - m, y1 = size - m;
  if (x < x0 || y < y0 || x > x1 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + rad), x1 - rad), cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
  return Math.hypot(x - cx, y - cy) <= rad;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, withBackground = true) {
  const rgba = drawLogo(size, withBackground);
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function ico(sizes = [16, 24, 32, 48, 64, 128, 256]) {
  const imgs = sizes.map((s) => png(s));
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const dir = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e[0] = s >= 256 ? 0 : s; e[1] = s >= 256 ? 0 : s; e[2] = 0; e[3] = 0;
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(imgs[i].length, 8); e.writeUInt32LE(offset, 12);
    offset += imgs[i].length;
    return e;
  });
  return Buffer.concat([head, ...dir, ...imgs]);
}

module.exports = { png, ico };
