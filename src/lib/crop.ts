import type { CropRect, Rotation } from "@/types";

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };
/** Smallest crop, as a fraction of each side. */
export const MIN_CROP = 0.08;

/** Which sides a drag moves; all four together move the whole frame. */
export interface CropEdges {
  left?: boolean;
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
}

/** Follows a crop as the photo turns clockwise. Rotate by 360 - rotation to go back. */
export function rotateCrop({ x, y, w, h }: CropRect, rotation: Rotation): CropRect {
  switch (rotation) {
    case 90:
      return { x: 1 - y - h, y: x, w: h, h: w };
    case 180:
      return { x: 1 - x - w, y: 1 - y - h, w, h };
    case 270:
      return { x: y, y: 1 - x - w, w: h, h: w };
    default:
      return { x, y, w, h };
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function dragCrop(start: CropRect, edges: CropEdges, dx: number, dy: number): CropRect {
  if (edges.left && edges.right && edges.top && edges.bottom) {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
  }
  let [left, top, right, bottom] = [start.x, start.y, start.x + start.w, start.y + start.h];
  if (edges.left) left = clamp(left + dx, 0, right - MIN_CROP);
  if (edges.right) right = clamp(right + dx, left + MIN_CROP, 1);
  if (edges.top) top = clamp(top + dy, 0, bottom - MIN_CROP);
  if (edges.bottom) bottom = clamp(bottom + dy, top + MIN_CROP, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function isFullCrop({ w, h }: CropRect): boolean {
  return w > 0.995 && h > 0.995;
}
