"use client";

import { Dialog } from "@/components/ui/dialog";
import type { InstallState } from "@/hooks/use-pwa";

interface InstallDialogProps {
  open: boolean;
  onClose: () => void;
  state: InstallState;
}

export function InstallDialog({ open, onClose, state }: InstallDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Install Question Scanner">
      <InstallSteps state={state} />
    </Dialog>
  );
}

export function InstallSteps({ state }: { state: InstallState }) {
  const steps =
    state === "ios"
      ? ["Open this page in Safari.", "Tap the Share button.", "Choose Add to Home Screen, then tap Add."]
      : [
          "Open your browser's menu.",
          "Choose Install app or Add to Home screen. On a computer, look for the install icon in the address bar.",
          "Confirm to add Question Scanner.",
        ];
  return (
    <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-brand">
      {steps.map((s) => (
        <li key={s} className="pl-1">
          {s}
        </li>
      ))}
    </ol>
  );
}
