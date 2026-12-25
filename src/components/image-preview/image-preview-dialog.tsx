"use client";

import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { ScanImage } from "@/types";

interface ImagePreviewDialogProps {
  images: ScanImage[];
  openId: string | null;
  onChange: (id: string | null) => void;
  onRotate: (id: string) => void;
}

export function ImagePreviewDialog({ images, openId, onChange, onRotate }: ImagePreviewDialogProps) {
  const index = images.findIndex((i) => i.id === openId);
  const image = images[index];
  if (!image) return null;

  return (
    <Dialog open onClose={() => onChange(null)} title={`Image ${index + 1} of ${images.length}`} size="lg">
      <FullImage key={image.id} image={image} />
      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          className="btn-icon"
          disabled={index === 0}
          onClick={() => onChange(images[index - 1]!.id)}
          aria-label="Previous image"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onRotate(image.id)}>
          <RotateCw className="size-5" aria-hidden />
          Rotate
        </button>
        <button
          type="button"
          className="btn-icon"
          disabled={index === images.length - 1}
          onClick={() => onChange(images[index + 1]!.id)}
          aria-label="Next image"
        >
          <ChevronRight className="size-6" aria-hidden />
        </button>
      </div>
    </Dialog>
  );
}

function FullImage({ image }: { image: ScanImage }) {
  const ref = useRef<HTMLImageElement>(null);
  const { blob, rotation } = image;

  // The full-size photo is only held in memory while it is on screen.
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return (
    <div className="flex aspect-square max-h-[65dvh] w-full items-center justify-center overflow-hidden rounded-xl bg-sunken">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img
        ref={ref}
        alt="Selected page"
        className="size-full object-contain"
        style={{ transform: `rotate(${rotation}deg)` }}
      />
    </div>
  );
}
