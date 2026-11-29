import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  FlipHorizontal2,
  FlipVertical2,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { sharedValue } from "../lib/values";
import { boundaryFrame, stageSize } from "../model/measure";
import {
  alignItems,
  changeTableShape,
  deleteItems,
  distributeItems,
  mirrorItems,
  rotateItem,
  setTableCapacity,
  setTableNumber,
  setTableSize,
  setUnderlay,
  updateElement,
  updateTable,
} from "../model/ops";
import type { TableItem, TableShape, VenueElement } from "../model/types";
import { formatFeet } from "../lib/units";
import { useStore } from "../state/store";

export function Properties() {
  const doc = useStore((state) => state.doc);
  const ui = useStore((state) => state.ui);
  const selectedTables = doc.tables.filter((table) => ui.selection.includes(table.id));
  const selectedElements = doc.elements.filter((element) => ui.selection.includes(element.id));
  const summary = selectionSummary(selectedTables, selectedElements, ui.selection);

  return (
    <aside className={`properties${ui.propertiesCollapsed ? " collapsed" : ""}${ui.selection.length ? " visible" : ""}${ui.sheetOpen ? " open" : ""}`}>
      <button
        type="button"
        className="pane-toggle"
        title={ui.propertiesCollapsed ? "Show properties" : "Hide properties"}
        aria-label={ui.propertiesCollapsed ? "Show properties" : "Hide properties"}
        onClick={() => useStore.getState().patchUi({ propertiesCollapsed: !ui.propertiesCollapsed })}
      >
        {ui.propertiesCollapsed ? <PanelRightOpen size={18} /> : <PanelRightClose size={18} />}
      </button>
      <button
        type="button"
        className="sheet-handle"
        onClick={() => useStore.getState().patchUi({ sheetOpen: !ui.sheetOpen })}
      >
        <span>{summary}</span>
        <span className="chevron" aria-hidden="true">
          {ui.sheetOpen ? "▾" : "▴"}
        </span>
      </button>
      <div className="properties-body">
        <h2>{summary}</h2>
        {ui.selection.length > 1 && <Arrange ids={ui.selection} />}
        {selectedTables.length > 1 && selectedElements.length === 0 && <MultiTableFields tables={selectedTables} />}
        {selectedTables.length === 1 && selectedElements.length === 0 && <TableFields table={selectedTables[0]} />}
        {selectedElements.length === 1 && selectedTables.length === 0 && <ElementFields element={selectedElements[0]} />}
        {ui.selection.includes("boundary") && selectedTables.length === 0 && selectedElements.length === 0 && (
          <BoundaryFields vertex={ui.selectedVertex} />
        )}
        {ui.selection.includes("underlay") && doc.underlay && <UnderlayFields />}
        {ui.selection.length === 0 && (
          <div className="help">
            <p>Select a table or anything else on the plan. Drag to move it. Scroll or pinch to zoom.</p>
            <ul>
              <li>Delete removes the selection</li>
              <li>Arrow keys nudge</li>
              <li>Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes</li>
              <li>Ctrl+D duplicates</li>
            </ul>
            <p>
              Room is {formatFeet(boundaryFrame(doc.boundary).maxX - boundaryFrame(doc.boundary).minX)} by{" "}
              {formatFeet(boundaryFrame(doc.boundary).maxY - boundaryFrame(doc.boundary).minY)}.
            </p>
          </div>
        )}
        {ui.selection.length > 0 && (
          <button type="button" className="danger" title="Delete" onClick={() => remove(ui.selection)}>
            Delete
          </button>
        )}
      </div>
    </aside>
  );
}

function selectionSummary(tables: TableItem[], elements: VenueElement[], ids: string[]): string {
  if (ids.length === 0) return "Properties";
  if (ids.length > 1) return `${ids.length} selected`;
  if (tables.length === 1) {
    const table = tables[0];
    const label = table.number === null ? "Unnumbered table" : `Table ${table.number}`;
    return table.name ? `${label} · ${table.name}` : label;
  }
  if (elements.length === 1) return elementTitle(elements[0]);
  if (ids.includes("boundary")) return "Room";
  if (ids.includes("underlay")) return "Plan image";
  return "Properties";
}

function elementTitle(element: VenueElement): string {
  switch (element.kind) {
    case "danceFloor":
      return "Dance floor";
    case "stage":
      return "Stage";
    case "bar":
      return element.label || "Bar";
    case "door":
      return element.double ? "Double door" : "Door";
    case "window":
      return "Window";
    case "pillar":
      return "Pillar";
    case "wall":
      return "Wall";
    case "label":
      return "Label";
  }
}

