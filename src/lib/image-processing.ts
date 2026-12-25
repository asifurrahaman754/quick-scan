import { CancelledError, UserError } from "@/lib/errors";
import { enhancePixels } from "@/lib/pixels";
import type { PixelJob } from "@/lib/preprocess.worker";
import type { CropRect, EnhancementMode, Rotation } from "@/types";

export const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGES = 30;

const THUMB_EDGE = 480;
const PREVIEW_EDGE = 1600;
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

function cropPixels({ width, height }: Drawable, crop: CropRect | null) {
  const { x, y, w, h } = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: x * width, y: y * height, width: Math.max(1, w * width), height: Math.max(1, h * height) };
}

/** Draws the kept part of a photo, turned and scaled, onto a new canvas. */
function draw(image: Drawable, crop: CropRect | null, rotation: Rotation, scale: number, willReadFrequently: boolean) {
  const part = cropPixels(image, crop);
  const w = Math.max(1, Math.round(part.width * scale));
  const h = Math.max(1, Math.round(part.height * scale));
  const sideways = rotation === 90 || rotation === 270;
  const { canvas, ctx } = makeCanvas(sideways ? h : w, sideways ? w : h, willReadFrequently);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(image.source, part.x, part.y, part.width, part.height, -w / 2, -h / 2, w, h);
  ctx.resetTransform();
  return { canvas, ctx };
}

async function renderJpeg(blob: Blob, crop: CropRect | null, rotation: Rotation, maxEdge: number): Promise<Blob> {
  const image = await decode(blob);
  try {
    const part = cropPixels(image, crop);
    const { canvas } = draw(image, crop, rotation, Math.min(1, maxEdge / Math.max(part.width, part.height)), false);
    const out = await toBlob(canvas, "image/jpeg", 0.8);
    freeCanvas(canvas);
    return out;
  } finally {
    image.release();
  }
}

/** The gallery rotates thumbnails with CSS, so only the crop is baked in. */
export function createThumbnail(blob: Blob, crop: CropRect | null = null): Promise<Blob> {
  return renderJpeg(blob, crop, 0, THUMB_EDGE);
}

export function renderPreview(blob: Blob, crop: CropRect | null, rotation: Rotation): Promise<Blob> {
  return renderJpeg(blob, crop, rotation, PREVIEW_EDGE);
}

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

/** Crops, resizes, rotates and enhances one image for OCR. */
export async function prepareForOcr(
  blob: Blob,
  crop: CropRect | null,
  rotation: Rotation,
  mode: EnhancementMode,
  signal: AbortSignal,
): Promise<PreparedImage> {
  const image = await decode(blob);
  try {
    if (signal.aborted) throw new CancelledError();
    const part = cropPixels(image, crop);
    const edge = Math.max(part.width, part.height);
    const scale =
      edge > MAX_OCR_EDGE ? MAX_OCR_EDGE / edge : edge < MIN_OCR_EDGE ? Math.min(MAX_UPSCALE, MIN_OCR_EDGE / edge) : 1;
    const { canvas, ctx } = draw(image, crop, rotation, scale, true);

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
