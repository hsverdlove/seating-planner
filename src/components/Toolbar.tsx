import { useEffect, useRef, useState } from "react";
import { calibrateUnderlay } from "../lib/geometry";
import { fitView, zoomAt } from "../lib/view";
import { boundaryFrame } from "../model/measure";
import { deleteItems, duplicateItems, quickAddTables, setUnderlay, type PlaceKind } from "../model/ops";
import { parseProject } from "../model/parse";
import { createBlankProject, createVenueProject, venueUnderlayPlacement } from "../model/template";
import type { TableShape } from "../model/types";
import { downloadProject, listProjects, loadProject, readImageFile, readJsonFile } from "../persistence/db";
import { useStore } from "../state/store";

const PLACES: { kind: PlaceKind; label: string }[] = [
  { kind: "table-round", label: "Round table" },
  { kind: "table-oval", label: "Oval table" },
  { kind: "table-rect", label: "Rectangular table" },
  { kind: "table-head", label: "Head table" },
  { kind: "dance-circle", label: "Round dance floor" },
  { kind: "dance-rect", label: "Rectangular dance floor" },
  { kind: "stage-decks", label: "Stage from 4×4 decks" },
  { kind: "stage-rect", label: "Stage rectangle" },
  { kind: "bar", label: "Bar" },
  { kind: "door", label: "Door" },
  { kind: "window", label: "Window" },
  { kind: "pillar", label: "Pillar" },
  { kind: "label", label: "Text label" },
];

function ProjectName({ name }: { name: string }) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  return (
    <input
      className="project-name"
      aria-label="Project name"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = draft.trim() || "Untitled event";
        if (next !== name) useStore.getState().commit((current) => ({ ...current, name: next }));
      }}
    />
  );
}

