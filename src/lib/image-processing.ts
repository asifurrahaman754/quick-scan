import { CancelledError, UserError } from "@/lib/errors";
import { enhancePixels } from "@/lib/pixels";
import type { PixelJob } from "@/lib/preprocess.worker";
import type { EnhancementMode, Rotation } from "@/types";

export const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGES = 30;

const THUMB_EDGE = 480;
/** About 300 dpi for a textbook page: enough for Bengali conjuncts, safe for phone memory. */
const MAX_OCR_EDGE = 2600;
const MIN_OCR_EDGE = 1600;
const MAX_UPSCALE = 2;

export function validateImageFile(file: File): string | null {
  const okType = /^image\/(jpe?g|png|webp)$/i.test(file.type);
  const okName = !file.type && /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!okType && !okName) return `${file.name}: only JPG, PNG and WEBP images are supported.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: larger than ${MAX_FILE_BYTES / 1048576} MB.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  return null;
}

type Drawable = { source: CanvasImageSource; width: number; height: number; release: () => void };

/** Decodes with EXIF orientation applied. Throws if the image is corrupted. */
async function decode(blob: Blob): Promise<Drawable> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new UserError("This image is damaged or can't be read.");
  }
}

function makeCanvas(width: number, height: number, willReadFrequently: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently });
  if (!ctx) throw new UserError("Your device ran out of memory. Close other apps, or scan fewer images at a time.");
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new RangeError("Canvas allocation failed"))), type, quality),
  );
}

/** Mobile Safari only frees canvas memory once the canvas is shrunk. */
function freeCanvas(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 0;
}

export async function createThumbnail(blob: Blob): Promise<Blob> {
  const image = await decode(blob);
  try {
    const scale = Math.min(1, THUMB_EDGE / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(image.width * scale));
    const h = Math.max(1, Math.round(image.height * scale));
    const { canvas, ctx } = makeCanvas(w, h, false);
    ctx.drawImage(image.source, 0, 0, w, h);
    const thumb = await toBlob(canvas, "image/jpeg", 0.8);
    freeCanvas(canvas);
    return thumb;
  } finally {
    image.release();
  }
}

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

/** Resizes, rotates and enhances one image for OCR. */
export async function prepareForOcr(
  blob: Blob,
  rotation: Rotation,
  mode: EnhancementMode,
  signal: AbortSignal,
): Promise<PreparedImage> {
  const image = await decode(blob);
  try {
    if (signal.aborted) throw new CancelledError();
    const edge = Math.max(image.width, image.height);
    const scale =
      edge > MAX_OCR_EDGE ? MAX_OCR_EDGE / edge : edge < MIN_OCR_EDGE ? Math.min(MAX_UPSCALE, MIN_OCR_EDGE / edge) : 1;
    const w = Math.max(1, Math.round(image.width * scale));
    const h = Math.max(1, Math.round(image.height * scale));
    const sideways = rotation === 90 || rotation === 270;
    const { canvas, ctx } = makeCanvas(sideways ? h : w, sideways ? w : h, true);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(image.source, -w / 2, -h / 2, w, h);

    if (mode !== "none") {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = await runPixelJob(pixels, mode);
      if (signal.aborted) throw new CancelledError();
      ctx.putImageData(data, 0, 0);
    }
    const out = { blob: await toBlob(canvas, "image/png"), width: canvas.width, height: canvas.height };
    freeCanvas(canvas);
    return out;
  } finally {
    image.release();
  }
}

/** Runs the pixel loops off the main thread, or inline if a worker can't start. */
async function runPixelJob(pixels: ImageData, mode: EnhancementMode): Promise<ImageData> {
  const { width, height } = pixels;
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./preprocess.worker.ts", import.meta.url), { type: "module" });
    const active = worker;
    // Copy instead of transferring so the original survives for the fallback.
    const job: PixelJob = { buffer: pixels.data.slice().buffer, width, height, mode };
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      active.onmessage = (e: MessageEvent<ArrayBuffer>) => resolve(e.data);
      active.onerror = () => reject(new Error("Pixel worker failed"));
      active.postMessage(job, [job.buffer]);
    });
    return new ImageData(new Uint8ClampedArray(buffer), width, height);
  } catch {
    enhancePixels(pixels.data, width, height, mode);
    return pixels;
  } finally {
    worker?.terminate();
  }
}
