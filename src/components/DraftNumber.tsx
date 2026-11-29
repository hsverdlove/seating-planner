import { useState } from "react";

/**
 * Numeric field that keeps what you type until blur or Enter.
 * The stored value is not pushed back into the box while it is focused,
 * so a partial number is not clamped or reformatted mid-keystroke.
 */
export function DraftNumber({
  label,
  value,
  mixed = false,
  step,
  onCommit,
}: {
  label: string;
  value?: number;
  mixed?: boolean;
  step?: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted = value == null || Number.isNaN(value) ? "" : String(value);
  const shown = draft ?? (mixed ? "" : formatted);

  const commit = (text: string) => {
    const next = Number(text);
    if (text.trim() !== "" && Number.isFinite(next)) onCommit(next);
    setDraft(null);
  };

  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        aria-label={label}
        placeholder={mixed && draft === null ? "Mixed" : undefined}
        value={shown}
        onFocus={(event) => {
          setDraft(mixed ? "" : formatted);
          const input = event.currentTarget;
          requestAnimationFrame(() => input.select());
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit((event.target as HTMLInputElement).value);
          (event.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}
