import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTopLayer } from "./layer";

export function Modal({
  label,
  labelledBy,
  onClose,
  children,
  className,
  dismissOnBackdrop = true,
}: {
  label?: string;
  labelledBy?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissOnBackdrop?: boolean;
}) {
  useTopLayer(onClose);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div className="modal-back" onMouseDown={dismissOnBackdrop ? onClose : undefined}>
      <div
        className={className ? `modal ${className}` : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
