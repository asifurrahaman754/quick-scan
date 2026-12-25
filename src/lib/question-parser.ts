import type { DetectedQuestion } from "@/types";

// "1." "12)" "(3)" "১।" "প্রশ্ন ৫:" "Q. 7 -" at the start of a line. Up to three digits, so
// years such as 1971 are not mistaken for question numbers, and not followed by a digit (3.14).
const QUESTION_START =
  /^[ \t]*(?:(?:Q(?:uestion)?|প্রশ্ন)[ \t]*(?:no)?[ \t]*[.:#-]?[ \t]*)?[([]?([0-9০-৯]{1,3})[ \t]*[.)।|:\]-](?![0-9০-৯])/i;

/** Best-effort split of OCR text into questions; falls back to paragraphs. */
export function parseQuestions(text: string): DetectedQuestion[] {
  const blocks: { number: string | null; lines: string[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const number = line.match(QUESTION_START)?.[1];
    if (number) blocks.push({ number, lines: [line] });
    else if (blocks.length) blocks[blocks.length - 1]!.lines.push(line);
    else blocks.push({ number: null, lines: [line] });
  }

  const numbered = blocks.filter((b) => b.number !== null).length;
  const chunks = numbered
    ? blocks.map((b) => ({ number: b.number, text: b.lines.join("\n").trim() }))
    : text.split(/\n\s*\n/).map((p) => ({ number: null, text: p.trim() }));

  return chunks
    .filter((c) => c.text.length > 0)
    .map((c, i) => ({ id: `q${i}`, label: c.number ? `Question ${c.number}` : `Part ${i + 1}`, text: c.text }));
}
