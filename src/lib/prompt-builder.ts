import { QUESTION_PLACEHOLDER } from "@/constants/prompt-templates";

/** Inserts the question text into a template. Text is appended if the placeholder is missing. */
export function buildPrompt(template: string, questionText: string): string {
  const text = questionText.trim();
  if (!template.includes(QUESTION_PLACEHOLDER)) return `${template.trim()}\n\n${text}`;
  return template.split(QUESTION_PLACEHOLDER).join(text);
}
