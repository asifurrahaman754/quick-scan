"use client";

import { Download, History, Settings } from "lucide-react";
import { BASE_PATH } from "@/constants/ocr-assets";

interface HeaderProps {
  showInstall: boolean;
  onInstall: () => void;
  onHistory: () => void;
  onSettings: () => void;
}

export function Header({ showInstall, onInstall, onHistory, onSettings }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-15 max-w-4xl items-center gap-1 px-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- static export, nothing to optimise */}
        <img src={`${BASE_PATH}/icons/icon.svg`} alt="" width={32} height={32} className="mr-1.5 size-8" />
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">Question Scanner</h1>
        {showInstall && (
          <button type="button" className="btn btn-ghost px-3 text-brand" onClick={onInstall}>
            <Download className="size-5" aria-hidden />
            <span className="max-sm:sr-only">Install app</span>
          </button>
        )}
        <button type="button" className="btn-icon" onClick={onHistory} aria-label="History">
          <History className="size-5" aria-hidden />
        </button>
        <button type="button" className="btn-icon -mr-2" onClick={onSettings} aria-label="Settings">
          <Settings className="size-5" aria-hidden />
        </button>
      </div>
    </header>
  );
}
