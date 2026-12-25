export type ResearchDestination = "chatgpt" | "gemini" | "google";
export type DestinationPreference = ResearchDestination | null;

export type OcrLanguage = "eng" | "ben" | "ben+eng";
/** none: original pixels · standard: grayscale + even lighting + contrast · threshold: pure black and white */
export type EnhancementMode = "none" | "standard" | "threshold";
export type Theme = "light" | "dark";
export type Rotation = 0 | 90 | 180 | 270;

/** Part of a photo to keep, as fractions of its sides, before rotation. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScanImage {
  id: string;
  name: string;
  blob: Blob;
  thumbUrl: string;
  rotation: Rotation;
  /** null keeps the whole photo. */
  crop: CropRect | null;
}

export type ImageStatus = "pending" | "processing" | "completed" | "failed" | "cancelled";

export interface ImageJob {
  status: ImageStatus;
  progress: number;
  text: string;
  error?: string;
}

export interface AppSettings {
  ocrLanguage: OcrLanguage;
  enhancement: EnhancementMode;
  theme: Theme;
  promptTemplateId: string;
}

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  body: string;
  builtIn: boolean;
}

export interface ScanSession {
  id: string;
  title: string;
  text: string;
  language: OcrLanguage;
  createdAt: number;
  updatedAt: number;
  promptTemplateId: string;
}

export interface DetectedQuestion {
  id: string;
  label: string;
  text: string;
}

export type ResearchOutcome =
  /** The destination was opened. For AI destinations the prompt is on the clipboard, and also in the link if prefilled. */
  | { kind: "opened"; destination: ResearchDestination; prefilled: boolean }
  /** Clipboard or navigation needs a fresh tap from the user. */
  | { kind: "continue"; destination: ResearchDestination }
  /** Prompt is copied but the browser refused to open a tab even from a tap. */
  | { kind: "open-manually"; destination: ResearchDestination; url: string }
  | { kind: "copy-failed"; destination: ResearchDestination; prompt: string; url: string }
  | { kind: "offline"; destination: ResearchDestination }
  /** Text is too long for one Google query. */
  | { kind: "needs-selection" };
