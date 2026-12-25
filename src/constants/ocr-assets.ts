import type { OcrLanguage } from "@/types";

/** Must equal the installed tesseract.js version; checked by scripts/copy-ocr-assets.mjs. */
export const OCR_ASSET_VERSION = "7.0.0";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const OCR_BASE = `${BASE_PATH}/ocr/${OCR_ASSET_VERSION}`;
export const OCR_CACHE_PREFIX = "qs-ocr-";
export const OCR_CACHE = `${OCR_CACHE_PREFIX}${OCR_ASSET_VERSION}`;
export const SHELL_CACHE_PREFIX = "qs-shell-";

export const OCR_LANGUAGES: { value: OcrLanguage; label: string }[] = [
  { value: "ben+eng", label: "Bengali + English" },
  { value: "ben", label: "Bengali" },
  { value: "eng", label: "English" },
];
