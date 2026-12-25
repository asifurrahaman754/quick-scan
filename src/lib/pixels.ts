import type { EnhancementMode } from "@/types";

/**
 * Pure pixel operations on RGBA data, shared by the worker and the inline fallback.
 * Kept gentle on purpose: Bengali matra lines and conjuncts are thin and are easily
 * destroyed by hard thresholding or heavy blurring.
 */
export function enhancePixels(rgba: Uint8ClampedArray, width: number, height: number, mode: EnhancementMode): void {
  if (mode === "none") return;
  let gray = toGray(rgba);
  if (mode === "threshold") gray = median3(gray, width, height);
  flattenLighting(gray, width, height);
  if (mode === "threshold") applyThreshold(gray, otsu(gray));
  else stretchContrast(gray);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    rgba[p] = rgba[p + 1] = rgba[p + 2] = gray[i]!;
    rgba[p + 3] = 255;
  }
}

function toGray(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const gray = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = rgba[p]! * 0.299 + rgba[p + 1]! * 0.587 + rgba[p + 2]! * 0.114;
  }
  return gray;
}

/** Evens out shadows by scaling each pixel against the average brightness of its tile. */
function flattenLighting(gray: Uint8ClampedArray, width: number, height: number): void {
  const tile = Math.max(24, Math.round(Math.max(width, height) / 24));
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const paper = new Float32Array(cols * rows);

  // Paper brightness per tile = 80th percentile, so dense text does not darken the estimate.
  const hist = new Uint32Array(256);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      hist.fill(0);
      let n = 0;
      const yEnd = Math.min(height, (r + 1) * tile);
      const xEnd = Math.min(width, (c + 1) * tile);
      for (let y = r * tile; y < yEnd; y += 2) {
        for (let x = c * tile; x < xEnd; x += 2) {
          hist[gray[y * width + x]!]!++;
          n++;
        }
      }
      paper[r * cols + c] = percentile(hist, n, 0.8);
    }
  }

  const at = (r: number, c: number) =>
    paper[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))]!;
  for (let y = 0; y < height; y++) {
    const fy = y / tile - 0.5;
    const r = Math.floor(fy);
    const wy = fy - r;
    for (let x = 0; x < width; x++) {
      const fx = x / tile - 0.5;
      const c = Math.floor(fx);
      const wx = fx - c;
      const level =
        (at(r, c) * (1 - wx) + at(r, c + 1) * wx) * (1 - wy) + (at(r + 1, c) * (1 - wx) + at(r + 1, c + 1) * wx) * wy;
      // Capped gain keeps genuinely dark areas (photos, inverted headings) from turning to noise.
      const gain = Math.min(2.2, Math.max(1, 235 / Math.max(1, level)));
      const i = y * width + x;
      gray[i] = gray[i]! * gain;
    }
  }
}

function stretchContrast(gray: Uint8ClampedArray): void {
  const hist = histogram(gray);
  const low = percentile(hist, gray.length, 0.01);
  const high = percentile(hist, gray.length, 0.9);
  if (high - low < 40) return;
  const scale = 255 / (high - low);
  for (let i = 0; i < gray.length; i++) gray[i] = (gray[i]! - low) * scale;
}

function median3(gray: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = gray.slice();
  const w = new Uint8Array(9);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      w[0] = gray[i - width - 1]!;
      w[1] = gray[i - width]!;
      w[2] = gray[i - width + 1]!;
      w[3] = gray[i - 1]!;
      w[4] = gray[i]!;
      w[5] = gray[i + 1]!;
      w[6] = gray[i + width - 1]!;
      w[7] = gray[i + width]!;
      w[8] = gray[i + width + 1]!;
      w.sort();
      out[i] = w[4]!;
    }
  }
  return out;
}

function applyThreshold(gray: Uint8ClampedArray, level: number): void {
  for (let i = 0; i < gray.length; i++) gray[i] = gray[i]! > level ? 255 : 0;
}

function histogram(gray: Uint8ClampedArray): Uint32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]!]!++;
  return hist;
}

function percentile(hist: Uint32Array, total: number, fraction: number): number {
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v]!;
    if (seen >= total * fraction) return v;
  }
  return 255;
}

/** Otsu's method: the level that best separates ink from paper. */
function otsu(gray: Uint8ClampedArray): number {
  const hist = histogram(gray);
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v]!;
  let below = 0;
  let sumBelow = 0;
  let best = 0;
  let level = 128;
  for (let v = 0; v < 256; v++) {
    below += hist[v]!;
    if (!below) continue;
    const above = gray.length - below;
    if (!above) break;
    sumBelow += v * hist[v]!;
    const diff = sumBelow / below - (sum - sumBelow) / above;
    const variance = below * above * diff * diff;
    if (variance > best) {
      best = variance;
      level = v;
    }
  }
  return level;
}
