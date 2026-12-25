"use client";

import { CircleCheck, CloudDownload, LoaderCircle } from "lucide-react";
import type { OfflineState } from "@/hooks/use-pwa";

interface OfflineStatusProps {
  offline: OfflineState;
  onDownload: () => void;
}

export function OfflineStatus({ offline, onDownload }: OfflineStatusProps) {
  const { status, progress, error } = offline;
  return (
    <div data-testid="offline-status" data-status={status}>
      {status === "ready" && (
        <p className="flex items-center gap-2">
          <CircleCheck className="size-5 shrink-0 text-brand" aria-hidden />
          Offline OCR is ready in Bengali and English.
        </p>
      )}
      {status === "checking" && <p className="text-soft">Checking offline files…</p>}
      {status === "unsupported" && (
        <p className="text-soft">Offline OCR isn&apos;t available in this browser or on this connection.</p>
      )}
      {status === "downloading" && (
        <p className="flex items-center gap-2 tabular-nums">
          <LoaderCircle className="size-5 shrink-0 animate-spin text-brand" aria-hidden />
          Downloading offline files — {Math.round(progress * 100)}%
        </p>
      )}
      {status === "not-ready" && (
        <>
          <p className="text-soft">Offline OCR isn&apos;t ready yet. Download the files once (about 8 MB).</p>
          <button type="button" className="btn btn-secondary mt-2 w-full" onClick={onDownload}>
            <CloudDownload className="size-5" aria-hidden />
            Download for offline use
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
