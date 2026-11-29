import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTopLayer } from "./layer";

/** Toolbar dropdown. Closes on an outside click or tap, and on Escape. */
export function Menu({
  label,
  icon,
  disabled,
  persist,
  children,
}: {
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Keep the menu open when an item inside it is clicked. */
  persist?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useTopLayer(() => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className={`${icon ? "icon-button" : ""} ${open ? "active" : ""}`.trim()}
        disabled={disabled}
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        {icon ?? label}
      </button>
      {open && (
        <div className="menu-pop" role="menu" onClick={persist ? undefined : () => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
