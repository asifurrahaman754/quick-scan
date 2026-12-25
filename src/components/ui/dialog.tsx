"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "md" | "lg";
}

/**
 * Bottom sheet on phones, centred modal on larger screens. Uses the native dialog element,
 * which traps focus and lets both Escape and the Android back gesture close it.
 */
export function Dialog({ open, ...props }: DialogProps) {
  return open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ onClose, title, description, children, size = "md" }: Omit<DialogProps, "open">) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Layout effect: cleanup must run before the element is removed so focus returns to the opener.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-full overflow-hidden rounded-t-3xl bg-surface p-0 text-ink sm:m-auto sm:rounded-3xl ${
        size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
      }`}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-xl font-semibold text-balance">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-soft">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="btn-icon -mt-1.5 -mr-2" onClick={onClose} aria-label="Close">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  );
}
