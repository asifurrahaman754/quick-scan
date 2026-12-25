"use client";

import { WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { HomeView } from "@/components/home-view";
import { Header } from "@/components/layout/header";
import { ProcessingView } from "@/components/ocr-processor/processing-view";
import { InstallDialog } from "@/components/pwa/install-dialog";
import { GoogleQueryDialog } from "@/components/research-actions/google-query-dialog";
import { ResearchDestinationModal } from "@/components/research-destination-modal/research-destination-modal";
import { HistoryDialog } from "@/components/session-history/history-dialog";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { Workspace } from "@/components/text-editor/workspace";
import { Toast, useToast } from "@/components/ui/toast";
import { useImages } from "@/hooks/use-images";
import { combineText, useOcr } from "@/hooks/use-ocr";
import { useOnline } from "@/hooks/use-online";
import { findTemplate, usePreferences } from "@/hooks/use-preferences";
import { usePwa } from "@/hooks/use-pwa";
import { useSessions } from "@/hooks/use-sessions";
import { getActiveSession, getPreferences, saveDestination, saveSettings, setActiveSession } from "@/lib/preferences";
import { runResearch } from "@/lib/research";
import { createId, defaultSessionTitle, hasUsableText } from "@/lib/text";
import type { ResearchDestination, ResearchOutcome, ScanSession } from "@/types";

type OpenDialog = "destination" | "settings" | "history" | "install" | null;

const NO_TEXT_ERROR =
  "No text was found in these images. Check that they're sharp, upright and well lit, and that the right language is selected.";

export function AppShell() {
  const { toast, notify, dismiss } = useToast();
  const { destination, settings, templates } = usePreferences();
  const library = useImages();
  const ocr = useOcr();
  const history = useSessions(notify);
  const pwa = usePwa();
  const online = useOnline();

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [outcome, setOutcome] = useState<ResearchOutcome | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  /** The text being researched: the whole scan, or the questions the user ticked. */
  const [scope, setScope] = useState("");
  const [googleText, setGoogleText] = useState<string | null>(null);

  const session = history.sessions.find((s) => s.id === sessionId) ?? null;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.theme === "dark");
  }, [settings.theme]);

  // Reopen the last scan if the OS closed the app while the user was in ChatGPT or Google.
  const restored = useRef(false);
  const { loaded, sessions } = history;
  useEffect(() => {
    if (!loaded || restored.current) return;
    restored.current = true;
    const id = getActiveSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from device storage
    if (id && sessions.some((s) => s.id === id)) setSessionId((current) => current ?? id);
  }, [loaded, sessions]);

  // Refresh the timestamp when leaving, so the restore window starts from the last use.
  useEffect(() => {
    if (!sessionId) return;
    const onVisibility = () => setActiveSession(sessionId);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [sessionId]);

  const openSession = (id: string | null) => {
    setSessionId(id);
    setActiveSession(id);
    setOutcome(null);
    setDialog(null);
  };

  const research = async (target: ResearchDestination, text: string, templateId: string, fromTap: boolean) => {
    setScope(text);
    const template = findTemplate(templates, templateId).body;
    const result = await runResearch({ destination: target, text, template, fromTap });
    setDialog(null);
    if (result.kind === "needs-selection") {
      setOutcome(null);
      setGoogleText(text);
    } else {
      setOutcome(result);
    }
  };

  const finishScan = async (text: string) => {
    if (!hasUsableText(text)) {
      ocr.reset();
      setScanError(NO_TEXT_ERROR);
      return;
    }
    // Read fresh values: settings may have changed while OCR was running.
    const prefs = getPreferences();
    const now = Date.now();
    const created: ScanSession = {
      id: createId(),
      title: defaultSessionTitle(new Date(now)),
      text,
      language: prefs.settings.ocrLanguage,
      createdAt: now,
      updatedAt: now,
      promptTemplateId: prefs.settings.promptTemplateId,
    };
    const saved = history.save(created);
    openSession(created.id);
    setScope(text);
    library.clear();
    ocr.reset();
    await saved;
    if (prefs.destination) await research(prefs.destination, text, created.promptTemplateId, false);
    else setDialog("destination");
  };

  const scan = async (retry: boolean) => {
    setScanError(null);
    const result = await ocr.run(
      library.images,
      { language: settings.ocrLanguage, enhancement: settings.enhancement },
      retry,
    );
    void pwa.refreshOffline();
    if (result.kind === "completed") await finishScan(result.text);
  };

  const addFiles = async (files: File[]) => {
    setScanError(null);
    const problems = await library.add(files);
    if (problems.length) {
      const shown = problems.slice(0, 3).join("\n");
      notify(problems.length > 3 ? `${shown}\n…and ${problems.length - 3} more.` : shown);
    }
  };

  const onCameraCancel = useCallback(
    () => notify("No photo taken. If the camera didn't open, allow camera access in your browser settings, or use Select Images."),
    [notify],
  );

  const editSession = (patch: Partial<ScanSession>) => {
    if (session) history.saveSoon({ ...session, ...patch, updatedAt: Date.now() });
  };

  const clearText = () => {
    if (!session) return;
    const previous = session;
    editSession({ text: "" });
    setOutcome(null);
    notify("Text cleared.", { label: "Undo", run: () => history.saveSoon({ ...previous, updatedAt: Date.now() }) });
  };

  const newScan = () => {
    openSession(null);
    setScanError(null);
  };

  const startInstall = () => {
    if (pwa.installState === "prompt") void pwa.install();
    else setDialog("install");
  };

  const busy = ocr.state.phase !== "idle";

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        showInstall={pwa.installState === "prompt" || pwa.installState === "ios"}
        onInstall={startInstall}
        onHistory={() => setDialog("history")}
        onSettings={() => setDialog("settings")}
      />

      {!online && (
        <p role="status" className="flex items-center justify-center gap-2 bg-warn-tint px-4 py-2 text-sm text-warn">
          <WifiOff className="size-4 shrink-0" aria-hidden />
          You&apos;re offline. Researching needs an internet connection.
        </p>
      )}
      {pwa.updateReady && !busy && (
        <div role="status" className="flex items-center justify-center gap-3 bg-brand-tint px-4 py-1 text-sm">
          A new version is ready.
          <button type="button" className="min-h-11 font-semibold text-brand underline underline-offset-4" onClick={pwa.applyUpdate}>
            Update now
          </button>
        </div>
      )}

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        {busy ? (
          <ProcessingView
            images={library.images}
            state={ocr.state}
            hasText={hasUsableText(combineText(library.images, ocr.state.jobs))}
            onCancel={ocr.cancel}
            onRetry={() => void scan(true)}
            onContinue={() => void finishScan(combineText(library.images, ocr.state.jobs))}
            onBack={ocr.reset}
          />
        ) : session ? (
          <Workspace
            key={session.id}
            session={session}
            outcome={outcome}
            preference={destination}
            templates={templates}
            onTextChange={(text) => editSession({ text })}
            onClearText={clearText}
            onTemplateChange={(promptTemplateId) => editSession({ promptTemplateId })}
            onChooseDestination={(text) => {
              setScope(text);
              setDialog("destination");
            }}
            onResearch={(target, text) => void research(target, text, session.promptTemplateId, true)}
            onContinue={(target) => void research(target, scope, session.promptTemplateId, true)}
            onNewScan={newScan}
          />
        ) : (
          <HomeView
            library={library}
            jobs={ocr.state.jobs}
            language={settings.ocrLanguage}
            error={scanError}
            offlineReady={pwa.offline.status === "ready"}
            onLanguageChange={(ocrLanguage) => saveSettings({ ocrLanguage })}
            onAddFiles={(files) => void addFiles(files)}
            onCameraCancel={onCameraCancel}
            onSubmit={() => void scan(false)}
          />
        )}
      </main>

      <ResearchDestinationModal
        open={dialog === "destination" && session !== null}
        onClose={() => setDialog(null)}
        onSelect={(target, remember) => {
          if (remember && !saveDestination(target)) {
            notify("Your choice will be used until you close the app. This browser isn't allowing it to be saved.");
          }
          if (session) void research(target, scope, session.promptTemplateId, true);
        }}
      />
      <GoogleQueryDialog
        text={googleText}
        onClose={() => setGoogleText(null)}
        onSearch={(query) => {
          setGoogleText(null);
          setScope(query);
          void runResearch({ destination: "google", text: query, template: "", fromTap: true, confirmed: true }).then(setOutcome);
        }}
      />
      <SettingsDialog
        open={dialog === "settings"}
        onClose={() => setDialog(null)}
        offline={pwa.offline}
        onDownloadOffline={() => void pwa.downloadOffline()}
        installState={pwa.installState}
        onInstall={startInstall}
        previewText={session?.text}
      />
      <HistoryDialog
        open={dialog === "history"}
        onClose={() => setDialog(null)}
        sessions={history.sessions}
        loaded={history.loaded}
        onOpen={(s) => openSession(s.id)}
        onRename={(s, title) => void history.save({ ...s, title, updatedAt: Date.now() })}
        onDelete={(s) => {
          void history.remove(s.id);
          if (s.id === sessionId) {
            setSessionId(null);
            setActiveSession(null);
            setOutcome(null);
          }
        }}
        onNewScan={newScan}
      />
      <InstallDialog open={dialog === "install"} onClose={() => setDialog(null)} state={pwa.installState} />

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
