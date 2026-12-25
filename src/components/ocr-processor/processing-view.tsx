"use client";

import { Ban, CircleAlert, CircleCheck, Clock, LoaderCircle, RotateCcw, X } from "lucide-react";
import type { OcrState } from "@/hooks/use-ocr";
import type { ImageJob, ImageStatus, ScanImage } from "@/types";

interface ProcessingViewProps {
  images: ScanImage[];
  state: OcrState;
  /** True when some text was extracted despite failures. */
  hasText: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onContinue: () => void;
  onBack: () => void;
}

export function ProcessingView(props: ProcessingViewProps) {
  const { images, state } = props;
  return (
    <section className="mx-auto max-w-xl" aria-labelledby="processing-title">
      {state.phase === "review" ? <ReviewPanel {...props} /> : <ProgressPanel {...props} />}
      <ol className="card mt-4 divide-y divide-line overflow-hidden">
        {images.map((image, index) => (
          <JobRow key={image.id} image={image} number={index + 1} job={state.jobs[image.id]} />
        ))}
      </ol>
    </section>
  );
}

function ProgressPanel({ images, state, onCancel }: ProcessingViewProps) {
  const downloading = state.download !== null;
  const percent = Math.round((downloading ? state.download! : state.progress) * 100);
  const label = downloading
    ? `Downloading OCR files, first use only — ${percent}%`
    : `Processing image ${state.current} of ${images.length} — ${percent}%`;
  return (
    <div className="card p-5">
      <h2 id="processing-title" className="text-lg font-semibold tabular-nums">
        {label}
      </h2>
      <div
        role="progressbar"
        aria-labelledby="processing-title"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-sunken"
      >
        <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-3 text-sm text-soft">Keep this screen open. Your images stay on this device.</p>
      <button type="button" className="btn btn-secondary mt-4 w-full" onClick={onCancel}>
        <X className="size-5" aria-hidden />
        Cancel
      </button>
    </div>
  );
}

function ReviewPanel({ images, state, hasText, onRetry, onContinue, onBack }: ProcessingViewProps) {
  const failed = images.filter((i) => state.jobs[i.id]?.status === "failed").length;
  return (
    <div className="card p-5" role="alert">
      <h2 id="processing-title" className="text-lg font-semibold">
        {failed} of {images.length} {images.length === 1 ? "image" : "images"} couldn&apos;t be read
      </h2>
      <p className="mt-1 text-soft">
        {hasText
          ? "Retry the failed images, or continue with the text that was extracted."
          : "Retry, or go back and choose clearer photos."}
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn btn-primary flex-1" onClick={onRetry}>
          <RotateCcw className="size-5" aria-hidden />
          Retry failed {failed === 1 ? "image" : "images"}
        </button>
        {hasText && (
          <button type="button" className="btn btn-secondary flex-1" onClick={onContinue}>
            Continue with extracted text
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Back to images
        </button>
      </div>
    </div>
  );
}

const STATUS: Record<ImageStatus, { label: string; icon: typeof Clock; className: string }> = {
  pending: { label: "Pending", icon: Clock, className: "text-soft" },
  processing: { label: "Processing", icon: LoaderCircle, className: "text-brand" },
  completed: { label: "Completed", icon: CircleCheck, className: "text-brand" },
  failed: { label: "Failed", icon: CircleAlert, className: "text-danger" },
  cancelled: { label: "Cancelled", icon: Ban, className: "text-warn" },
};

function JobRow({ image, number, job }: { image: ScanImage; number: number; job: ImageJob | undefined }) {
  const status = job?.status ?? "pending";
  const { label, icon: Icon, className } = STATUS[status];
  const empty = status === "completed" && !job?.text;
  return (
    <li className="flex items-center gap-3 p-3" data-testid="job-row" data-status={status}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img
        src={image.thumbUrl}
        alt=""
        className="size-12 rounded-lg bg-sunken object-contain"
        style={{ transform: `rotate(${image.rotation}deg)` }}
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Image {number}</p>
        {job?.error && <p className="text-sm text-soft">{job.error}</p>}
        {empty && <p className="text-sm text-soft">No text found in this image.</p>}
      </div>
      <span className={`flex items-center gap-1.5 text-sm font-medium ${className}`}>
        <Icon className={`size-4 ${status === "processing" ? "animate-spin" : ""}`} aria-hidden />
        {label}
      </span>
    </li>
  );
}
