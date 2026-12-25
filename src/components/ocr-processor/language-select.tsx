import { OCR_LANGUAGES } from "@/constants/ocr-assets";
import type { OcrLanguage } from "@/types";

export function LanguageSelect({ value, onChange }: { value: OcrLanguage; onChange: (value: OcrLanguage) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium">Language in the images</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value as OcrLanguage)}>
        {OCR_LANGUAGES.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
