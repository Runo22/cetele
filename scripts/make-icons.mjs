#!/usr/bin/env node
// Uygulama ikonları: Microsoft Fluent Emoji "Compass" (MIT, scripts/assets/LICENSE-fluentui-emoji.txt)
// gece mavisi bir zeminin ortasına yerleştirilir. Önce public/icons/icon.svg yazılır,
// PNG'ler (180/192/512 + maskable) bu SVG'lerden @resvg/resvg-js ile üretilir.
//   npm run icons
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "icons");
const compass = readFileSync(join(ROOT, "scripts", "assets", "compass.svg"), "utf8");

const viewBox = /viewBox="([^"]+)"/.exec(compass)?.[1] ?? "0 0 32 32";
const vbW = Number(viewBox.split(/\s+/)[2]);
const inner = compass.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

/**
 * @param {{ rounded: boolean, scale: number }} o  scale: pusulanın kenara oranı
 */
function svg({ rounded, scale }) {
  const size = 100 * scale;
  const off = (100 - size) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<defs><linearGradient id="bg" x1="0.2" y1="0" x2="0.8" y2="1">` +
    `<stop offset="0" stop-color="#2b5876"/><stop offset="1" stop-color="#4e4376"/></linearGradient></defs>` +
    `<rect width="100" height="100"${rounded ? ' rx="22"' : ""} fill="url(#bg)"/>` +
    // Kaynak SVG'nin kökündeki fill="none" içerideki şekillere miras kalmalı.
    `<g transform="translate(${off} ${off}) scale(${size / vbW})" fill="none">${inner}</g>` +
    `</svg>\n`
  );
}

function png(source, px) {
  return new Resvg(source, { fitTo: { mode: "width", value: px } }).render().asPng();
}

mkdirSync(OUT, { recursive: true });
const main = svg({ rounded: true, scale: 0.7 });
writeFileSync(join(OUT, "icon.svg"), main);
const files = {
  "icon-192.png": [main, 192],
  "icon-512.png": [main, 512],
  // Maskable: tam dolu zemin, pusula güvenli alanda.
  "icon-maskable-512.png": [svg({ rounded: false, scale: 0.56 }), 512],
  // iOS köşeleri kendisi yuvarlar; saydamlık olmasın.
  "apple-touch-icon-180.png": [svg({ rounded: false, scale: 0.68 }), 180],
};
for (const [name, [source, px]] of Object.entries(files)) {
  writeFileSync(join(OUT, name), png(source, px));
  console.log(`✓ public/icons/${name}`);
}
console.log("✓ public/icons/icon.svg");