export function Toolbar() {
  const doc = useStore((state) => state.doc);
  const ui = useStore((state) => state.ui);
  const past = useStore((state) => state.past.length);
  const future = useStore((state) => state.future.length);
  const locked = doc.settings.layoutLocked;
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);

  const zoom = (factor: number) => {
    const state = useStore.getState();
    const centerX = state.ui.canvasSize.w / 2;
    const centerY = state.ui.canvasSize.h / 2;
    state.patchUi({ viewport: zoomAt(state.ui.viewport, centerX, centerY, state.ui.viewport.zoom * factor) });
  };
  const fit = () => {
    const state = useStore.getState();
    if (state.ui.canvasSize.w < 20) return;
    state.patchUi({ viewport: fitView(state.doc.boundary, state.ui.canvasSize.w, state.ui.canvasSize.h) });
  };

  return (
    <header className="toolbar">
      <ProjectName name={doc.name} />
      <div className="seg" role="group" aria-label="Mode">
        <button type="button" className={ui.mode === "layout" ? "active" : ""} onClick={() => useStore.getState().patchUi({ mode: "layout" })}>
          Layout
        </button>
        <button
          type="button"
          className={ui.mode === "number" ? "active" : ""}
          onClick={() =>
            useStore.getState().patchUi({
              mode: "number",
              tool: "select",
              numberNext: ui.numberStartAtZero ? 0 : 1,
            })
          }
        >
          Number
        </button>
      </div>
      {ui.mode === "number" && (
        <label className="check tight">
          <input
            type="checkbox"
            checked={ui.numberStartAtZero}
            onChange={(event) =>
              useStore.getState().patchUi({
                numberStartAtZero: event.target.checked,
                numberNext: event.target.checked ? 0 : 1,
              })
            }
          />
          Start at 0
        </label>
      )}
      <button type="button" disabled={past === 0} onClick={() => useStore.getState().undo()} title="Undo (Ctrl+Z)">
        Undo
      </button>
      <button type="button" disabled={future === 0} onClick={() => useStore.getState().redo()} title="Redo (Ctrl+Y)">
        Redo
      </button>
      <div className="menu">
        <button type="button" className={addOpen ? "active" : ""} disabled={locked} onClick={() => setAddOpen((open) => !open)}>
          Add
        </button>
        {addOpen && (
          <div className="menu-pop" role="menu">
            {PLACES.map((item) => (
              <button
                type="button"
                key={item.kind}
                onClick={() => {
                  setAddOpen(false);
                  useStore.getState().patchUi({ tool: "place", placeKind: item.kind, mode: "layout" });
                }}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                useStore.getState().patchUi({ tool: "wall", wallStart: null, mode: "layout" });
              }}
            >
              Wall
            </button>
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                setQuickOpen(true);
              }}
            >
              Quick-add tables…
            </button>
          </div>
        )}
      </div>
      <div className="seg" role="group" aria-label="Grid">
        <button
          type="button"
          className={doc.settings.gridSize === 1 ? "active" : ""}
          onClick={() => useStore.getState().commit((current) => ({ ...current, settings: { ...current.settings, gridSize: 1 } }))}
        >
          1 ft
        </button>
        <button
          type="button"
          className={doc.settings.gridSize === 0.5 ? "active" : ""}
          onClick={() => useStore.getState().commit((current) => ({ ...current, settings: { ...current.settings, gridSize: 0.5 } }))}
        >
          6 in
        </button>
      </div>
      <button
        type="button"
        className={doc.settings.snap ? "active" : ""}
        onClick={() => useStore.getState().commit((current) => ({ ...current, settings: { ...current.settings, snap: !current.settings.snap } }))}
      >
        Snap
      </button>
      <button
        type="button"
        className={locked ? "active" : ""}
        onClick={() => useStore.getState().commit((current) => ({ ...current, settings: { ...current.settings, layoutLocked: !current.settings.layoutLocked } }))}
      >
        {locked ? "Locked" : "Lock"}
      </button>
      <button type="button" onClick={() => zoom(1 / 1.15)} aria-label="Zoom out">
        −
      </button>
      <button type="button" onClick={fit}>
        Fit
      </button>
      <button type="button" onClick={() => zoom(1.15)} aria-label="Zoom in">
        +
      </button>
      <button type="button" className={ui.tool === "pan" ? "active" : ""} onClick={() => useStore.getState().patchUi({ tool: ui.tool === "pan" ? "select" : "pan" })}>
        Pan
      </button>
      <button type="button" disabled={locked || ui.selection.length === 0} onClick={() => duplicateSelection()}>
        Duplicate
      </button>
      <button type="button" disabled={locked || ui.selection.length === 0} onClick={() => removeSelection()}>
        Delete
      </button>
      <span className="spacer" />
      <button type="button" onClick={() => downloadProject(doc)}>
        Save JSON
      </button>
      <button type="button" onClick={() => fileRef.current?.click()}>
        Open JSON
      </button>
      <button type="button" onClick={() => setProjectsOpen(true)}>
        Projects
      </button>
      <button
        type="button"
        onClick={() => {
          if (window.confirm("Start a blank room? The current plan stays in Projects.")) {
            useStore.getState().replace(createBlankProject());
          }
        }}
      >
        New
      </button>
      <button
        type="button"
        className="primary"
        onClick={() => {
          if (window.confirm("Open the venue template? The current plan stays in Projects.")) {
            useStore.getState().replace(createVenueProject());
          }
        }}
      >
        New from template
      </button>
      <button type="button" onClick={() => imageRef.current?.click()} disabled={locked}>
        Underlay
      </button>
      <button type="button" onClick={() => void showVenueImage()} disabled={locked}>
        Venue image
      </button>
      {doc.underlay && (
        <button type="button" className={ui.selection.includes("underlay") ? "active" : ""} onClick={() => useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true })}>
          Image
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void readJsonFile(file).then((value) => {
            const parsed = parseProject(value);
            if (!parsed) {
              window.alert("That file is not a seating plan.");
              return;
            }
            useStore.getState().replace(parsed);
          });
        }}
      />
      <input
        ref={imageRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void readImageFile(file).then((image) => {
            const frame = boundaryFrame(useStore.getState().doc.boundary);
            useStore.getState().commit((current) =>
              setUnderlay(current, {
                dataUrl: image.dataUrl,
                opacity: 0.45,
                locked: false,
                hidden: false,
                x: frame.minX,
                y: frame.minY,
                width: Math.max(1, frame.maxX - frame.minX),
                naturalWidth: image.width,
                naturalHeight: image.height,
              }),
            );
            useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true, tool: "select" });
          });
        }}
      />
      {quickOpen && <QuickAdd onClose={() => setQuickOpen(false)} />}
      {projectsOpen && <Projects onClose={() => setProjectsOpen(false)} />}
      {ui.calibratePoints.length === 2 && <DistancePrompt />}
    </header>
  );
}

