"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { DestinationIcon } from "@/components/ui/destination-icon";
import { Dialog } from "@/components/ui/dialog";
import { DESTINATIONS } from "@/constants/destinations";
import type { ResearchDestination } from "@/types";

interface ResearchDestinationModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (destination: ResearchDestination, remember: boolean) => void;
}

export function ResearchDestinationModal({ open, onClose, onSelect }: ResearchDestinationModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Where do you want to research?"
      description="Your questions have been extracted successfully."
    >
      <DestinationChoices onSelect={onSelect} />
    </Dialog>
  );
}

/** Mounted per opening, so the checkbox always starts unchecked. */
function DestinationChoices({ onSelect }: Pick<ResearchDestinationModalProps, "onSelect">) {
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {DESTINATIONS.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              disabled={busy}
              className="flex min-h-18 w-full items-center gap-4 px-4 py-3 text-left -outline-offset-2 hover:bg-sunken"
              onClick={() => {
                setBusy(true);
                onSelect(d.id, remember);
              }}
            >
              <DestinationIcon destination={d.id} className="size-7" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{d.name}</span>
                <span className="block text-sm text-soft">{d.description}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-soft" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <label className="mt-2 flex min-h-12 items-center gap-3 px-1">
        <input
          type="checkbox"
          className="size-5 accent-brand"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        Remember my choice
      </label>
    </>
  );
}
