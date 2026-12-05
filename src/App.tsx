import { useEffect, useState } from "react";
import { AssignDialogs, SeatAssign } from "./components/assign";
import { CloudSync } from "./components/CloudSync";
import { DialogHost } from "./components/dialogs";
import { FloorPlan } from "./components/FloorPlan";
import { GuestPanel } from "./components/GuestPanel";
import { MobileBar } from "./components/MobileBar";
import { PrintView } from "./components/PrintView";
import { Properties } from "./components/Properties";
import { Toolbar } from "./components/Toolbar";
import { deleteItems, duplicateItems, moveVertex, translateItems } from "./model/ops";
import { LAST_PROJECT_KEY, listProjects, loadProject, saveProject } from "./persistence/db";
import { openExistingProject } from "./state/open";
import { useStore } from "./state/store";

export function App() {
  const [ready, setReady] = useState(false);
  const doc = useStore((state) => state.doc);
  const guestsCollapsed = useStore((state) => state.ui.guestsCollapsed);
  const propertiesCollapsed = useStore((state) => state.ui.propertiesCollapsed);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      try {
        const id = localStorage.getItem(LAST_PROJECT_KEY);
        if (id) {
          const saved = await loadProject(id);
          if (saved && !saved.trashedAt && !cancel) openExistingProject(saved);
          else if (saved?.trashedAt && !cancel) {
            const recent = await listProjects();
            const next = recent[0] ? await loadProject(recent[0].id) : null;
            if (next && !next.trashedAt && !cancel) openExistingProject(next);
          }
        }
      } catch {
        // Keep the starter plan if storage is unavailable.
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const handle = window.setTimeout(() => {
      void saveProject(doc);
      localStorage.setItem(LAST_PROJECT_KEY, doc.id);
    }, 400);
    return () => window.clearTimeout(handle);
  }, [doc, ready]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      const state = useStore.getState();
      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        state.redo();
        return;
      }
      if (meta && key === "d") {
        event.preventDefault();
        const ids = state.ui.selection.filter((id) => id !== "boundary");
        if (ids.length === 0) return;
        const result = duplicateItems(state.doc, ids);
        state.commit(() => result.doc);
        state.patchUi({ selection: result.ids });
        return;
      }
      if (meta && key === "a") {
        event.preventDefault();
        state.patchUi({
          selection: [...state.doc.tables.map((table) => table.id), ...state.doc.elements.map((element) => element.id)],
        });
        return;
      }
      if (document.querySelector(".modal-back")) return;
      const onlyTable = state.ui.selection.length === 1 ? state.doc.tables.find((table) => table.id === state.ui.selection[0]) : undefined;
      if (key === "m" && onlyTable && onlyTable.guestIds.length > 0) {
        event.preventDefault();
        state.patchUi({ movePrompt: true });
        return;
      }
      if (event.key === "Escape") {
        if (state.ui.tool !== "select" || state.ui.wallStart || state.ui.calibratePoints.length > 0) {
          state.patchUi({ tool: "select", placeKind: null, wallStart: null, calibratePoints: [] });
        } else {
          state.patchUi({ selection: [], selectedVertex: null });
        }
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (state.ui.selectedVertex !== null && state.ui.selection.includes("boundary") && state.doc.boundary.length > 3) {
          const index = state.ui.selectedVertex;
          event.preventDefault();
          state.commit((current) => ({ ...current, boundary: current.boundary.filter((_, i) => i !== index) }));
          state.patchUi({ selectedVertex: null });
          return;
        }
        const ids = state.ui.selection.filter((id) => id !== "boundary" && id !== "underlay");
        if (ids.length === 0) return;
        event.preventDefault();
        state.commit((current) => deleteItems(current, ids));
        state.patchUi({ selection: [] });
        return;
      }
      const step = event.shiftKey ? 0.1 : state.doc.settings.snap ? state.doc.settings.gridSize : 0.5;
      const delta = arrowDelta(event.key, step);
      if (!delta) return;
      event.preventDefault();
      if (state.doc.settings.layoutLocked || state.ui.selection.length === 0) return;
      if (state.ui.selectedVertex !== null && state.ui.selection.includes("boundary")) {
        const index = state.ui.selectedVertex;
        state.commit((current) => {
          const point = current.boundary[index];
          if (!point) return current;
          return moveVertex(current, index, { x: point.x + delta.dx, y: point.y + delta.dy });
        });
        return;
      }
      state.commit((current) => translateItems(current, state.ui.selection, delta.dx, delta.dy));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className={`app${guestsCollapsed ? " guests-collapsed" : ""}${propertiesCollapsed ? " props-collapsed" : ""}`}>
        <Toolbar />
        <GuestPanel />
        <FloorPlan />
        <Properties />
      </div>
      <MobileBar />
      <PrintView />
      <CloudSync />
      <SeatAssign />
      <AssignDialogs />
      <DialogHost />
    </>
  );
}

function arrowDelta(key: string, step: number): { dx: number; dy: number } | null {
  if (key === "ArrowLeft") return { dx: -step, dy: 0 };
  if (key === "ArrowRight") return { dx: step, dy: 0 };
  if (key === "ArrowUp") return { dx: 0, dy: -step };
  if (key === "ArrowDown") return { dx: 0, dy: step };
  return null;
}