function Arrange({ ids }: { ids: string[] }) {
  const run = (recipe: (doc: ReturnType<typeof useStore.getState>["doc"]) => ReturnType<typeof useStore.getState>["doc"]) => {
    useStore.getState().commit(recipe);
  };
  const few = ids.length < 2;
  const crowd = ids.length < 3;
  return (
    <section className="align-tray" aria-label="Align">
      <div className="tool-group">
        <AlignButton label="Align left" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "left"))}><AlignStartVertical size={18} /></AlignButton>
        <AlignButton label="Align center" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "centerX"))}><AlignCenterVertical size={18} /></AlignButton>
        <AlignButton label="Align right" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "right"))}><AlignEndVertical size={18} /></AlignButton>
        <AlignButton label="Distribute horizontally" disabled={crowd} onClick={() => run((doc) => distributeItems(doc, ids, "horizontal"))}><AlignHorizontalSpaceBetween size={18} /></AlignButton>
      </div>
      <div className="tool-group">
        <AlignButton label="Align top" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "top"))}><AlignStartHorizontal size={18} /></AlignButton>
        <AlignButton label="Align middle" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "centerY"))}><AlignCenterHorizontal size={18} /></AlignButton>
        <AlignButton label="Align bottom" disabled={few} onClick={() => run((doc) => alignItems(doc, ids, "bottom"))}><AlignEndHorizontal size={18} /></AlignButton>
        <AlignButton label="Distribute vertically" disabled={crowd} onClick={() => run((doc) => distributeItems(doc, ids, "vertical"))}><AlignVerticalSpaceBetween size={18} /></AlignButton>
      </div>
      <div className="tool-group">
        <AlignButton label="Mirror horizontally" onClick={() => run((doc) => mirrorItems(doc, ids, "horizontal"))}><FlipHorizontal2 size={18} /></AlignButton>
        <AlignButton label="Mirror vertically" onClick={() => run((doc) => mirrorItems(doc, ids, "vertical"))}><FlipVertical2 size={18} /></AlignButton>
      </div>
    </section>
  );
}

function AlignButton({ label, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" className="icon-button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  );
}

function MultiTableFields({ tables }: { tables: TableItem[] }) {
  const ids = tables.map((table) => table.id);
  const shape = sharedValue(tables.map((table) => table.shape));
  const min = sharedValue(tables.map((table) => table.minCapacity));
  const max = sharedValue(tables.map((table) => table.maxCapacity));
  const width = sharedValue(tables.map((table) => table.width));
  const height = sharedValue(tables.map((table) => table.height));
  const fromCap = sharedValue(tables.map((table) => table.sizeFromCapacity));
  const oneSided = sharedValue(tables.map((table) => table.oneSided));
  const endChairs = sharedValue(tables.map((table) => table.endChairs));
  const rects = tables.every((table) => table.shape === "rect");
  const apply = (recipe: (doc: ReturnType<typeof useStore.getState>["doc"], id: string) => ReturnType<typeof useStore.getState>["doc"]) => {
    useStore.getState().commit((doc) => ids.reduce((current, id) => recipe(current, id), doc));
  };
  return (
    <section className="fields">
      <p className="muted">{tables.length} tables. Numbers stay individual. Mixed fields apply to every selected table when you change them.</p>
      <label>
        Shape
        <select
          value={shape.mixed ? "" : shape.value}
          onChange={(event) => apply((doc, id) => changeTableShape(doc, id, event.target.value as TableShape))}
        >
          {shape.mixed && <option value="">Mixed</option>}
          <option value="round">Round</option>
          <option value="oval">Oval</option>
          <option value="rect">Rectangular</option>
        </select>
      </label>
      <div className="split">
        <MixedNumber label="Min seats" mixed={min.mixed} value={min.value} onCommit={(value) => apply((doc, id) => setTableCapacity(doc, id, { minCapacity: value }))} />
        <MixedNumber label="Max seats" mixed={max.mixed} value={max.value} onCommit={(value) => apply((doc, id) => setTableCapacity(doc, id, { maxCapacity: value }))} />
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={!fromCap.mixed && Boolean(fromCap.value)}
          ref={(element) => {
            if (element) element.indeterminate = fromCap.mixed;
          }}
          onChange={(event) =>
            apply((doc, id) => {
              const flagged = updateTable(doc, id, { sizeFromCapacity: event.target.checked });
              return event.target.checked ? setTableCapacity(flagged, id, {}) : flagged;
            })
          }
        />
        Size follows capacity
      </label>
      <div className="split">
        <MixedNumber label="Width (ft)" mixed={width.mixed} value={width.value} step={0.5} onCommit={(value) => apply((doc, id) => setTableSize(doc, id, { width: value }))} />
        <MixedNumber label="Depth (ft)" mixed={height.mixed} value={height.value} step={0.5} onCommit={(value) => apply((doc, id) => setTableSize(doc, id, { height: value }))} />
      </div>
      {rects && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={!oneSided.mixed && Boolean(oneSided.value)}
              ref={(element) => {
                if (element) element.indeterminate = oneSided.mixed;
              }}
              onChange={(event) => apply((doc, id) => updateTable(doc, id, { oneSided: event.target.checked }))}
            />
            One-sided seating
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={!endChairs.mixed && Boolean(endChairs.value)}
              ref={(element) => {
                if (element) element.indeterminate = endChairs.mixed;
              }}
              onChange={(event) => apply((doc, id) => updateTable(doc, id, { endChairs: event.target.checked }))}
            />
            Chairs on the short ends
          </label>
        </>
      )}
    </section>
  );
}

