"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deleteSession, listSessions, putSession, recentSessions, storageErrorMessage } from "@/lib/storage";
import type { ScanSession } from "@/types";

const SAVE_DELAY = 500;

export function useSessions(onStorageError: (message: string) => void) {
  const [sessions, setSessions] = useState<ScanSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const pending = useRef<ScanSession | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let active = true;
    listSessions()
      .catch(() => [] as ScanSession[])
      .then((stored) => {
        if (!active) return;
        setSessions((current) => recentSessions([...current, ...stored.filter((s) => !current.some((c) => c.id === s.id))]));
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback(
    async (session: ScanSession) => {
      try {
        await putSession(session);
      } catch (error) {
        onStorageError(storageErrorMessage(error));
      }
    },
    [onStorageError],
  );

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const session = pending.current;
    pending.current = null;
    if (session) void persist(session);
  }, [persist]);

  // The OS may close a backgrounded app without warning, so save edits on the way out.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const upsertLocal = (session: ScanSession) =>
    setSessions((current) =>
      current.some((s) => s.id === session.id)
        ? current.map((s) => (s.id === session.id ? session : s))
        : recentSessions([session, ...current]),
    );

  const save = useCallback(
    async (session: ScanSession) => {
      if (pending.current?.id === session.id) pending.current = null;
      upsertLocal(session);
      await persist(session);
    },
    [persist],
  );

  /** For typing: updates immediately, writes after a short pause. */
  const saveSoon = useCallback(
    (session: ScanSession) => {
      if (pending.current && pending.current.id !== session.id) flush();
      upsertLocal(session);
      pending.current = session;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    },
    [flush],
  );

  const remove = useCallback(
    async (id: string) => {
      if (pending.current?.id === id) pending.current = null;
      setSessions((current) => current.filter((s) => s.id !== id));
      try {
        await deleteSession(id);
      } catch (error) {
        onStorageError(storageErrorMessage(error));
      }
    },
    [onStorageError],
  );

  return { sessions, loaded, save, saveSoon, remove };
}
