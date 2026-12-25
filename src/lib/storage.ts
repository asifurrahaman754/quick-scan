import type { CropRect, Rotation, ScanSession } from "@/types";

const DB_NAME = "question-scanner";
const DB_VERSION = 1;
/** Older scans are deleted automatically once there are more than this. */
export const MAX_SESSIONS = 5;

/** Images waiting to be scanned, kept so a tab killed while the camera is open loses nothing. */
export interface DraftImage {
  id: string;
  name: string;
  blob: Blob;
  rotation: Rotation;
  /** Missing on images saved before cropping existed. */
  crop?: CropRect | null;
  order: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("sessions", { keyPath: "id" });
      request.result.createObjectStore("drafts", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      const drop = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        drop();
      };
      db.onclose = drop;
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"));
    request.onblocked = () => reject(new Error("IndexedDB blocked"));
  }).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

async function transact<T>(
  store: "sessions" | "drafts",
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = run(tx.objectStore(store));
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export async function listSessions(): Promise<ScanSession[]> {
  const all = (await transact<ScanSession[]>("sessions", "readwrite", prune)) ?? [];
  return recentSessions(all);
}

export function recentSessions(sessions: ScanSession[]): ScanSession[] {
  return [...sessions].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_SESSIONS);
}

/** Deletes all but the most recent scans, within the caller's transaction. */
function prune(store: IDBObjectStore): IDBRequest<ScanSession[]> {
  const request = store.getAll() as IDBRequest<ScanSession[]>;
  request.addEventListener("success", () => {
    const keep = new Set(recentSessions(request.result).map((s) => s.id));
    for (const { id } of request.result) if (!keep.has(id)) store.delete(id);
  });
  return request;
}

export async function putSession(session: ScanSession): Promise<void> {
  await transact("sessions", "readwrite", (s) => {
    s.put(session);
    prune(s);
  });
}

export async function deleteSession(id: string): Promise<void> {
  await transact("sessions", "readwrite", (s) => s.delete(id));
}

export async function loadDrafts(): Promise<DraftImage[]> {
  const all = (await transact<DraftImage[]>("drafts", "readonly", (s) => s.getAll())) ?? [];
  return all.sort((a, b) => a.order - b.order);
}

export async function updateDrafts(put: DraftImage[], remove: string[]): Promise<void> {
  await transact("drafts", "readwrite", (s) => {
    remove.forEach((id) => s.delete(id));
    put.forEach((d) => s.put(d));
  });
}

export function storageErrorMessage(error: unknown): string {
  const quota = error instanceof DOMException && error.name === "QuotaExceededError";
  return quota
    ? "Device storage is full, so this scan isn't saved to history. Delete old scans to free space."
    : "This browser isn't allowing local storage, so history won't be kept. Copy your text before leaving.";
}
