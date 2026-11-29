import { useEffect, useRef } from "react";

type Layer = { id: number; close: () => void };

const layers: Layer[] = [];
let nextId = 0;
let listening = false;

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || layers.length === 0) return;
  event.preventDefault();
  event.stopPropagation();
  layers[layers.length - 1]?.close();
}

function ensureListener() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("keydown", onKeyDown, true);
}

/** Register a dialog or popover. Escape closes only the topmost one. */
export function useTopLayer(onClose: () => void, enabled = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!enabled) return;
    ensureListener();
    const id = ++nextId;
    layers.push({ id, close: () => closeRef.current() });
    return () => {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index >= 0) layers.splice(index, 1);
    };
  }, [enabled]);
}
