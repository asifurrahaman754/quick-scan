"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dragCrop, FULL_CROP, isFullCrop, rotateCrop, type CropEdges } from "@/lib/crop";
import { userMessage } from "@/lib/errors";
import { renderPreview } from "@/lib/image-processing";
import type { CropRect, Rotation, ScanImage } from "@/types";

const HANDLES: { name: string; edges: CropEdges; position: string; cursor: string; corner?: boolean }[] = [
  { name: "top edge", edges: { top: true }, position: "left-1/2 top-0", cursor: "cursor-ns-resize" },
  { name: "bottom edge", edges: { bottom: true }, position: "left-1/2 top-full", cursor: "cursor-ns-resize" },
  { name: "left edge", edges: { left: true }, position: "left-0 top-1/2", cursor: "cursor-ew-resize" },
  { name: "right edge", edges: { right: true }, position: "left-full top-1/2", cursor: "cursor-ew-resize" },
  { name: "top left corner", edges: { top: true, left: true }, position: "left-0 top-0", cursor: "cursor-nwse-resize", corner: true },
  { name: "top right corner", edges: { top: true, right: true }, position: "left-full top-0", cursor: "cursor-nesw-resize", corner: true },
  { name: "bottom left corner", edges: { bottom: true, left: true }, position: "left-0 top-full", cursor: "cursor-nesw-resize", corner: true },
  { name: "bottom right corner", edges: { bottom: true, right: true }, position: "left-full top-full", cursor: "cursor-nwse-resize", corner: true },
];
const WHOLE_FRAME: CropEdges = { left: true, right: true, top: true, bottom: true };
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

interface ImageCropperProps {
  image: ScanImage;
  /** Receives the crop in the photo's own orientation, or null for the whole photo. */
  onApply: (crop: CropRect | null) => Promise<void>;
  onCancel: () => void;
}

export function ImageCropper({ image, onApply, onCancel }: ImageCropperProps) {
  const { blob, rotation } = image;
  const [crop, setCrop] = useState(() => rotateCrop(image.crop ?? FULL_CROP, rotation));
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ edges: CropEdges; start: CropRect; x: number; y: number } | null>(null);

  // Always shows the whole photo, so an earlier crop can be widened again.
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    renderPreview(blob, null, rotation)
      .then((preview) => {
        if (!active) return;
        url = URL.createObjectURL(preview);
        if (imgRef.current) imgRef.current.src = url;
      })
      .catch((e: unknown) => active && setError(userMessage(e, "Couldn't open this image for cropping.")));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob, rotation]);

  const begin = (e: PointerEvent<HTMLElement>, edges: CropEdges) => {
    if (e.button !== 0 || drag.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { edges, start: crop, x: e.clientX, y: e.clientY };
  };
  const follow = (e: PointerEvent<HTMLElement>) => {
    const box = imgRef.current?.getBoundingClientRect();
    const active = drag.current;
    if (!active || !box || !(e.target as HTMLElement).hasPointerCapture(e.pointerId)) return;
    setCrop(dragCrop(active.start, active.edges, (e.clientX - active.x) / box.width, (e.clientY - active.y) / box.height));
  };
  const end = () => {
    drag.current = null;
  };
  const nudge = (e: KeyboardEvent<HTMLElement>, edges: CropEdges) => {
    const arrow = ARROWS[e.key];
    if (!arrow) return;
    e.preventDefault();
    setCrop((current) => dragCrop(current, edges, arrow[0] * 0.01, arrow[1] * 0.01));
  };

  const apply = async () => {
    setSaving(true);
    try {
      await onApply(isFullCrop(crop) ? null : rotateCrop(crop, ((360 - rotation) % 360) as Rotation));
    } catch (e) {
      setError(userMessage(e, "Couldn't crop this image. Try again."));
      setSaving(false);
    }
  };

  const percent = (n: number) => `${n * 100}%`;
  return (
    <div>
      <p className="mb-3 text-sm text-soft">Drag the edges so only the questions are inside.</p>
      <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-xl bg-sunken p-5">
        <div className="relative touch-none select-none">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
          <img
            ref={imgRef}
            alt="Whole photo"
            draggable={false}
            className="block max-h-[52dvh] max-w-full"
            onLoad={() => setReady(true)}
          />
          {ready && (
            <>
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div
                  className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]"
                  style={{ left: percent(crop.x), top: percent(crop.y), width: percent(crop.w), height: percent(crop.h) }}
                />
              </div>
              <div
                data-testid="crop-frame"
                className="absolute cursor-move touch-none border-2 border-white outline outline-black/40"
                style={{ left: percent(crop.x), top: percent(crop.y), width: percent(crop.w), height: percent(crop.h) }}
                onPointerDown={(e) => begin(e, WHOLE_FRAME)}
                onPointerMove={follow}
                onLostPointerCapture={end}
              >
                {HANDLES.map(({ name, edges, position, cursor, corner }) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={`Crop ${name}`}
                    className={`absolute flex size-10 -translate-1/2 touch-none items-center justify-center ${position} ${cursor}`}
                    onPointerDown={(e) => begin(e, edges)}
                    onKeyDown={(e) => nudge(e, edges)}
                  >
                    <span className={`rounded-full border-2 border-brand bg-white ${corner ? "size-4" : "size-3"}`} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost px-3" onClick={() => setCrop(FULL_CROP)} disabled={isFullCrop(crop)}>
          Reset
        </button>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void apply()} disabled={!ready || saving}>
            Apply crop
          </button>
        </div>
      </div>
    </div>
  );
}
