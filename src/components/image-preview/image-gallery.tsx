"use client";

import { ArrowLeft, ArrowRight, RotateCw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { ImagePreviewDialog } from "@/components/image-preview/image-preview-dialog";
import type { CropRect, ImageJob, ScanImage } from "@/types";

interface ImageGalleryProps {
  images: ScanImage[];
  jobs: Record<string, ImageJob>;
  pendingCount: number;
  onRemove: (id: string) => void;
  onRotate: (id: string) => void;
  onCrop: (id: string, crop: CropRect | null) => Promise<void>;
  onMove: (id: string, offset: -1 | 1) => void;
  onClear: () => void;
}

export function ImageGallery({ images, jobs, pendingCount, onRemove, onRotate, onCrop, onMove, onClear }: ImageGalleryProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  if (!images.length && !pendingCount) return null;

  return (
    <section aria-labelledby="gallery-title">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="gallery-title" className="font-semibold" aria-live="polite">
          {images.length} {images.length === 1 ? "image" : "images"}
          {pendingCount > 0 && <span className="font-normal text-soft"> · adding {pendingCount}…</span>}
        </h2>
        <button type="button" className="btn btn-ghost -mr-3 px-3 text-danger" onClick={onClear} disabled={!images.length}>
          <Trash2 className="size-4" aria-hidden />
          Clear All
        </button>
      </div>

      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {images.map((image, index) => {
          const number = index + 1;
          const cancelled = jobs[image.id]?.status === "cancelled";
          return (
            <li key={image.id} className="card overflow-hidden" data-testid="image-card" data-name={image.name}>
              <div className="relative">
                <button
                  type="button"
                  className="block aspect-square w-full overflow-hidden bg-sunken -outline-offset-2"
                  onClick={() => setPreviewId(image.id)}
                  aria-label={`Preview image ${number}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                  <img
                    src={image.thumbUrl}
                    alt=""
                    className="size-full object-contain transition-transform"
                    style={{ transform: `rotate(${image.rotation}deg)` }}
                  />
                </button>
                <span className="absolute top-2 left-2 flex size-7 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-paper">
                  {number}
                </span>
                {cancelled && (
                  <span className="absolute bottom-2 left-2 rounded-lg bg-warn-tint px-2 py-0.5 text-xs font-medium text-warn">
                    Cancelled
                  </span>
                )}
                <button
                  type="button"
                  className="absolute top-0 right-0 flex size-11 items-center justify-center"
                  onClick={() => onRemove(image.id)}
                  aria-label={`Remove image ${number}`}
                >
                  <span className="flex size-7 items-center justify-center rounded-lg bg-ink text-paper">
                    <X className="size-4" aria-hidden />
                  </span>
                </button>
              </div>
              <div className="flex justify-between border-t border-line">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onMove(image.id, -1)}
                  disabled={index === 0}
                  aria-label={`Move image ${number} earlier`}
                >
                  <ArrowLeft className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onRotate(image.id)}
                  aria-label={`Rotate image ${number}`}
                >
                  <RotateCw className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onMove(image.id, 1)}
                  disabled={index === images.length - 1}
                  aria-label={`Move image ${number} later`}
                >
                  <ArrowRight className="size-5" aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <ImagePreviewDialog images={images} openId={previewId} onChange={setPreviewId} onRotate={onRotate} onCrop={onCrop} />
    </section>
  );
}
