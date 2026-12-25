import type { PSM, Worker as TesseractWorker } from "tesseract.js";
import { OCR_BASE } from "@/constants/ocr-assets";
import { CancelledError, UserError, userMessage } from "@/lib/errors";
import { absolute, coreUrl, ensureOcrAssets, workerUrl } from "@/lib/ocr-assets";
import { readingOrder } from "@/lib/layout";
import { cleanOcrText } from "@/lib/text";
import type { PreparedImage } from "@/lib/image-processing";
import type { OcrLanguage } from "@/types";

const IDLE_TIMEOUT = 60_000;

/**
 * "lines" keeps whole printed lines together and suits upright pages; reading order is rebuilt afterwards.
 * "auto" can cut lines short at wide gaps, but is the only one that also reads sideways text.
 */
export type PageLayout = "lines" | "auto";

/** Owns a single Tesseract worker: reused across images, released when idle or cancelled. */
class OcrEngine {
  private worker: TesseractWorker | null = null;
  private language: OcrLanguage | null = null;
  private modes: Record<PageLayout, PSM> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private onProgress: (fraction: number) => void = () => {};

  /** Downloads what is missing and starts the engine. */
  async prepare(language: OcrLanguage, onDownload: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    clearTimeout(this.idleTimer);
    if (this.worker && this.language === language) return;
    this.dispose();
    await ensureOcrAssets(language, onDownload, signal);
    if (signal.aborted) throw new CancelledError();
    try {
      const worker = await this.startWorker(language);
      if (signal.aborted) {
        void worker.terminate();
        throw new CancelledError();
      }
      this.worker = worker;
      this.language = language;
    } catch (error) {
      if (error instanceof CancelledError) throw error;
      throw new UserError(userMessage(error, "The OCR engine couldn't start. Reload the app and try again."));
    }
  }

  private async startWorker(language: OcrLanguage): Promise<TesseractWorker> {
    const [{ createWorker, OEM, PSM }, corePath] = await Promise.all([import("tesseract.js"), coreUrl()]);
    return new Promise<TesseractWorker>((resolve, reject) => {
      createWorker(language.split("+"), OEM.LSTM_ONLY, {
        workerPath: workerUrl(),
        corePath,
        langPath: absolute(OCR_BASE),
        workerBlobURL: false,
        cacheMethod: "none", // Cache Storage already holds the language files.
        logger: (m) => {
          if (m.status === "recognizing text") this.onProgress(m.progress);
        },
        // createWorker never settles when a language fails to load; this is the only signal.
        errorHandler: reject,
      })
        .then(async (worker) => {
          await worker.setParameters({ user_defined_dpi: "300" });
          this.modes = { lines: PSM.SINGLE_COLUMN, auto: PSM.AUTO };
          resolve(worker);
        })
        .catch(reject);
    });
  }

  async recognize(
    image: PreparedImage,
    layout: PageLayout,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<{ text: string; confidence: number }> {
    const { worker, modes } = this;
    if (!worker || !modes) throw new UserError("The OCR engine isn't running. Try again.");
    this.onProgress = onProgress;
    let onAbort = () => {};
    // Tesseract can't be interrupted, so cancelling kills the worker and abandons its promise.
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => {
        this.dispose();
        reject(new CancelledError());
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const read = worker
        .setParameters({ tessedit_pageseg_mode: modes[layout] })
        .then(() => worker.recognize(image.blob, {}, { text: true, blocks: true }));
      const result = await Promise.race([read, aborted]);
      const { blocks } = result.data;
      const lines = (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words)));
      return { text: cleanOcrText(readingOrder(lines, image.width, image.height)), confidence: result.data.confidence };
    } catch (error) {
      this.dispose(); // A crashed WASM instance must not be reused.
      throw error;
    } finally {
      signal.removeEventListener("abort", onAbort);
      this.onProgress = () => {};
    }
  }

  releaseWhenIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.dispose(), IDLE_TIMEOUT);
  }

  dispose(): void {
    clearTimeout(this.idleTimer);
    void this.worker?.terminate();
    this.worker = null;
    this.language = null;
  }
}

export const ocrEngine = new OcrEngine();
