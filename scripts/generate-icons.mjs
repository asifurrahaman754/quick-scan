// Regenerates public/icons from the inline SVG mark. Run: node scripts/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/icons");
await mkdir(dir, { recursive: true });

// Scanner corner brackets around a question mark, drawn on a 512 grid.
const mark = `
  <g fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
    <path d="M116 186v-40a30 30 0 0 1 30-30h40M326 116h40a30 30 0 0 1 30 30v40M396 326v40a30 30 0 0 1-30 30h-40M186 396h-40a30 30 0 0 1-30-30v-40"/>
    <path d="M208 218a48 48 0 1 1 72 41c-15 9-24 19-24 37"/>
  </g>
  <circle cx="256" cy="344" r="20" fill="#fff"/>`;
const svg = (radius, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="#0b5d47"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${mark}</g>
</svg>`;

const png = (source, size, name) =>
  sharp(Buffer.from(source), { density: 300 }).resize(size, size).png().toFile(path.join(dir, name));

await Promise.all([
  writeFile(path.join(dir, "icon.svg"), svg(112)),
  png(svg(112), 192, "icon-192.png"),
  png(svg(112), 512, "icon-512.png"),
  png(svg(0, 0.8), 192, "maskable-192.png"),
  png(svg(0, 0.8), 512, "maskable-512.png"),
  png(svg(0, 0.9), 180, "apple-touch-icon.png"),
]);
