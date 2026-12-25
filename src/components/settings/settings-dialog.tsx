"use client";

import { CircleHelp, Download, RotateCcw } from "lucide-react";
import { useId, type ReactNode } from "react";
import { LanguageSelect } from "@/components/ocr-processor/language-select";
import { PromptEditor } from "@/components/prompt-editor/prompt-editor";
import { InstallSteps } from "@/components/pwa/install-dialog";
import { OfflineStatus } from "@/components/pwa/offline-status";
import { DestinationIcon } from "@/components/ui/destination-icon";
import { Dialog } from "@/components/ui/dialog";
import { RadioRow } from "@/components/ui/radio-row";
import { DESTINATIONS } from "@/constants/destinations";
import { usePreferences } from "@/hooks/use-preferences";
import type { InstallState, OfflineState } from "@/hooks/use-pwa";
import { resetPreferences, saveDestination, saveSettings } from "@/lib/preferences";
import type { EnhancementMode } from "@/types";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  offline: OfflineState;
  onDownloadOffline: () => void;
  installState: InstallState;
  onInstall: () => void;
  previewText?: string;
}

export function SettingsDialog(props: SettingsDialogProps) {
  const { open, onClose, offline, onDownloadOffline, installState, onInstall, previewText } = props;
  const { destination, settings, templates, customPrompts } = usePreferences();

  return (
    <Dialog open={open} onClose={onClose} title="Settings" description="Changes are saved on this device." size="lg">
      <div className="space-y-7 pt-2">
        <Section title="Default Research Destination">
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            <RadioRow
              name="destination"
              label="Ask every time"
              icon={<CircleHelp className="size-6 shrink-0 text-soft" aria-hidden />}
              checked={destination === null}
              onSelect={() => saveDestination(null)}
            />
            {DESTINATIONS.map((d) => (
              <RadioRow
                key={d.id}
                name="destination"
                label={d.name}
                icon={<DestinationIcon destination={d.id} />}
                checked={destination === d.id}
                onSelect={() => saveDestination(d.id)}
              />
            ))}
          </div>
          <p className="mt-2 text-sm text-soft">
            With Google Search, your question text is sent to Google as soon as it opens. ChatGPT opens with
            your prompt filled in through the link, and answers when you press send. Gemini receives nothing until you paste the
            prompt and submit it.
          </p>
        </Section>

        <Section title="Scanning">
          <div className="space-y-4">
            <LanguageSelect value={settings.ocrLanguage} onChange={(ocrLanguage) => saveSettings({ ocrLanguage })} />
            <label className="block">
              <span className="mb-1.5 block font-medium">Image enhancement</span>
              <select
                className="field"
                value={settings.enhancement}
                onChange={(e) => saveSettings({ enhancement: e.target.value as EnhancementMode })}
              >
                <option value="standard">Standard: evens out shadows and contrast</option>
                <option value="threshold">Black and white: for faint or speckled print</option>
                <option value="none">Off: use the photo as it is</option>
              </select>
            </label>
          </div>
        </Section>

        <Section title="Default AI Prompt">
          <PromptEditor
            templates={templates}
            customPrompts={customPrompts}
            selectedId={settings.promptTemplateId}
            previewText={previewText}
          />
        </Section>

        <Section title="Offline OCR">
          <OfflineStatus offline={offline} onDownload={onDownloadOffline} />
        </Section>

        <Section title="Appearance">
          <label className="flex min-h-11 items-center justify-between gap-3">
            Dark theme
            <input
              type="checkbox"
              className="size-5 accent-brand"
              checked={settings.theme === "dark"}
              onChange={(e) => saveSettings({ theme: e.target.checked ? "dark" : "light" })}
            />
          </label>
        </Section>

        {installState !== "installed" && (
          <Section title="Install the app">
            {installState === "prompt" ? (
              <button type="button" className="btn btn-secondary w-full" onClick={onInstall}>
                <Download className="size-5" aria-hidden />
                Install app
              </button>
            ) : (
              <InstallSteps state={installState} />
            )}
          </Section>
        )}

        <Section title="Reset">
          <button
            type="button"
            className="btn btn-danger w-full"
            onClick={() => {
              if (window.confirm("Reset the destination, scanning, prompt choice and theme to their defaults?")) resetPreferences();
            }}
          >
            <RotateCcw className="size-5" aria-hidden />
            Reset Preferences
          </button>
          <p className="mt-2 text-sm text-soft">Your scan history and custom templates are kept.</p>
        </Section>
      </div>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2.5 font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}
