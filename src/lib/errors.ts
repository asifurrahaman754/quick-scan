/** An error whose message is written for the user and safe to display. */
export class UserError extends Error {}

export class CancelledError extends Error {}

export function userMessage(error: unknown, fallback: string): string {
  if (error instanceof UserError) return error.message;
  const raw = String(error instanceof Error ? error.message : error);
  if (error instanceof RangeError || /memory|allocation|OOM/i.test(raw)) {
    return "Your device ran out of memory. Close other apps, or scan fewer images at a time.";
  }
  return fallback;
}
