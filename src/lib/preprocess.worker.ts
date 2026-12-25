import { enhancePixels } from "@/lib/pixels";
import type { EnhancementMode } from "@/types";

export interface PixelJob {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  mode: EnhancementMode;
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<PixelJob>) => void) | null;
  postMessage(message: ArrayBuffer, transfer: Transferable[]): void;
};

scope.onmessage = ({ data }) => {
  enhancePixels(new Uint8ClampedArray(data.buffer), data.width, data.height, data.mode);
  scope.postMessage(data.buffer, [data.buffer]);
};
