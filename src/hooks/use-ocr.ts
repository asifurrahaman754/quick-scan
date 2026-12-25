"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CancelledError, userMessage } from "@/lib/errors";
import { prepareForOcr } from "@/lib/image-processing";
import { ocrEngine, type PageLayout } from "@/lib/ocr";
import { hasUsableText } from "@/lib/text";
import type { EnhancementMode, ImageJob, OcrLanguage, Rotation, ScanImage } from "@/types";

/** idle → running → review (some images failed) or back to idle */
export type OcrPhase = "idle" | "running" | "review";

export interface OcrState {
  phase: OcrPhase;
  jobs: Record<string, ImageJob>;
  /** 1-based position of the image being processed. */
  current: number;
  /** 0–1 across the whole batch. */
  progress: number;
  /** 0–1 while OCR files are downloading, otherwise null. */
  download: number | null;
}

export type OcrResult = { kind: "completed"; text: string } | { kind: "failed" } | { kind: "cancelled" };

interface OcrOptions {
  language: OcrLanguage;
  enhancement: EnhancementMode;
}

const INITIAL: OcrState = { phase: "idle", jobs: {}, current: 0, progress: 0, download: null };
/** Correctly turned pages score above 80 and wrongly turned ones below 70 (0–100 scale). */
const CONFIDENT = 75;

interface Attempt {
  flip: boolean;
  layout: PageLayout;
}
const PENDING: ImageJob = { status: "pending", progress: 0, text: "" };

export function combineText(images: ScanImage[], jobs: Record<string, ImageJob>): string {
  return images
    .map((i) => (jobs[i.id]?.status === "completed" ? jobs[i.id]!.text : ""))
    .filter(Boolean)
    .join("\n\n");
}

export function useOcr() {
  const [state, setState] = useState<OcrState>(INITIAL);
  const jobsRef = useRef<Record<string, ImageJob>>({});
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
      ocrEngine.dispose();
    },
    [],
  );

  /** Processes images one at a time, in order. With retry, completed images are kept. */
  const run = useCallback(
    async (images: ScanImage[], { language, enhancement }: OcrOptions, retry = false): Promise<OcrResult> => {
      if (controller.current) return { kind: "cancelled" };
      const abort = new AbortController();
      controller.current = abort;

      const jobs: Record<string, ImageJob> = {};
      for (const { id } of images) {
        const previous = jobsRef.current[id];
        jobs[id] = retry && previous?.status === "completed" ? previous : PENDING;
      }
      const publish = (patch: Partial<OcrState>) => {
        jobsRef.current = { ...jobs };
        const done = images.reduce((sum, i) => sum + (jobs[i.id]!.status === "failed" ? 1 : jobs[i.id]!.progress), 0);
        setState((s) => ({ ...s, jobs: jobsRef.current, progress: done / images.length, ...patch }));
      };
      publish({ phase: "running", current: 1, download: null });

      // Photos in a batch usually share an orientation, so start with the one that worked last.
      let preferred: Attempt = { flip: false, layout: "lines" };
      try {
        for (const [index, image] of images.entries()) {
          if (jobs[image.id]!.status === "completed") continue;
          jobs[image.id] = { status: "processing", progress: 0, text: "" };
          publish({ current: index + 1 });
          try {
            // Usually instant; restarts the engine if the previous image crashed it.
            await ocrEngine.prepare(language, (download) => publish({ download }), abort.signal);
            publish({ download: null });

            // An upside-down page still yields text, but it's gibberish with low confidence.
            // In that case try it the other way up, then sideways, and keep the best result.
            const attempts: Attempt[] = [
              preferred,
              { flip: !preferred.flip, layout: preferred.layout === "lines" ? "auto" : "lines" },
              { flip: preferred.flip, layout: preferred.layout === "lines" ? "auto" : "lines" },
            ];
            let best: { text: string; confidence: number; attempt: Attempt } = { text: "", confidence: -1, attempt: preferred };
            for (const [pass, attempt] of attempts.entries()) {
              const { flip, layout } = attempt;
              const share = 0.5 ** pass;
              const rotation = ((image.rotation + (flip ? 180 : 0)) % 360) as Rotation;
              const prepared = await prepareForOcr(image.blob, image.crop, rotation, enhancement, abort.signal);
              const { text, confidence } = await ocrEngine.recognize(
                prepared,
                layout,
                (p) => {
                  jobs[image.id] = { status: "processing", progress: 1 - share + p * share * 0.49, text: "" };
                  publish({});
                },
                abort.signal,
              );
              if (hasUsableText(text) && confidence > best.confidence) best = { text, confidence, attempt };
              if (best.confidence >= CONFIDENT) break;
            }
            if (best.confidence >= CONFIDENT) preferred = best.attempt;
            jobs[image.id] = { status: "completed", progress: 1, text: best.text };
          } catch (error) {
            if (abort.signal.aborted || error instanceof CancelledError) throw new CancelledError();
            jobs[image.id] = {
              status: "failed",
              progress: 0,
              text: "",
              error: userMessage(error, "Couldn't read this image. Try again, or take a clearer photo."),
            };
          }
          publish({ download: null });
        }
      } catch {
        for (const { id } of images) {
          if (jobs[id]!.status !== "completed" && jobs[id]!.status !== "failed") {
            jobs[id] = { status: "cancelled", progress: 0, text: "" };
          }
        }
        publish({ phase: "idle", download: null });
        return { kind: "cancelled" };
      } finally {
        controller.current = null;
        ocrEngine.releaseWhenIdle();
      }

      if (images.some((i) => jobs[i.id]!.status === "failed")) {
        publish({ phase: "review" });
        return { kind: "failed" };
      }
      publish({ phase: "idle" });
      return { kind: "completed", text: combineText(images, jobs) };
    },
    [],
  );

  const cancel = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    jobsRef.current = {};
    setState(INITIAL);
  }, []);

  return { state, run, cancel, reset };
}
