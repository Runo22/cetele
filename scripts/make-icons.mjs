#!/usr/bin/env node
// npm run icons — SVG aynı zamanda tarayıcı sekmesinde kullanılan ikondur.
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const icons = new URL("../public/icons/", import.meta.url);
const source = readFileSync(new URL("icon.svg", icons), "utf8");

// iOS ve maskable ikonlarda köşeleri işletim sistemi belirler.
const square = source.replace(' rx="22"', "");
const maskable = square.replace('<g id="mark">', '<g id="mark" transform="translate(5 5) scale(.9)">');
if (square === source || maskable === square) {
  throw new Error("icon.svg içinde yuvarlak zemin ve mark grubu bekleniyor.");
}

function render(name, svg, px) {
  const image = new Resvg(svg, { fitTo: { mode: "width", value: px } }).render();
  writeFileSync(new URL(name, icons), image.asPng());
  console.log(`✓ public/icons/${name}`);
}

render("icon-192.png", source, 192);
render("icon-512.png", source, 512);
render("icon-maskable-512.png", maskable, 512);
render("apple-touch-icon-180.png", square, 180);
