import { isDestination } from "@/constants/destinations";
import { DEFAULT_PROMPT_ID } from "@/constants/prompt-templates";
import type { AppSettings, DestinationPreference, PromptTemplate } from "@/types";

const KEYS = {
  destination: "question-scanner:default-destination",
  settings: "question-scanner:settings",
  prompts: "question-scanner:custom-prompts",
  activeSession: "question-scanner:active-session",
} as const;

export interface PreferencesSnapshot {
  destination: DestinationPreference;
  settings: AppSettings;
  customPrompts: PromptTemplate[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  ocrLanguage: "ben+eng",
  enhancement: "standard",
  theme: "light",
  promptTemplateId: DEFAULT_PROMPT_ID,
};

const SERVER_SNAPSHOT: PreferencesSnapshot = { destination: null, settings: DEFAULT_SETTINGS, customPrompts: [] };

/** Keeps preferences usable for this visit when localStorage is unavailable. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let snapshot: PreferencesSnapshot | null = null;

function read(key: string): unknown {
  let raw: string | null | undefined = memory.get(key);
  if (raw === undefined) {
    try {
      raw = localStorage.getItem(key);
    } catch {
      raw = null;
    }
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Returns false if the value could only be kept in memory. */
function write(key: string, value: unknown): boolean {
  const raw = value === null ? null : JSON.stringify(value);
  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, raw ?? "");
    return false;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

function load(): PreferencesSnapshot {
  const dest = read(KEYS.destination);
  const storedDestination = isRecord(dest) ? dest.defaultDestination : null;

  const raw = read(KEYS.settings);
  const s = isRecord(raw) ? raw : {};
  const prompts = read(KEYS.prompts);

  return {
    destination: isDestination(storedDestination) ? storedDestination : null,
    settings: {
      ocrLanguage: oneOf(s.ocrLanguage, ["ben+eng", "ben", "eng"], DEFAULT_SETTINGS.ocrLanguage),
      enhancement: oneOf(s.enhancement, ["standard", "none", "threshold"], DEFAULT_SETTINGS.enhancement),
      theme: oneOf(s.theme, ["light", "dark"], DEFAULT_SETTINGS.theme),
      promptTemplateId: typeof s.promptTemplateId === "string" ? s.promptTemplateId : DEFAULT_SETTINGS.promptTemplateId,
    },
    customPrompts: (Array.isArray(prompts) ? prompts : []).filter(isRecord).flatMap((p) =>
      typeof p.id === "string" && typeof p.name === "string" && typeof p.body === "string"
        ? [{ id: p.id, name: p.name, description: "Custom template", body: p.body, builtIn: false }]
        : [],
    ),
  };
}

function emit() {
  snapshot = null;
  listeners.forEach((l) => l());
}

export function getPreferences(): PreferencesSnapshot {
  return (snapshot ??= load());
}

export function getServerPreferences(): PreferencesSnapshot {
  return SERVER_SNAPSHOT;
}

export function subscribePreferences(listener: () => void): () => void {
  if (!listeners.size) window.addEventListener("storage", emit);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", emit);
  };
}

export function saveDestination(destination: DestinationPreference): boolean {
  const ok = write(KEYS.destination, destination && { defaultDestination: destination });
  emit();
  return ok;
}

export function saveSettings(patch: Partial<AppSettings>): boolean {
  const ok = write(KEYS.settings, { ...getPreferences().settings, ...patch });
  emit();
  return ok;
}

export function saveCustomPrompts(prompts: PromptTemplate[]): boolean {
  const ok = write(KEYS.prompts, prompts.map(({ id, name, body }) => ({ id, name, body })));
  emit();
  return ok;
}

/** Clears the destination and settings. Custom templates and history are user content and stay. */
export function resetPreferences(): void {
  write(KEYS.destination, null);
  write(KEYS.settings, null);
  emit();
}

/** Remembers which session was open so it survives the OS closing the app in the background. */
const ACTIVE_SESSION_MAX_AGE = 30 * 60 * 1000;

export function setActiveSession(id: string | null): void {
  write(KEYS.activeSession, id && { id, at: Date.now() });
}

export function getActiveSession(): string | null {
  const v = read(KEYS.activeSession);
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.at !== "number") return null;
  return Date.now() - v.at < ACTIVE_SESSION_MAX_AGE ? v.id : null;
}