function duplicateSelection() {
  const ids = useStore.getState().ui.selection.filter((id) => id !== "boundary");
  if (ids.length === 0 || useStore.getState().doc.settings.layoutLocked) return;
  const result = duplicateItems(useStore.getState().doc, ids);
  useStore.getState().commit(() => result.doc);
  useStore.getState().patchUi({ selection: result.ids });
}

function removeSelection() {
  const ids = useStore.getState().ui.selection.filter((id) => id !== "boundary" && id !== "underlay");
  if (ids.length === 0 || useStore.getState().doc.settings.layoutLocked) return;
  useStore.getState().commit((doc) => deleteItems(doc, ids));
  useStore.getState().patchUi({ selection: [] });
}

async function showVenueImage() {
  const response = await fetch(`${import.meta.env.BASE_URL}venue-plan.png`);
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  useStore.getState().commit((doc) => setUnderlay(doc, venueUnderlayPlacement(dataUrl)));
  useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true });
}

function QuickAdd({ onClose }: { onClose: () => void }) {
  const [count, setCount] = useState(6);
  const [shape, setShape] = useState<TableShape>("round");
  const [capacity, setCapacity] = useState(10);
  const [oneSided, setOneSided] = useState(false);
  return (
    <div className="modal-back" onMouseDown={onClose}>
      <form
        className="modal"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          const result = quickAddTables(useStore.getState().doc, count, shape, capacity, shape === "rect" && oneSided);
          useStore.getState().commit(() => result.doc);
          useStore.getState().patchUi({ selection: result.ids, sheetOpen: true });
          onClose();
        }}
      >
        <h2>Quick-add tables</h2>
        <label>
          How many
          <input type="number" min={1} max={40} value={count} onChange={(event) => setCount(Number(event.target.value))} />
        </label>
        <label>
          Shape
          <select value={shape} onChange={(event) => setShape(event.target.value as TableShape)}>
            <option value="round">Round</option>
            <option value="oval">Oval</option>
            <option value="rect">Rectangular</option>
          </select>
        </label>
        <label>
          Capacity
          <input type="number" min={1} max={20} value={capacity} onChange={(event) => setCapacity(Number(event.target.value))} />
        </label>
        {shape === "rect" && (
          <label className="check">
            <input type="checkbox" checked={oneSided} onChange={(event) => setOneSided(event.target.checked)} />
            One-sided seating
          </label>
        )}
        <div className="button-row">
          <button type="submit" className="primary">Add</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function Projects({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<{ id: string; name: string; updatedAt: string }[]>([]);
  useEffect(() => {
    void listProjects().then(setRows);
  }, []);
  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
        <h2>Projects on this browser</h2>
        {rows.length === 0 && <p className="muted">Nothing saved yet. Edits autosave here.</p>}
        <ul className="project-list">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  void loadProject(row.id).then((loaded) => {
                    if (loaded) useStore.getState().replace(loaded);
                    onClose();
                  });
                }}
              >
                <strong>{row.name}</strong>
                <span>{new Date(row.updatedAt).toLocaleString()}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function DistancePrompt() {
  const points = useStore((state) => state.ui.calibratePoints);
  const [feet, setFeet] = useState("10");
  return (
    <div className="modal-back">
      <form
        className="modal"
        onSubmit={(event) => {
          event.preventDefault();
          const distance = Number(feet);
          if (!(distance > 0) || points.length < 2) return;
          useStore.getState().commit((doc) =>
            doc.underlay ? setUnderlay(doc, calibrateUnderlay(doc.underlay, points[0], points[1], distance)) : doc,
          );
          useStore.getState().patchUi({ calibratePoints: [], tool: "select" });
        }}
      >
        <h2>Known distance</h2>
        <p className="muted">How many feet is it between the two points you clicked?</p>
        <label>
          Feet
          <input type="number" min={0.1} step={0.1} value={feet} onChange={(event) => setFeet(event.target.value)} autoFocus />
        </label>
        <div className="button-row">
          <button type="submit" className="primary">Set scale</button>
          <button type="button" onClick={() => useStore.getState().patchUi({ calibratePoints: [], tool: "select" })}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

