"use client";

import { ArrowUpRight, CircleCheck, Copy, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { DestinationIcon } from "@/components/ui/destination-icon";
import { destinationName, destinationShortName } from "@/constants/destinations";
import { useClipboard } from "@/hooks/use-clipboard";
import type { ResearchDestination, ResearchOutcome } from "@/types";

interface ResearchStatusProps {
  outcome: ResearchOutcome;
  onContinue: (destination: ResearchDestination) => void;
}

/** Says exactly what happened, and offers the one next step. */
export function ResearchStatus({ outcome, onContinue }: ResearchStatusProps) {
  if (outcome.kind === "needs-selection") return null;
  const { destination } = outcome;
  const name = destinationShortName(destination);
  const isGoogle = destination === "google";

  switch (outcome.kind) {
    case "opened":
      return (
        <Panel>
          <p className="flex gap-3">
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
            <span>
              {isGoogle ? (
                "Google Search opened with your question."
              ) : outcome.prefilled ? (
                <>
                  <strong className="font-semibold">{name} opened with your prompt.</strong> Check it, then press send. If the
                  message box is empty, paste: the prompt is also copied.
                </>
              ) : (
                <>
                  <strong className="font-semibold">Prompt copied.</strong> Paste it into {name} and send it to get your
                  answers.
                </>
              )}
            </span>
          </p>
        </Panel>
      );
    case "continue":
      return (
        <Panel>
          <p>
            {isGoogle
              ? "Your text is ready. Tap to search it on Google."
              : `Your text is ready. Tap to copy the prompt and open ${name}.`}
          </p>
          <ContinueButton destination={destination} onContinue={onContinue} />
        </Panel>
      );
    case "offline":
      return (
        <Panel>
          <p className="flex gap-3">
            <WifiOff className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
            <span>
              {destinationName(destination)} needs an internet connection. Your text is safe here; continue when
              you&apos;re back online.
            </span>
          </p>
          <ContinueButton destination={destination} onContinue={onContinue} />
        </Panel>
      );
    case "open-manually":
      return (
        <Panel>
          <p>
            {isGoogle ? "" : "Prompt copied. "}Your browser blocked the new tab. Use this link to open {name}
            {isGoogle ? "." : ", then paste."}
          </p>
          <OpenLink url={outcome.url} name={name} primary />
        </Panel>
      );
    case "copy-failed":
      return <CopyFailed prompt={outcome.prompt} url={outcome.url} name={name} />;
  }
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div role="status" data-testid="research-status" className="rounded-2xl bg-brand-tint p-4">
      {children}
    </div>
  );
}

function ContinueButton({ destination, onContinue }: { destination: ResearchDestination; onContinue: ResearchStatusProps["onContinue"] }) {
  return (
    <button type="button" className="btn btn-primary mt-3 min-h-13 w-full text-base" onClick={() => onContinue(destination)}>
      <DestinationIcon destination={destination} plain className="size-5" />
      Continue to {destinationShortName(destination)}
    </button>
  );
}

function OpenLink({ url, name, primary = false }: { url: string; name: string; primary?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`btn mt-3 w-full ${primary ? "btn-primary" : "btn-secondary"}`}
    >
      Open {name}
      <ArrowUpRight className="size-5" aria-hidden />
    </a>
  );
}

function CopyFailed({ prompt, url, name }: { prompt: string; url: string; name: string }) {
  const { state, copy } = useClipboard();
  return (
    <Panel>
      <p>
        Your browser didn&apos;t allow copying. Tap Copy to try again, or select the prompt below and copy it yourself, then
        open {name} and paste.
      </p>
      <textarea
        readOnly
        value={prompt}
        rows={5}
        className="field mt-3"
        aria-label="Prepared prompt"
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="gap-2 sm:flex">
        <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => void copy(prompt)}>
          <Copy className="size-5" aria-hidden />
          {state === "copied" ? "Copied" : state === "failed" ? "Copy blocked, select the text" : "Copy"}
        </button>
        <OpenLink url={url} name={name} />
      </div>
    </Panel>
  );
}
