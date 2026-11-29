import { useEffect, useRef, useState } from "react";

/**
 * Fields commit on blur or Enter. Clicking another object changes the selection
 * and unmounts the input before that blur can run, so a pointer down outside
 * the field flushes the draft first, still aimed at the object that was selected
 * when editing started.
 */
const pending = new Set<() => void>();

export function flushPropertyEdits() {
  for (const flush of [...pending]) flush();
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (event) => {
      const active = document.activeElement;
      const target = event.target;
      if (active instanceof Element && target instanceof Node && (active === target || active.contains(target))) return;
      flushPropertyEdits();
    },
    true,
  );
}

function useFrozenCommit<T>(onCommit: (value: T) => void, dirty: boolean) {
  const commitRef = useRef(onCommit);
  if (!dirty) commitRef.current = onCommit;
  return commitRef;
}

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
  const draftRef = useRef<string | null>(null);
  const formatted = value == null || Number.isNaN(value) ? "" : String(value);
  const shown = draft ?? (mixed ? "" : formatted);
  const commitRef = useFrozenCommit(onCommit, draft !== null);
  const baseline = useRef(formatted);

  const write = (text: string) => {
    draftRef.current = null;
    setDraft(null);
    if (text.trim() === "" || text === baseline.current) return;
    const next = Number(text);
    if (Number.isFinite(next)) commitRef.current(next);
  };

  const cancel = () => {
    draftRef.current = null;
    setDraft(null);
  };

  useEffect(() => {
    const flush = () => {
      if (draftRef.current === null) return;
      write(draftRef.current);
    };
    pending.add(flush);
    return () => {
      flush();
      pending.delete(flush);
    };
    // The flush closes over write, which reads the frozen commit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          baseline.current = formatted;
          draftRef.current = mixed ? "" : formatted;
          setDraft(draftRef.current);
          const input = event.currentTarget;
          requestAnimationFrame(() => {
            if (typeof input.select === "function") input.select();
          });
        }}
        onChange={(event) => {
          draftRef.current = event.target.value;
          setDraft(event.target.value);
        }}
        onBlur={() => {
          if (draftRef.current === null) return;
          write(draftRef.current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            write((event.target as HTMLInputElement).value);
            (event.target as HTMLInputElement).blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            cancel();
            (event.target as HTMLInputElement).blur();
          }
        }}
      />
    </label>
  );
}

/** Text field with the same flush-before-selection behavior as DraftNumber. */
export function DraftText({
  label,
  value,
  placeholder,
  inputMode,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  inputMode?: "numeric" | "text" | "decimal";
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const shown = draft ?? value;
  const commitRef = useFrozenCommit(onCommit, draft !== null);
  const baseline = useRef(value);

  const write = (text: string) => {
    draftRef.current = null;
    setDraft(null);
    if (text === baseline.current) return;
    commitRef.current(text);
  };

  const cancel = () => {
    draftRef.current = null;
    setDraft(null);
  };

  useEffect(() => {
    const flush = () => {
      if (draftRef.current === null) return;
      write(draftRef.current);
    };
    pending.add(flush);
    return () => {
      flush();
      pending.delete(flush);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <label>
      {label}
      <input
        aria-label={label}
        inputMode={inputMode}
        placeholder={placeholder}
        value={shown}
        onFocus={(event) => {
          baseline.current = value;
          draftRef.current = value;
          setDraft(value);
          const input = event.currentTarget;
          requestAnimationFrame(() => {
            if (typeof input.select === "function") input.select();
          });
        }}
        onChange={(event) => {
          draftRef.current = event.target.value;
          setDraft(event.target.value);
        }}
        onBlur={() => {
          if (draftRef.current === null) return;
          write(draftRef.current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            write((event.target as HTMLInputElement).value);
            (event.target as HTMLInputElement).blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            cancel();
            (event.target as HTMLInputElement).blur();
          }
        }}
      />
    </label>
  );
}
