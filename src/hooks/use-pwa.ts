"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BASE_PATH } from "@/constants/ocr-assets";
import { userMessage } from "@/lib/errors";
import { ensureOcrAssets, getOfflineStatus, removeOldOcrCaches, type OfflineStatus } from "@/lib/ocr-assets";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Set by the inline script in layout.tsx; the event can fire before React hydrates. */
    __qsInstall?: InstallPromptEvent | null;
  }
}

function subscribeInstall(listener: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  window.addEventListener("qs-install-change", listener);
  media.addEventListener("change", listener);
  return () => {
    window.removeEventListener("qs-install-change", listener);
    media.removeEventListener("change", listener);
  };
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export type InstallState = "installed" | "prompt" | "ios" | "manual";

function getInstallState(): InstallState {
  if (isStandalone()) return "installed";
  if (window.__qsInstall) return "prompt";
  return isIos() ? "ios" : "manual";
}

export type OfflineState = { status: OfflineStatus | "checking" | "downloading"; progress: number; error: string | null };

export function usePwa() {
  const installState = useSyncExternalStore(subscribeInstall, getInstallState, () => "installed" as InstallState);
  const [updateWorker, setUpdateWorker] = useState<ServiceWorker | null>(null);
  const [offline, setOffline] = useState<OfflineState>({ status: "checking", progress: 0, error: null });
  const reloadOnChange = useRef(false);

  const refreshOffline = useCallback(async () => {
    const status = await getOfflineStatus();
    setOffline((s) => (s.status === "downloading" ? s : { ...s, status }));
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") {
      void getOfflineStatus().then((status) => setOffline({ status, progress: 0, error: null }));
      return;
    }
    let active = true;
    const onControllerChange = () => {
      if (reloadOnChange.current) window.location.reload();
      else void refreshOffline();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/`, updateViaCache: "none" })
      .then((registration) => {
        if (!active) return;
        const offerUpdate = () => {
          // With no controller this is the first install, not an update.
          if (registration.waiting && navigator.serviceWorker.controller) setUpdateWorker(registration.waiting);
        };
        offerUpdate();
        registration.addEventListener("updatefound", () => {
          registration.installing?.addEventListener("statechange", () => {
            offerUpdate();
            void refreshOffline();
          });
        });
        void refreshOffline();
      })
      .catch(() => {
        if (active) void refreshOffline();
      });
    void removeOldOcrCaches();
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, [refreshOffline]);

  const install = useCallback(async () => {
    const event = window.__qsInstall;
    if (!event) return;
    await event.prompt();
    await event.userChoice;
    window.__qsInstall = null; // Each event can be used once.
    window.dispatchEvent(new Event("qs-install-change"));
  }, []);

  const applyUpdate = useCallback(() => {
    reloadOnChange.current = true;
    updateWorker?.postMessage("SKIP_WAITING");
  }, [updateWorker]);

  const downloadOffline = useCallback(async () => {
    setOffline({ status: "downloading", progress: 0, error: null });
    let error: string | null = null;
    try {
      await ensureOcrAssets("ben+eng", (progress) => setOffline((s) => ({ ...s, progress })));
      // Asks the browser not to evict the files; it may silently decline.
      await navigator.storage?.persist?.().catch(() => false);
    } catch (e) {
      error = userMessage(e, "Couldn't download the OCR files. Try again.");
    }
    setOffline({ status: await getOfflineStatus(), progress: 0, error });
  }, []);

  return { installState, install, updateReady: updateWorker !== null, applyUpdate, offline, refreshOffline, downloadOffline };
}
