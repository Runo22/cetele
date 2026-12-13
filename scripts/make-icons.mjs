#!/usr/bin/env node
// Çetele ikonları: çetele çentikleri (4 dik + 1 çapraz). Bağımlılık yok.
// Aynı geometriden public/icons/icon.svg yazılır ve PNG'ler (180/192/512 + maskable)
// bu SVG geometrisi rasterleştirilerek üretilir.
//   node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const BG = [0xc2, 0x41, 0x0c];
const FG = [0xfa, 0xf7, 0xf2];

// 100×100 birimlik tasarım alanı.
const R = 4.6; // çizgi yarıçapı
const MARKS = [
  [30, 27, 30, 73],
  [43, 27, 43, 73],
  [56, 27, 56, 73],
  [69, 27, 69, 73],
  [21, 66, 78, 34],
];

function svg() {
  const lines = MARKS.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" rx="22" fill="#${BG.map((c) => c.toString(16).padStart(2, "0")).join("")}"/>` +
    `<g stroke="#${FG.map((c) => c.toString(16).padStart(2, "0")).join("")}" stroke-width="${R * 2}" stroke-linecap="round">${lines}</g>` +
    `</svg>\n`
  );
}

function segDist(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function inRoundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), 100 - r);
  const cy = Math.min(Math.max(y, r), 100 - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

/** @param {{ size: number, rounded: boolean, scale: number }} o */
function raster({ size, rounded, scale }) {
  const SS = 4; // süper örnekleme
  const px = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let bg = 0;
      let fg = 0;
      for (let sj = 0; sj < SS; sj++) {
        for (let si = 0; si < SS; si++) {
          const x = ((i + (si + 0.5) / SS) / size) * 100;
          const y = ((j + (sj + 0.5) / SS) / size) * 100;
          if (rounded && !inRoundRect(x, y, 22)) continue;
          bg++;
          const mx = 50 + (x - 50) / scale;
          const my = 50 + (y - 50) / scale;
          if (MARKS.some((m) => segDist(mx, my, m) <= R)) fg++;
        }
      }
      const n = SS * SS;
      const a = bg / n;
      const f = bg ? fg / bg : 0;
      const o = (j * size + i) * 4;
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(BG[c] * (1 - f) + FG[c] * f);
      px[o + 3] = Math.round(a * 255);
    }
  }
  return png(size, px);
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit derinliği
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "icon.svg"), svg());
const files = {
  "icon-192.png": { size: 192, rounded: true, scale: 1 },
  "icon-512.png": { size: 512, rounded: true, scale: 1 },
  // Maskable: tam dolu zemin, motif güvenli alanda (%80).
  "icon-maskable-512.png": { size: 512, rounded: false, scale: 0.8 },
  // iOS köşeleri kendisi yuvarlar; saydamlık olmasın.
  "apple-touch-icon-180.png": { size: 180, rounded: false, scale: 0.9 },
};
for (const [name, o] of Object.entries(files)) {
  writeFileSync(join(OUT, name), raster(o));
  console.log(`✓ public/icons/${name}`);
}
console.log("✓ public/icons/icon.svg");
