// Runs after `next build`: writes out/sw.js with the list of app-shell files to precache.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "out");

const entries = await readdir(out, { recursive: true, withFileTypes: true });
const files = entries
  .filter((e) => e.isFile())
  .map((e) => path.relative(out, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
  .filter((f) => !f.startsWith("ocr/") && f !== "sw.js" && !f.endsWith(".map") && !f.startsWith("."))
  .sort();

const hash = createHash("sha256");
for (const f of files) hash.update(f).update(await readFile(path.join(out, f)));
const template = await readFile(path.join(root, "public/sw.js"), "utf8");
hash.update(template);
const version = hash.digest("hex").slice(0, 12);

// Next serves "index.html" at "./"; cache pages under their canonical URL.
const urls = files.map((f) => (f === "index.html" ? "./" : f.replace(/\/index\.html$/, "/")));

const sw = template
  .replace('"__SHELL_VERSION__"', JSON.stringify(version))
  .replace('["__PRECACHE_URLS__"]', JSON.stringify(urls));
if (sw.includes("__PRECACHE_URLS__") || sw.includes("__SHELL_VERSION__")) {
  throw new Error("Service worker placeholders were not replaced");
}
await writeFile(path.join(out, "sw.js"), sw);
console.log(`Service worker ${version}: ${urls.length} app-shell files precached`);
