import { copyText } from "@/lib/clipboard";
import { aiUrl, googleSearchUrl, isLongQuery, openExternal } from "@/lib/navigation";
import { buildPrompt } from "@/lib/prompt-builder";
import type { ResearchDestination, ResearchOutcome } from "@/types";

interface ResearchRequest {
  destination: ResearchDestination;
  text: string;
  template: string;
  /** True when a user tap triggered this call; false when OCR completion did. */
  fromTap: boolean;
  /** The user has already reviewed a long Google query and chose to search it anyway. */
  confirmed?: boolean;
}

/**
 * Prepares the text and tries to open the destination. Nothing is submitted on the
 * user's behalf: AI prompts are only copied and prefilled, and every blocked step maps to an outcome
 * the UI can recover from.
 */
export async function runResearch({ destination, text, template, fromTap, confirmed = false }: ResearchRequest): Promise<ResearchOutcome> {
  if (destination === "google" && !confirmed && isLongQuery(text)) return { kind: "needs-selection" };
  if (!navigator.onLine) return { kind: "offline", destination };

  let url: string;
  let prefilled = false;
  if (destination === "google") {
    url = googleSearchUrl(text);
  } else {
    const prompt = buildPrompt(template, text);
    ({ url, prefilled } = aiUrl(destination, prompt));
    if (!(await copyText(prompt))) {
      return fromTap ? { kind: "copy-failed", destination, prompt, url } : { kind: "continue", destination };
    }
  }
  if (openExternal(url)) return { kind: "opened", destination, prefilled };
  return fromTap ? { kind: "open-manually", destination, url } : { kind: "continue", destination };
}
