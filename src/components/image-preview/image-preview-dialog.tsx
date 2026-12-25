"use client";

import { ChevronLeft, ChevronRight, Crop, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ImageCropper } from "@/components/image-preview/image-cropper";
import { Dialog } from "@/components/ui/dialog";
import { renderPreview } from "@/lib/image-processing";
import type { CropRect, ScanImage } from "@/types";

interface ImagePreviewDialogProps {
  images: ScanImage[];
  openId: string | null;
  onChange: (id: string | null) => void;
  onRotate: (id: string) => void;
  onCrop: (id: string, crop: CropRect | null) => Promise<void>;
}

export function ImagePreviewDialog({ images, openId, onChange, onRotate, onCrop }: ImagePreviewDialogProps) {
  const [cropping, setCropping] = useState(false);
  const index = images.findIndex((i) => i.id === openId);
  const image = images[index];
  if (!image) return null;

  if (cropping) {
    return (
      <Dialog open onClose={() => setCropping(false)} title={`Crop image ${index + 1}`} size="lg">
        <ImageCropper
          image={image}
          onCancel={() => setCropping(false)}
          onApply={async (crop) => {
            await onCrop(image.id, crop);
            setCropping(false);
          }}
        />
      </Dialog>
    );
  }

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
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setCropping(true)}>
            <Crop className="size-5" aria-hidden />
            Crop
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onRotate(image.id)}>
            <RotateCw className="size-5" aria-hidden />
            Rotate
          </button>
        </div>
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
  const { blob, rotation, crop } = image;

  // The full-size photo is only held in memory while it is on screen.
  useEffect(() => {
    let url: string | undefined;
    let active = true;
    const show = (source: Blob) => {
      if (!active) return;
      url = URL.createObjectURL(source);
      if (ref.current) ref.current.src = url;
    };
    if (crop) renderPreview(blob, crop, 0).then(show, () => show(blob));
    else show(blob);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob, crop]);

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
