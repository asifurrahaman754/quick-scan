import type { ResearchDestination } from "@/types";

export interface DestinationInfo {
  id: ResearchDestination;
  name: string;
  description: string;
}

export const DESTINATIONS: DestinationInfo[] = [
  { id: "chatgpt", name: "ChatGPT", description: "Opens ChatGPT with your prompt filled in" },
  { id: "gemini", name: "Google Gemini", description: "Copies your prompt, then opens Gemini to paste it" },
  { id: "google", name: "Google Search", description: "Sends the question text to Google as a search" },
];

export const DESTINATION_URLS = {
  chatgpt: "https://chatgpt.com/",
  gemini: "https://gemini.google.com/",
  google: "https://www.google.com/search",
} as const;

export function isDestination(value: unknown): value is ResearchDestination {
  return value === "chatgpt" || value === "gemini" || value === "google";
}

export function destinationName(id: ResearchDestination): string {
  return DESTINATIONS.find((d) => d.id === id)?.name ?? id;
}

/** Short label for buttons: "Continue to Gemini". */
export function destinationShortName(id: ResearchDestination): string {
  return id === "gemini" ? "Gemini" : destinationName(id);
}
