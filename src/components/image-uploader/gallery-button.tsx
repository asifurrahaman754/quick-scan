"use client";

import { Images } from "lucide-react";
import { useRef } from "react";
import { ACCEPTED_TYPES } from "@/lib/image-processing";

export function GalleryButton({ onSelect }: { onSelect: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary min-h-24 flex-1 flex-col rounded-2xl text-base"
        onClick={() => input.current?.click()}
      >
        <Images className="size-7 text-brand" aria-hidden />
        Select Images
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        className="hidden"
        data-testid="gallery-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onSelect(files);
        }}
      />
    </>
  );
}
