import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTopLayer } from "./layer";

/** Toolbar dropdown. Closes on an outside click or tap, and on Escape. */
export function Menu({
  label,
  icon,
  disabled,
  persist,
  className,
  openEvent,
  children,
}: {
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Keep the menu open when an item inside it is clicked. */
  persist?: boolean;
  className?: string;
  /** Window event that opens this menu. Used by the phone More tab. */
  openEvent?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 320 });

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!openEvent) return;
    const open = () => setOpen(true);
    window.addEventListener(openEvent, open);
    return () => window.removeEventListener(openEvent, open);
  }, [openEvent]);

  useTopLayer(() => setOpen(false), open);

  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const place = () => {
      const anchor = ref.current?.getBoundingClientRect();
      const pop = popRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.max(220, pop?.width ?? 220);
      const height = pop?.height ?? 240;
      const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
      const below = window.innerHeight - anchor.bottom - 12;
      const above = anchor.top - 12;
      const openUp = below < Math.min(height, 180) && above > below;
      const maxHeight = Math.max(120, openUp ? above : below);
      const top = openUp ? Math.max(8, anchor.top - Math.min(height, maxHeight) - 6) : anchor.bottom + 6;
      setPosition({ top, left, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, children]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = event.target as Node;
      if (ref.current?.contains(node) || popRef.current?.contains(node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  return (
    <div className={className ? `menu ${className}` : "menu"} ref={ref}>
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
      {open &&
        createPortal(
          <div
            ref={popRef}
            className="menu-pop"
            role="menu"
            style={{ position: "fixed", top: position.top, left: position.left, maxHeight: position.maxHeight, overflow: "auto", zIndex: 28 }}
            onClick={persist ? undefined : () => setOpen(false)}
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}
