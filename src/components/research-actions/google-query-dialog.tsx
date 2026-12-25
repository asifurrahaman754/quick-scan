"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { isLongQuery, isQueryTooLong, normalizeQuery } from "@/lib/navigation";
import { parseQuestions } from "@/lib/question-parser";

interface GoogleQueryDialogProps {
  /** Text to narrow down; null when closed. */
  text: string | null;
  onClose: () => void;
  onSearch: (query: string) => void;
}

export function GoogleQueryDialog({ text, onClose, onSearch }: GoogleQueryDialogProps) {
  return (
    <Dialog
      open={text !== null}
      onClose={onClose}
      title="Choose what to search"
      description="This scan is too long for one Google search. Pick a question, then trim it if needed."
      size="lg"
    >
      {text !== null && <QueryPicker text={text} onSearch={onSearch} />}
    </Dialog>
  );
}

function QueryPicker({ text, onSearch }: { text: string; onSearch: (query: string) => void }) {
  const questions = useMemo(() => parseQuestions(text), [text]);
  const [selected, setSelected] = useState(questions[0]?.id);
  const [query, setQuery] = useState(() => normalizeQuery(questions[0]?.text ?? text));
  const tooLong = isQueryTooLong(query);

  return (
    <div>
      <ul className="max-h-[34dvh] divide-y divide-line overflow-y-auto rounded-2xl border border-line">
        {questions.map((q) => (
          <li key={q.id}>
            <button
              type="button"
              aria-pressed={selected === q.id}
              className="min-h-12 w-full px-4 py-2.5 text-left -outline-offset-2 hover:bg-sunken aria-pressed:bg-brand-tint"
              onClick={() => {
                setSelected(q.id);
                setQuery(normalizeQuery(q.text));
              }}
            >
              <span className="block text-sm font-medium text-brand">{q.label}</span>
              <span className="line-clamp-2">{q.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <label className="mt-4 block">
        <span className="mb-1.5 block font-medium">Search text</span>
        <textarea className="field" rows={3} value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p className="mt-1.5 text-sm text-soft" role="status">
        {tooLong
          ? "This is too long for Google to accept. Shorten it to continue."
          : isLongQuery(query)
            ? "Google may ignore the end of a search this long. Shorter works better."
            : "This text will be sent to Google."}
      </p>
      <button
        type="button"
        className="btn btn-primary mt-4 min-h-13 w-full text-base"
        disabled={!query.trim() || tooLong}
        onClick={() => onSearch(query)}
      >
        <Search className="size-5" aria-hidden />
        Search on Google
      </button>
    </div>
  );
}
