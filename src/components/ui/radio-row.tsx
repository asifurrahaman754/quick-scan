import type { ReactNode } from "react";

interface RadioRowProps {
  name: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  description?: string;
  icon?: ReactNode;
}

export function RadioRow({ name, checked, onSelect, label, description, icon }: RadioRowProps) {
  return (
    <label className="flex min-h-12 items-center gap-3 px-3 py-2.5 has-checked:bg-brand-tint">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="size-5 shrink-0 accent-brand" />
      {icon}
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {description && <span className="block text-sm text-soft">{description}</span>}
      </span>
    </label>
  );
}
