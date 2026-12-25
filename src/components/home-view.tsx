"use client";

import { ScanText } from "lucide-react";
import { CameraButton } from "@/components/camera-capture/camera-button";
import { ImageGallery } from "@/components/image-preview/image-gallery";
import { DropZone } from "@/components/image-uploader/drop-zone";
import { GalleryButton } from "@/components/image-uploader/gallery-button";
import { LanguageSelect } from "@/components/ocr-processor/language-select";
import type { useImages } from "@/hooks/use-images";
import type { ImageJob, OcrLanguage } from "@/types";

interface HomeViewProps {
  library: ReturnType<typeof useImages>;
  jobs: Record<string, ImageJob>;
  language: OcrLanguage;
  error: string | null;
  offlineReady: boolean;
  onLanguageChange: (language: OcrLanguage) => void;
  onAddFiles: (files: File[]) => void;
  onCameraCancel: () => void;
  onSubmit: () => void;
}

export function HomeView(props: HomeViewProps) {
  const { library, jobs, language, error, offlineReady } = props;
  const { images, pendingCount } = library;
  const hasImages = images.length > 0;

  return (
    <DropZone onDrop={props.onAddFiles}>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-balance">Scan your questions</h2>
          <p className="mt-1 text-soft">
            Add photos of textbook pages. The text is read on your device.
            <span className="hidden md:inline"> You can also drop images here.</span>
          </p>
        </div>

        <div className="flex gap-3">
          <CameraButton onCapture={props.onAddFiles} onCancel={props.onCameraCancel} />
          <GalleryButton onSelect={props.onAddFiles} />
        </div>

        {error && (
          <p role="alert" className="rounded-2xl bg-danger-tint px-4 py-3 text-danger">
            {error}
          </p>
        )}

        <ImageGallery
          images={images}
          jobs={jobs}
          pendingCount={pendingCount}
          onRemove={library.remove}
          onRotate={library.rotate}
          onCrop={library.crop}
          onMove={library.move}
          onClear={library.clear}
        />

        <LanguageSelect value={language} onChange={props.onLanguageChange} />

        <div className="sticky bottom-0 -mx-4 bg-paper px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            className="btn btn-primary min-h-14 w-full text-lg"
            disabled={!hasImages || pendingCount > 0}
            onClick={props.onSubmit}
          >
            <ScanText className="size-6" aria-hidden />
            Submit
          </button>
          {offlineReady && <p className="mt-2 text-center text-sm text-soft">Offline OCR ready</p>}
        </div>
      </div>
    </DropZone>
  );
}
