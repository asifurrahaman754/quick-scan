"use client";

import { useMemo, useSyncExternalStore } from "react";
import { PROMPT_PRESETS } from "@/constants/prompt-templates";
import { getPreferences, getServerPreferences, subscribePreferences } from "@/lib/preferences";
import type { PromptTemplate } from "@/types";

export function usePreferences() {
  const prefs = useSyncExternalStore(subscribePreferences, getPreferences, getServerPreferences);
  const templates = useMemo(() => [...PROMPT_PRESETS, ...prefs.customPrompts], [prefs.customPrompts]);
  return { ...prefs, templates };
}

/** A deleted custom template falls back to the default preset. */
export function findTemplate(templates: PromptTemplate[], id: string): PromptTemplate {
  return templates.find((t) => t.id === id) ?? PROMPT_PRESETS[0]!;
}
