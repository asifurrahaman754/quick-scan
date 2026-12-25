// Copies the Tesseract.js worker, WASM cores and language data into public/ocr/<version>/
// so that OCR is served from our own origin and never touches a CDN.
import { cp, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nm = path.join(root, "node_modules");

const { version } = JSON.parse(await readFile(path.join(nm, "tesseract.js/package.json"), "utf8"));
const constants = await readFile(path.join(root, "src/constants/ocr-assets.ts"), "utf8");
const declared = constants.match(/OCR_ASSET_VERSION = "([^"]+)"/)?.[1];
if (declared !== version) {
  console.error(
    `OCR_ASSET_VERSION is "${declared}" but tesseract.js ${version} is installed. Update src/constants/ocr-assets.ts.`,
  );
  process.exit(1);
}

const out = path.join(root, "public/ocr", version);
await mkdir(out, { recursive: true });

const files = [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"],
  ["@tesseract.js-data/ben/4.0.0_best_int/ben.traineddata.gz"],
];

await Promise.all(
  files.map(async ([from, to]) => {
    const dest = path.join(out, to ?? path.basename(from));
    await cp(path.join(nm, from), dest);
    const { size } = await stat(dest);
    console.log(`ocr/${version}/${path.basename(dest)}  ${(size / 1048576).toFixed(1)} MB`);
  }),
);
