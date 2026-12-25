"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

export function DropZone({ onDrop, children }: { onDrop: (files: File[]) => void; children: ReactNode }) {
  const [active, setActive] = useState(false);
  const depth = useRef(0); // dragenter/leave also fire for child elements

  return (
    <div
      data-testid="drop-zone"
      className={`min-h-[60dvh] rounded-3xl ${active ? "outline-2 outline-offset-8 outline-brand outline-dashed" : ""}`}
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        depth.current++;
        setActive(true);
      }}
      onDragLeave={(e) => {
        if (!hasFiles(e)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setActive(false);
      }}
      onDragOver={(e) => {
        if (hasFiles(e)) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current = 0;
        setActive(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onDrop(files);
      }}
    >
      {children}
    </div>
  );
}
