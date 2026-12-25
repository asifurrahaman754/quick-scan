"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { MAX_SESSIONS } from "@/lib/storage";
import { formatDate } from "@/lib/text";
import type { ScanSession } from "@/types";

interface HistoryDialogProps {
  open: boolean;
  onClose: () => void;
  sessions: ScanSession[];
  loaded: boolean;
  onOpen: (session: ScanSession) => void;
  onRename: (session: ScanSession, title: string) => void;
  onDelete: (session: ScanSession) => void;
  onNewScan: () => void;
}

export function HistoryDialog({ open, onClose, ...rest }: HistoryDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="History" description={`Your ${MAX_SESSIONS} most recent scans, saved on this device. Older ones are deleted automatically.`} size="lg">
      <HistoryList {...rest} />
    </Dialog>
  );
}

function HistoryList({ sessions, loaded, onOpen, onRename, onDelete, onNewScan }: Omit<HistoryDialogProps, "open" | "onClose">) {
  const [search, setSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const needle = search.trim().normalize("NFC").toLowerCase();
  const matches = needle
    ? sessions.filter((s) => s.title.toLowerCase().includes(needle) || s.text.toLowerCase().includes(needle))
    : sessions;

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="search"
          className="field"
          placeholder="Search titles and text"
          aria-label="Search history"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="btn btn-secondary shrink-0" onClick={onNewScan}>
          <Plus className="size-5" aria-hidden />
          New scan
        </button>
      </div>

      {matches.length === 0 ? (
        <p className="py-10 text-center text-soft">
          {!loaded ? "Loading your scans…" : needle ? "No scans match your search." : "Your scans will appear here after OCR finishes."}
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {matches.map((session) => (
            <li key={session.id} data-testid="history-item">
              {renamingId === session.id ? (
                <RenameForm
                  title={session.title}
                  onCancel={() => setRenamingId(null)}
                  onSave={(title) => {
                    onRename(session, title);
                    setRenamingId(null);
                  }}
                />
              ) : (
                <div className="flex items-center">
                  <button
                    type="button"
                    className="min-w-0 flex-1 px-4 py-3 text-left -outline-offset-2 hover:bg-sunken"
                    onClick={() => onOpen(session)}
                  >
                    <span className="block truncate font-medium">{session.title}</span>
                    <span className="block text-sm text-soft">{formatDate(session.createdAt)}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm break-words">{session.text.slice(0, 200) || "No text"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setRenamingId(session.id)}
                    aria-label={`Rename ${session.title}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="btn-icon mr-1 text-danger"
                    onClick={() => {
                      if (window.confirm(`Delete "${session.title}"? This can't be undone.`)) onDelete(session);
                    }}
                    aria-label={`Delete ${session.title}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RenameForm({ title, onSave, onCancel }: { title: string; onSave: (title: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(title);
  return (
    <form
      className="flex gap-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSave(value.trim());
      }}
    >
      <input
        className="field"
        aria-label="Scan title"
        autoFocus
        maxLength={80}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn btn-primary" disabled={!value.trim()}>
        Save
      </button>
      <button type="button" className="btn btn-ghost px-3" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
