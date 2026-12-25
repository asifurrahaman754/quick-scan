"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { RadioRow } from "@/components/ui/radio-row";
import { QUESTION_PLACEHOLDER } from "@/constants/prompt-templates";
import { buildPrompt } from "@/lib/prompt-builder";
import { saveCustomPrompts, saveSettings } from "@/lib/preferences";
import { createId } from "@/lib/text";
import type { PromptTemplate } from "@/types";

const SAMPLE = "১. বাংলাদেশের রাজধানী কোনটি?\nক) ঢাকা  খ) খুলনা  গ) সিলেট  ঘ) রাজশাহী";

interface PromptEditorProps {
  templates: PromptTemplate[];
  customPrompts: PromptTemplate[];
  selectedId: string;
  /** Text used in the preview; a sample question is used when there is none. */
  previewText?: string;
}

export function PromptEditor({ templates, customPrompts, selectedId, previewText }: PromptEditorProps) {
  const [draft, setDraft] = useState<PromptTemplate | null>(null);
  const selected = templates.find((t) => t.id === selectedId) ?? templates[0]!;

  const saveDraft = () => {
    if (!draft) return;
    const template = { ...draft, name: draft.name.trim(), body: draft.body.trim() };
    const exists = customPrompts.some((p) => p.id === template.id);
    saveCustomPrompts(exists ? customPrompts.map((p) => (p.id === template.id ? template : p)) : [...customPrompts, template]);
    if (!exists) saveSettings({ promptTemplateId: template.id });
    setDraft(null);
  };

  const remove = (template: PromptTemplate) => {
    if (!window.confirm(`Delete the template "${template.name}"?`)) return;
    saveCustomPrompts(customPrompts.filter((p) => p.id !== template.id));
    if (selectedId === template.id) saveSettings({ promptTemplateId: templates[0]!.id });
  };

  if (draft) {
    const missing = !draft.body.includes(QUESTION_PLACEHOLDER);
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          saveDraft();
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-medium">Template name</span>
          <input
            className="field"
            required
            maxLength={60}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-medium">Prompt</span>
          <textarea
            className="field"
            required
            rows={7}
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />
        </label>
        <p className="text-sm text-soft">
          {missing
            ? `Without ${QUESTION_PLACEHOLDER}, your questions are added at the end.`
            : `${QUESTION_PLACEHOLDER} is replaced with your questions.`}
        </p>
        <Preview body={draft.body} text={previewText} />
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1" disabled={!draft.name.trim() || !draft.body.trim()}>
            Save template
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)}>
            Discard
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {templates.map((t) => (
          <li key={t.id} className="flex items-center has-checked:bg-brand-tint">
            <div className="min-w-0 flex-1">
              <RadioRow
                name="prompt-template"
                label={t.name}
                description={t.description}
                checked={t.id === selected.id}
                onSelect={() => saveSettings({ promptTemplateId: t.id })}
              />
            </div>
            {!t.builtIn && (
              <>
                <button type="button" className="btn-icon" onClick={() => setDraft(t)} aria-label={`Edit ${t.name}`}>
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button type="button" className="btn-icon text-danger" onClick={() => remove(t)} aria-label={`Delete ${t.name}`}>
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <Preview body={selected.body} text={previewText} />
      <button
        type="button"
        className="btn btn-secondary w-full"
        onClick={() =>
          setDraft({
            id: `custom-${createId()}`,
            name: "",
            description: "Custom template",
            body: selected.body,
            builtIn: false,
          })
        }
      >
        <Plus className="size-5" aria-hidden />
        Create custom template
      </button>
    </div>
  );
}

function Preview({ body, text }: { body: string; text: string | undefined }) {
  return (
    <details className="rounded-2xl border border-line">
      <summary className="flex min-h-11 items-center px-3 font-medium">Preview generated prompt</summary>
      <pre
        data-testid="prompt-preview"
        className="max-h-60 overflow-y-auto border-t border-line px-3 py-2 font-sans text-sm break-words whitespace-pre-wrap text-soft"
      >
        {buildPrompt(body, text?.trim() ? text : SAMPLE)}
      </pre>
    </details>
  );
}
