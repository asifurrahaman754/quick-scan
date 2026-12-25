import { DESTINATION_URLS } from "@/constants/destinations";

/** Google ignores words past roughly this many, so longer text should be narrowed first. */
const MAX_QUERY_WORDS = 40;
const MAX_QUERY_CHARS = 320;
/** Bengali grows about 9x when percent-encoded; very long URLs are rejected with an error page. */
const MAX_ENCODED_LENGTH = 6000;
/** Leaves headroom for cookies; chatgpt.com accepted 30,000 characters when tested. */
const MAX_PREFILL_LENGTH = 14000;

export function normalizeQuery(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function isLongQuery(text: string): boolean {
  const q = normalizeQuery(text);
  return q.length > MAX_QUERY_CHARS || q.split(" ").length > MAX_QUERY_WORDS || isQueryTooLong(q);
}

export function isQueryTooLong(text: string): boolean {
  return safeEncode(normalizeQuery(text)).length > MAX_ENCODED_LENGTH;
}

/** encodeURIComponent throws on lone surrogates, which a text selection can produce. */
function safeEncode(text: string): string {
  const wellFormed = Array.from(text).filter((c) => !/^[\uD800-\uDFFF]$/.test(c));
  return encodeURIComponent(wellFormed.join(""));
}

export function googleSearchUrl(text: string): string {
  return `${DESTINATION_URLS.google}?q=${safeEncode(normalizeQuery(text))}`;
}

/**
 * ChatGPT fills its message box from ?prompt= without sending it (?q= would send it at once).
 * OpenAI doesn't document this, so callers must also copy the prompt. Gemini has no equivalent.
 */
export function aiUrl(destination: "chatgpt" | "gemini", prompt: string): { url: string; prefilled: boolean } {
  const url = DESTINATION_URLS[destination];
  if (destination === "chatgpt") {
    const encoded = safeEncode(prompt);
    if (encoded.length <= MAX_PREFILL_LENGTH) return { url: `${url}?prompt=${encoded}`, prefilled: true };
  }
  return { url, prefilled: false };
}

/** Opens an HTTPS URL in a new tab. Returns false when the browser blocked it. */
export function openExternal(url: string): boolean {
  try {
    // "noopener" would make window.open return null even on success, hiding blocked popups.
    const tab = window.open(url, "_blank");
    if (!tab) return false;
    try {
      tab.opener = null;
    } catch {
      // Cross-origin isolation already cut the link.
    }
    return true;
  } catch {
    return false;
  }
}
