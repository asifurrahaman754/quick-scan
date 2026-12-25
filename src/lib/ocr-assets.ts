import { relaxedSimd, simd } from "wasm-feature-detect";
import { BASE_PATH, OCR_BASE, OCR_CACHE, OCR_CACHE_PREFIX, SHELL_CACHE_PREFIX } from "@/constants/ocr-assets";
import { CancelledError, UserError } from "@/lib/errors";
import type { OcrLanguage } from "@/types";

let corePromise: Promise<string> | null = null;

/** Picks the fastest engine build this device supports; only that one is downloaded. */
export function coreUrl(): Promise<string> {
  return (corePromise ??= (async () => {
    const variant = (await relaxedSimd()) ? "relaxedsimd-lstm" : (await simd()) ? "simd-lstm" : "lstm";
    return absolute(`${OCR_BASE}/tesseract-core-${variant}.wasm.js`);
  })());
}

export const absolute = (path: string) => new URL(path, window.location.origin).href;
export const workerUrl = () => absolute(`${OCR_BASE}/worker.min.js`);

async function requiredUrls(language: OcrLanguage): Promise<string[]> {
  return [
    workerUrl(),
    await coreUrl(),
    ...language.split("+").map((l) => absolute(`${OCR_BASE}/${l}.traineddata.gz`)),
  ];
}

const cacheAvailable = () => typeof caches !== "undefined";

async function missingUrls(language: OcrLanguage): Promise<string[]> {
  const cache = await caches.open(OCR_CACHE);
  const urls = await requiredUrls(language);
  const hits = await Promise.all(urls.map((u) => cache.match(u)));
  return urls.filter((_, i) => !hits[i]);
}

/**
 * Downloads any missing OCR files into Cache Storage. Each file is stored only after it has
 * arrived completely, so a cached file is always a usable file.
 */
export async function ensureOcrAssets(
  language: OcrLanguage,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!cacheAvailable()) return; // Insecure origin: the engine fetches the files itself.
  let missing: string[];
  try {
    missing = await missingUrls(language);
  } catch {
    return; // Storage blocked; same as above.
  }
  if (!missing.length) return;
  if (!navigator.onLine) {
    throw new UserError("The OCR files for this language aren't on your device yet. Connect to the internet once to download them.");
  }

  const loaded = missing.map(() => 0);
  const report = () => onProgress(loaded.reduce((a, b) => a + b, 0) / missing.length);
  await Promise.all(
    missing.map(async (url, i) => {
      try {
        const { body, headers } = await download(url, signal, (f) => {
          loaded[i] = f;
          report();
        });
        const cache = await caches.open(OCR_CACHE);
        // Without room to cache, OCR still works online.
        await cache.put(url, new Response(body, { headers })).catch(() => undefined);
      } catch (error) {
        if (signal?.aborted) throw new CancelledError();
        if (error instanceof UserError) throw error;
        throw new UserError("Couldn't download the OCR files. Check your internet connection and try again.");
      }
    }),
  );
}

async function download(url: string, signal: AbortSignal | undefined, onFraction: (f: number) => void) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const total = Number(response.headers.get("content-length")) || 0;
  const chunks: BlobPart[] = [];
  let received = 0;
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value as BlobPart);
      received += value.length;
      // Compressed transfers can exceed content-length, so clamp.
      if (total) onFraction(Math.min(0.99, received / total));
    }
  } else {
    chunks.push(await response.arrayBuffer());
  }
  onFraction(1);
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  return { body: new Blob(chunks), headers: { "content-type": type } };
}

export type OfflineStatus = "unsupported" | "not-ready" | "ready";

/** "ready" only if the app shell and every file for Bengali + English OCR are verifiably cached. */
export async function getOfflineStatus(): Promise<OfflineStatus> {
  if (!cacheAvailable() || !("serviceWorker" in navigator)) return "unsupported";
  try {
    const registration = await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`);
    if (!registration) return "unsupported";
    if (!registration.active) return "not-ready";
    const shellKeys = (await caches.keys()).filter((k) => k.startsWith(SHELL_CACHE_PREFIX));
    const shells = await Promise.all(
      shellKeys.map(async (k) => (await caches.open(k)).match(absolute(`${BASE_PATH}/`))),
    );
    if (!shells.some(Boolean)) return "not-ready";
    return (await missingUrls("ben+eng")).length ? "not-ready" : "ready";
  } catch {
    return "unsupported";
  }
}

export async function removeOldOcrCaches(): Promise<void> {
  if (!cacheAvailable()) return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(OCR_CACHE_PREFIX) && k !== OCR_CACHE).map((k) => caches.delete(k)));
  } catch {
    // Storage blocked; nothing to clean.
  }
}
