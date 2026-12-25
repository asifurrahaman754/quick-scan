"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export interface ToastMessage {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export type Notify = (text: string, action?: ToastMessage["action"]) => void;

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const notify = useCallback<Notify>(
    (text, action) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text, action })),
    [],
  );
  const dismiss = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismiss, 7000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  return { toast, notify, dismiss };
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 flex justify-center px-4"
    >
      {toast && (
        <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl bg-ink py-1.5 pr-1.5 pl-4 text-paper shadow-lg">
          <p className="py-1.5 text-sm break-words whitespace-pre-line">{toast.text}</p>
          {toast.action && (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold underline underline-offset-4"
              onClick={() => {
                toast.action?.run();
                onDismiss();
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
            onClick={onDismiss}
            aria-label="Dismiss message"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
