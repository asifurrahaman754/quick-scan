"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { userMessage } from "@/lib/errors";
import { createThumbnail, MAX_IMAGES, validateImageFile } from "@/lib/image-processing";
import { loadDrafts, updateDrafts } from "@/lib/storage";
import { createId } from "@/lib/text";
import type { CropRect, Rotation, ScanImage } from "@/types";

export function useImages() {
  const [images, setImages] = useState<ScanImage[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [restored, setRestored] = useState(false);
  const imagesRef = useRef<ScanImage[]>([]);
  const savedKeys = useRef(new Map<string, string>());
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const addQueue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  // Bring back images selected before the page was closed or killed by the OS.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const drafts = await loadDrafts();
        const revived = await Promise.all(
          drafts.map(async ({ id, name, blob, rotation, crop = null }) => {
            try {
              return { id, name, blob, rotation, crop, thumbUrl: URL.createObjectURL(await createThumbnail(blob, crop)) };
            } catch {
              return null;
            }
          }),
        );
        const usable = revived.filter((i) => i !== null);
        if (!active) return usable.forEach((i) => URL.revokeObjectURL(i.thumbUrl));
        // Empty keys mark records as stored, so unusable ones are deleted on the next sync.
        drafts.forEach((d) => savedKeys.current.set(d.id, ""));
        setImages((current) => [...usable, ...current]);
      } catch {
        // Drafts are a convenience; without storage the app still works.
      }
      if (active) setRestored(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!restored) return;
    const next = new Map(images.map((img, order) => [img.id, `${order}:${img.rotation}:${JSON.stringify(img.crop)}`]));
    const changed = images.flatMap((img, order) =>
      savedKeys.current.get(img.id) === next.get(img.id)
        ? []
        : [{ id: img.id, name: img.name, blob: img.blob, rotation: img.rotation, crop: img.crop, order }],
    );
    const removed = [...savedKeys.current.keys()].filter((id) => !next.has(id));
    savedKeys.current = next;
    if (!changed.length && !removed.length) return;
    writeQueue.current = writeQueue.current.then(() => updateDrafts(changed, removed)).catch(() => undefined);
  }, [images, restored]);

  /** Appends valid files in order. Resolves with messages for the ones that were rejected. */
  const add = useCallback((files: File[]): Promise<string[]> => {
    const task = async () => {
      const problems: string[] = [];
      let room = MAX_IMAGES - imagesRef.current.length;
      setPendingCount(files.length);
      for (const file of files) {
        if (room <= 0) {
          problems.push(`You can scan up to ${MAX_IMAGES} images at a time.`);
          break;
        }
        const invalid = validateImageFile(file);
        if (invalid) {
          problems.push(invalid);
        } else {
          try {
            const thumbUrl = URL.createObjectURL(await createThumbnail(file));
            const image: ScanImage = { id: createId(), name: file.name, blob: file, rotation: 0, crop: null, thumbUrl };
            setImages((current) => [...current, image]);
            room--;
          } catch (error) {
            problems.push(`${file.name}: ${userMessage(error, "This image is damaged or can't be read.")}`);
          }
        }
        setPendingCount((n) => Math.max(0, n - 1));
      }
      setPendingCount(0);
      return problems;
    };
    const result = addQueue.current.then(task);
    addQueue.current = result.catch(() => undefined);
    return result;
  }, []);

  const remove = useCallback((id: string) => {
    const target = imagesRef.current.find((i) => i.id === id);
    if (target) URL.revokeObjectURL(target.thumbUrl);
    setImages((current) => current.filter((i) => i.id !== id));
  }, []);

  const rotate = useCallback((id: string) => {
    setImages((current) =>
      current.map((i) => (i.id === id ? { ...i, rotation: ((i.rotation + 90) % 360) as Rotation } : i)),
    );
  }, []);

  /** Only records the area to keep; the photo itself is untouched, so a crop can be undone. */
  const crop = useCallback(async (id: string, area: CropRect | null) => {
    const target = imagesRef.current.find((i) => i.id === id);
    if (!target) return;
    const thumbUrl = URL.createObjectURL(await createThumbnail(target.blob, area));
    const latest = imagesRef.current.find((i) => i.id === id);
    if (!latest) return URL.revokeObjectURL(thumbUrl); // Removed meanwhile.
    URL.revokeObjectURL(latest.thumbUrl);
    setImages((current) => current.map((i) => (i.id === id ? { ...i, crop: area, thumbUrl } : i)));
  }, []);

  const move = useCallback((id: string, offset: -1 | 1) => {
    setImages((current) => {
      const from = current.findIndex((i) => i.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      [next[from], next[to]] = [next[to]!, next[from]!];
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    imagesRef.current.forEach((i) => URL.revokeObjectURL(i.thumbUrl));
    setImages([]);
  }, []);

  return { images, pendingCount, add, remove, rotate, crop, move, clear };
}
