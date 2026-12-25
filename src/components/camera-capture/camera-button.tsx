"use client";

import { Camera } from "lucide-react";
import { useEffect, useRef } from "react";

interface CameraButtonProps {
  onCapture: (files: File[]) => void;
  /** The browser reports a denied camera and a dismissed one the same way. */
  onCancel: () => void;
}

export function CameraButton({ onCapture, onCancel }: CameraButtonProps) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const element = input.current;
    element?.addEventListener("cancel", onCancel);
    return () => element?.removeEventListener("cancel", onCancel);
  }, [onCancel]);

  return (
    <>
      <button
        type="button"
        className="btn btn-primary min-h-24 flex-1 flex-col rounded-2xl text-base"
        onClick={() => input.current?.click()}
      >
        <Camera className="size-7" aria-hidden />
        Take Photo
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid="camera-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ""; // Allows the same file to be chosen again.
          if (files.length) onCapture(files);
        }}
      />
    </>
  );
}