function MixedNumber({
  label,
  mixed,
  value,
  step = 1,
  onCommit,
}: {
  label: string;
  mixed: boolean;
  value: number | undefined;
  step?: number;
  onCommit: (value: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step={step}
        placeholder={mixed ? "Mixed" : undefined}
        value={mixed ? "" : (value ?? "")}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onCommit(next);
        }}
      />
    </label>
  );
}

function TableFields({ table }: { table: TableItem }) {
  const commit = useStore.getState().commit;
  return (
    <section className="fields">
      {table.guestIds.length > 0 && (
        <button type="button" title="Move this table's guests to another table" onClick={() => useStore.getState().patchUi({ movePrompt: true, selection: [table.id] })}>
          Move guests to…
        </button>
      )}
      <label>
        Number
        <input
          key={`${table.id}-${table.number ?? "x"}`}
          defaultValue={table.number ?? ""}
          inputMode="numeric"
          onBlur={(event) => {
            const text = event.target.value.trim();
            commit((doc) => setTableNumber(doc, table.id, text === "" ? null : Number(text)));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
        />
      </label>
      <label>
        Name
        <input
          key={`${table.id}-name-${table.name}`}
          defaultValue={table.name}
          placeholder="Optional"
          onBlur={(event) => commit((doc) => updateTable(doc, table.id, { name: event.target.value }))}
        />
      </label>
      <label>
        Shape
        <select
          value={table.shape}
          onChange={(event) => commit((doc) => changeTableShape(doc, table.id, event.target.value as TableShape))}
        >
          <option value="round">Round</option>
          <option value="oval">Oval</option>
          <option value="rect">Rectangular</option>
        </select>
      </label>
      {table.shape === "rect" && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={table.oneSided}
              onChange={(event) => commit((doc) => updateTable(doc, table.id, { oneSided: event.target.checked }))}
            />
            One-sided seating
          </label>
          {table.oneSided && (
            <label className="check">
              <input
                type="checkbox"
                checked={table.endChairs}
                onChange={(event) => commit((doc) => updateTable(doc, table.id, { endChairs: event.target.checked }))}
              />
              Chairs on the short ends
            </label>
          )}
        </>
      )}
      <div className="split">
        <label>
          Min seats
          <input
            type="number"
            min={0}
            value={table.minCapacity}
            onChange={(event) => commit((doc) => setTableCapacity(doc, table.id, { minCapacity: Number(event.target.value) }))}
          />
        </label>
        <label>
          Max seats
          <input
            type="number"
            min={0}
            value={table.maxCapacity}
            onChange={(event) => commit((doc) => setTableCapacity(doc, table.id, { maxCapacity: Number(event.target.value) }))}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={table.sizeFromCapacity}
          onChange={(event) => {
            const enabled = event.target.checked;
            commit((doc) => {
              const flagged = updateTable(doc, table.id, { sizeFromCapacity: enabled });
              return enabled ? setTableCapacity(flagged, table.id, {}) : flagged;
            });
          }}
        />
        Size follows capacity
      </label>
      <p className="muted">
        {table.shape === "round" ? `Diameter ${formatFeet(table.width)}` : `${formatFeet(table.width)} by ${formatFeet(table.height)}`}
      </p>
      <div className="split">
        <label>
          {table.shape === "round" ? "Diameter (ft)" : "Width (ft)"}
          <input
            type="number"
            min={1}
            step={0.5}
            value={round1(table.width)}
            onChange={(event) => commit((doc) => setTableSize(doc, table.id, { width: Number(event.target.value) }))}
          />
        </label>
        {table.shape !== "round" && (
          <label>
            Depth (ft)
            <input
              type="number"
              min={1}
              step={0.5}
              value={round1(table.height)}
              onChange={(event) => commit((doc) => setTableSize(doc, table.id, { height: Number(event.target.value) }))}
            />
          </label>
        )}
      </div>
      <label>
        Rotation
        <input
          type="number"
          step={15}
          value={Math.round(table.rotation)}
          onChange={(event) => commit((doc) => rotateItem(doc, table.id, Number(event.target.value)))}
        />
      </label>
      <div className="split">
        <label>
          X (ft)
          <input type="number" step={0.5} value={round1(table.x)} onChange={(event) => commit((doc) => updateTable(doc, table.id, { x: Number(event.target.value) }))} />
        </label>
        <label>
          Y (ft)
          <input type="number" step={0.5} value={round1(table.y)} onChange={(event) => commit((doc) => updateTable(doc, table.id, { y: Number(event.target.value) }))} />
        </label>
      </div>
    </section>
  );
}

function ElementFields({ element }: { element: VenueElement }) {
  const commit = useStore.getState().commit;
  const patch = (partial: object) => commit((doc) => updateElement(doc, element.id, partial));
  return (
    <section className="fields">
      {element.kind !== "wall" && (
        <div className="split">
          <label>
            X (ft)
            <input type="number" step={0.5} value={round1(element.x)} onChange={(event) => patch({ x: Number(event.target.value) })} />
          </label>
          <label>
            Y (ft)
            <input type="number" step={0.5} value={round1(element.y)} onChange={(event) => patch({ y: Number(event.target.value) })} />
          </label>
        </div>
      )}
      {element.kind !== "wall" && element.kind !== "pillar" && (
        <label>
          Rotation
          <input type="number" step={15} value={Math.round(element.rotation)} onChange={(event) => commit((doc) => rotateItem(doc, element.id, Number(event.target.value)))} />
        </label>
      )}
      {element.kind === "danceFloor" && (
        <>
          <label>
            Shape
            <select value={element.shape} onChange={(event) => patch({ shape: event.target.value as "circle" | "rect" })}>
              <option value="circle">Circle</option>
              <option value="rect">Rectangle</option>
            </select>
          </label>
          <SizeFields
            width={element.width}
            height={element.height}
            round={element.shape === "circle"}
            onWidth={(width) => patch({ width, height: element.shape === "circle" ? width : element.height })}
            onHeight={(height) => patch({ height })}
          />
        </>
      )}
      {element.kind === "stage" && (
        <>
          <label>
            Stage type
            <select value={element.mode} onChange={(event) => patch({ mode: event.target.value as "rect" | "decks" })}>
              <option value="decks">4 ft deck units</option>
              <option value="rect">Single rectangle</option>
            </select>
          </label>
          {element.mode === "decks" ? (
            <div className="split">
              <label>
                Decks across
                <input type="number" min={1} max={12} value={element.decksX} onChange={(event) => patch({ decksX: Number(event.target.value) })} />
              </label>
              <label>
                Decks deep
                <input type="number" min={1} max={8} value={element.decksY} onChange={(event) => patch({ decksY: Number(event.target.value) })} />
              </label>
            </div>
          ) : (
            <SizeFields width={element.width} height={element.height} onWidth={(width) => patch({ width })} onHeight={(height) => patch({ height })} />
          )}
          <p className="muted">{formatFeet(stageSize(element).width)} by {formatFeet(stageSize(element).height)}</p>
        </>
      )}
      {element.kind === "bar" && (
        <>
          <label>
            Label
            <input value={element.label} onChange={(event) => patch({ label: event.target.value })} />
          </label>
          <SizeFields width={element.width} height={element.height} onWidth={(width) => patch({ width })} onHeight={(height) => patch({ height })} />
        </>
      )}
      {(element.kind === "door" || element.kind === "window") && (
        <label>
          Width (ft)
          <input type="number" min={1} step={0.5} value={round1(element.width)} onChange={(event) => patch({ width: Number(event.target.value) })} />
        </label>
      )}
      {element.kind === "door" && (
        <label className="check">
          <input type="checkbox" checked={element.double} onChange={(event) => patch({ double: event.target.checked })} />
          Double door
        </label>
      )}
      {element.kind === "pillar" && (
        <>
          <label>
            Shape
            <select value={element.shape} onChange={(event) => patch({ shape: event.target.value as "square" | "round" })}>
              <option value="square">Square</option>
              <option value="round">Round</option>
            </select>
          </label>
          <label>
            Size (ft)
            <input type="number" min={0.4} step={0.1} value={round1(element.size)} onChange={(event) => patch({ size: Number(event.target.value) })} />
          </label>
        </>
      )}
      {element.kind === "wall" && (
        <div className="split">
          <label>
            X1
            <input type="number" step={0.5} value={round1(element.x1)} onChange={(event) => patch({ x1: Number(event.target.value) })} />
          </label>
          <label>
            Y1
            <input type="number" step={0.5} value={round1(element.y1)} onChange={(event) => patch({ y1: Number(event.target.value) })} />
          </label>
          <label>
            X2
            <input type="number" step={0.5} value={round1(element.x2)} onChange={(event) => patch({ x2: Number(event.target.value) })} />
          </label>
          <label>
            Y2
            <input type="number" step={0.5} value={round1(element.y2)} onChange={(event) => patch({ y2: Number(event.target.value) })} />
          </label>
        </div>
      )}
      {element.kind === "label" && (
        <>
          <label>
            Text
            <input value={element.text} onChange={(event) => patch({ text: event.target.value })} />
          </label>
          <label>
            Size (ft)
            <input type="number" min={0.4} step={0.1} value={round1(element.fontSize)} onChange={(event) => patch({ fontSize: Number(event.target.value) })} />
          </label>
        </>
      )}
    </section>
  );
}

function SizeFields({
  width,
  height,
  round,
  onWidth,
  onHeight,
}: {
  width: number;
  height: number;
  round?: boolean;
  onWidth: (value: number) => void;
  onHeight: (value: number) => void;
}) {
  return (
    <div className="split">
      <label>
        {round ? "Diameter (ft)" : "Width (ft)"}
        <input type="number" min={1} step={0.5} value={round1(width)} onChange={(event) => onWidth(Number(event.target.value))} />
      </label>
      {!round && (
        <label>
          Depth (ft)
          <input type="number" min={1} step={0.5} value={round1(height)} onChange={(event) => onHeight(Number(event.target.value))} />
        </label>
      )}
    </div>
  );
}

function BoundaryFields({ vertex }: { vertex: number | null }) {
  const doc = useStore((state) => state.doc);
  return (
    <section className="help">
      <p>Drag a corner to reshape the room. Double-click an edge to add a corner.</p>
      {vertex !== null && doc.boundary.length > 3 && (
        <button
          type="button"
          onClick={() => {
            useStore.getState().commit((current) => ({
              ...current,
              boundary: current.boundary.filter((_, index) => index !== vertex),
            }));
            useStore.getState().patchUi({ selectedVertex: null });
          }}
        >
          Remove this corner
        </button>
      )}
    </section>
  );
}

function UnderlayFields() {
  const underlay = useStore((state) => state.doc.underlay);
  if (!underlay) return null;
  return (
    <section className="fields">
      <label>
        Opacity
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={underlay.opacity}
          onChange={(event) => {
            const opacity = Number(event.target.value);
            useStore.getState().setDoc((doc) => (doc.underlay ? setUnderlay(doc, { ...doc.underlay, opacity }) : doc));
          }}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={underlay.locked}
          onChange={(event) =>
            useStore.getState().commit((doc) => (doc.underlay ? setUnderlay(doc, { ...doc.underlay, locked: event.target.checked }) : doc))
          }
        />
        Lock image
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={underlay.hidden}
          onChange={(event) =>
            useStore.getState().setDoc((doc) => (doc.underlay ? setUnderlay(doc, { ...doc.underlay, hidden: event.target.checked }) : doc))
          }
        />
        Hide image
      </label>
      <button
        type="button"
        onClick={() => useStore.getState().patchUi({ tool: "calibrate", calibratePoints: [], selection: ["underlay"] })}
      >
        Calibrate scale
      </button>
      <button type="button" className="danger" onClick={() => useStore.getState().commit((doc) => setUnderlay(doc, null))}>
        Remove image
      </button>
    </section>
  );
}

function remove(ids: string[]) {
  const removable = ids.filter((id) => id !== "boundary" && id !== "underlay");
  if (removable.length === 0) return;
  useStore.getState().commit((doc) => deleteItems(doc, removable));
  useStore.getState().patchUi({ selection: [], selectedVertex: null });
}

function round1(value: number): number {
  return Math.round(value * 100) / 100;
}
