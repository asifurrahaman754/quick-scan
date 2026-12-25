"use client";

import { Check, Copy, Eraser, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ResearchStatus } from "@/components/research-actions/research-status";
import { QuestionPicker } from "@/components/text-editor/question-picker";
import { DestinationIcon } from "@/components/ui/destination-icon";
import { destinationShortName } from "@/constants/destinations";
import { useClipboard } from "@/hooks/use-clipboard";
import { parseQuestions } from "@/lib/question-parser";
import { countWords, hasUsableText } from "@/lib/text";
import type {
  DestinationPreference,
  PromptTemplate,
  ResearchDestination,
  ResearchOutcome,
  ScanSession,
} from "@/types";

interface WorkspaceProps {
  session: ScanSession;
  outcome: ResearchOutcome | null;
  preference: DestinationPreference;
  templates: PromptTemplate[];
  onTextChange: (text: string) => void;
  onClearText: () => void;
  onTemplateChange: (id: string) => void;
  /** Opens the destination popup for the given text. */
  onChooseDestination: (text: string) => void;
  onResearch: (destination: ResearchDestination, text: string) => void;
  onContinue: (destination: ResearchDestination) => void;
  onNewScan: () => void;
}

export function Workspace(props: WorkspaceProps) {
  const { session, outcome, preference, templates, onChooseDestination, onResearch } = props;
  const { text } = session;
  const { state: copyState, copy } = useClipboard();
  const area = useRef<HTMLTextAreaElement>(null);
  const [selection, setSelection] = useState("");
  const [picked, setPicked] = useState<{ forText: string; ids: ReadonlySet<string> }>({ forText: "", ids: new Set() });

  const questions = useMemo(() => parseQuestions(text), [text]);
  // Editing can renumber questions, so ticks only apply to the text they were made on.
  const pickedIds = picked.forText === text ? picked.ids : new Set<string>();
  const pickedQuestions = questions.filter((q) => pickedIds.has(q.id));
  const scope = pickedQuestions.length ? pickedQuestions.map((q) => q.text).join("\n\n") : text;
  const usable = hasUsableText(scope);
  const scopeLabel = pickedQuestions.length
    ? `${pickedQuestions.length} selected ${pickedQuestions.length === 1 ? "question" : "questions"}`
    : "all questions";

  // Native events rather than React's onSelect, which misses changes made with touch handles.
  useEffect(() => {
    const read = () => {
      const el = area.current;
      if (el && document.activeElement === el) setSelection(el.value.slice(el.selectionStart, el.selectionEnd).trim());
    };
    document.addEventListener("selectionchange", read);
    document.addEventListener("select", read, true);
    return () => {
      document.removeEventListener("selectionchange", read);
      document.removeEventListener("select", read, true);
    };
  }, []);

  return (
    <section className="mx-auto max-w-2xl space-y-4" aria-labelledby="workspace-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="workspace-title" className="min-w-0 truncate text-lg font-semibold">
          {session.title}
        </h2>
        <button type="button" className="btn btn-secondary shrink-0" onClick={props.onNewScan}>
          <Plus className="size-5" aria-hidden />
          New scan
        </button>
      </div>

      {outcome && <ResearchStatus outcome={outcome} onContinue={props.onContinue} />}

      <div className="card overflow-hidden">
        <label htmlFor="extracted-text" className="block px-4 pt-3 font-medium">
          Extracted text
        </label>
        <p className="px-4 text-sm text-soft">Fix any scanning mistakes before you research.</p>
        <textarea
          id="extracted-text"
          ref={area}
          value={text}
          onChange={(e) => {
            props.onTextChange(e.target.value);
            setSelection("");
          }}
          spellCheck={false}
          className="mt-2 block min-h-[38dvh] w-full resize-y border-y border-line bg-surface px-4 py-3 text-base leading-relaxed -outline-offset-2"
        />
        <div className="flex flex-wrap items-center gap-1 px-2 py-1.5">
          <button type="button" className="btn btn-ghost px-3" onClick={() => void copy(text)} disabled={!text}>
            {copyState === "copied" ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
            <span aria-live="polite">
              {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy blocked" : "Copy text"}
            </span>
          </button>
          <button type="button" className="btn btn-ghost px-3" onClick={props.onClearText} disabled={!text}>
            <Eraser className="size-5" aria-hidden />
            Clear text
          </button>
          <p className="ml-auto px-2 text-sm text-soft tabular-nums">
            {countWords(text)} words · {Array.from(text).length} characters
          </p>
        </div>
      </div>

      {selection && (
        <button
          type="button"
          className="btn btn-secondary w-full"
          onClick={() => onResearch("google", selection)}
          disabled={!hasUsableText(selection)}
        >
          <Search className="size-5 shrink-0 text-brand" aria-hidden />
          <span className="truncate">Search Google for “{selection}”</span>
        </button>
      )}

      {questions.length > 1 && (
        <QuestionPicker
          questions={questions}
          selected={pickedIds}
          onChange={(ids) => setPicked({ forText: text, ids })}
        />
      )}

      <label className="block">
        <span className="mb-1.5 block font-medium">Prompt for ChatGPT and Gemini</span>
        <select
          className="field"
          value={templates.some((t) => t.id === session.promptTemplateId) ? session.promptTemplateId : templates[0]!.id}
          onChange={(e) => props.onTemplateChange(e.target.value)}
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-2 sm:flex-row">
        {preference && (
          <button
            type="button"
            className="btn btn-primary min-h-13 flex-1 text-base"
            onClick={() => onResearch(preference, scope)}
            disabled={!usable}
          >
            <DestinationIcon destination={preference} plain className="size-5" />
            Research {scopeLabel} in {destinationShortName(preference)}
          </button>
        )}
        <button
          type="button"
          className={`btn min-h-13 text-base ${preference ? "btn-secondary" : "btn-primary flex-1"}`}
          onClick={() => onChooseDestination(scope)}
          disabled={!usable}
        >
          {preference ? "Research elsewhere" : `Research ${scopeLabel}`}
        </button>
      </div>
    </section>
  );
}
