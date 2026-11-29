import { useEffect, useRef, useState, type ReactNode } from "react";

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

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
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
