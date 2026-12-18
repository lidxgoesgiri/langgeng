"use client";

import { useId, useState } from "react";

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  format: (v: number) => string;
  onChange: (v: number) => void;
};

/** Slider plus a numeric twin: drag for feel, type for precision. Both are keyboard-native. */
export function RangeField({ label, value, min, max, step, unit, hint, format, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(",", "."));
    if (Number.isFinite(v)) onChange(clamp(v));
    setDraft(null);
  };
  return (
    <div className="grid gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label}
        </label>
        <output htmlFor={id} className="num text-sm font-semibold text-ink" aria-live="off">
          {format(value)}
        </output>
      </div>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={format(value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(Number(e.target.value))}
          className="min-w-0 flex-1"
        />
        <span className="flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${label}${unit ? ` (${unit})` : ""}`}
            min={min}
            max={max}
            step={step}
            value={draft ?? String(value)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            className="num h-11 w-24 rounded-lg border border-line bg-surface px-2 text-right text-sm text-ink"
          />
          {unit && <span className="w-12 text-xs text-ink-3">{unit}</span>}
        </span>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}
