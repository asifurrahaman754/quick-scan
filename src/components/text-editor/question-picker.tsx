"use client";

import type { DetectedQuestion } from "@/types";

interface QuestionPickerProps {
  questions: DetectedQuestion[];
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
}

export function QuestionPicker({ questions, selected, onChange }: QuestionPickerProps) {
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };
  return (
    <details className="card group">
      <summary className="flex min-h-12 items-center px-4 font-medium">
        Select individual questions
        <span className="ml-auto text-sm font-normal text-soft">
          {selected.size ? `${selected.size} of ${questions.length} selected` : `${questions.length} found`}
        </span>
      </summary>
      <ul className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line">
        {questions.map((q) => (
          <li key={q.id}>
            <label className="flex min-h-12 gap-3 px-4 py-2.5 has-checked:bg-brand-tint">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-brand"
                checked={selected.has(q.id)}
                onChange={() => toggle(q.id)}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-brand">{q.label}</span>
                <span className="line-clamp-2 break-words">{q.text}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}
