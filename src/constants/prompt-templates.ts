import type { PromptTemplate } from "@/types";

export const QUESTION_PLACEHOLDER = "{{question_text}}";
export const DEFAULT_PROMPT_ID = "detailed";

export const PROMPT_PRESETS: PromptTemplate[] = [
  {
    id: DEFAULT_PROMPT_ID,
    name: "Detailed Explanation",
    description: "Explains every question and its underlying concepts.",
    body: `Answer the following questions accurately. Explain each answer in detail, including the underlying concepts. If a question has multiple possible interpretations, explain them.

Questions:
${QUESTION_PLACEHOLDER}`,
    builtIn: true,
  },
  {
    id: "government-exam",
    name: "Government Exam Preparation",
    description: "Correct answer, why it is right, and why the other options are wrong.",
    body: `These questions are from Bangladesh government job exam preparation material. For each question, provide the correct answer, explain why it is correct, and explain why the other options are incorrect.

Questions:
${QUESTION_PLACEHOLDER}`,
    builtIn: true,
  },
  {
    id: "bangla",
    name: "Bangla Explanation",
    description: "সঠিক উত্তর ও বাংলায় সহজ ব্যাখ্যা।",
    body: `নিচের প্রশ্নগুলোর সঠিক উত্তর দাও এবং প্রতিটি উত্তরের ব্যাখ্যা বাংলায় সহজভাবে বুঝিয়ে দাও।

প্রশ্ন:
${QUESTION_PLACEHOLDER}`,
    builtIn: true,
  },
  {
    id: "quick",
    name: "Quick Answer",
    description: "Correct answer with a short explanation.",
    body: `For each of the following questions, provide the correct answer and a short explanation.

Questions:
${QUESTION_PLACEHOLDER}`,
    builtIn: true,
  },
  {
    id: "concept",
    name: "Concept Learning",
    description: "Teaches the concepts using simple examples.",
    body: `Explain the concepts required to solve the following questions, using simple examples. Then show how each concept leads to the answer.

Questions:
${QUESTION_PLACEHOLDER}`,
    builtIn: true,
  },
];
