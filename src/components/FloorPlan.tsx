import { useEffect, useRef, useState } from "react";
import { CHAIR_DEPTH, CHAIR_WIDTH, type ChairPlacement } from "../lib/chairs";
import { aabbOf, alignmentAdjust, insertOnNearestEdge, snapAngle, snapValue, type Guide } from "../lib/geometry";
import { groupIdForPerson } from "../lib/pack";
import { tableLabelLayout } from "../lib/tableLabels";
import { TableName } from "./TableName";
import { niceScaleFeet } from "../lib/units";
import { groupDisplayName } from "../model/guests";
import { hoverTableTitle, seatingSummary } from "../model/seating";
import { clientToWorld, fitView, zoomAt } from "../lib/view";
import { boundaryFrame, itemBox, stageSize, tableBox } from "../model/measure";
import { addWall, chairsFor, moveVertex, placeAt, rotateItem, setTableNumber, translateItems } from "../model/ops";
import type { ProjectDocument, TableItem, Underlay, Vec, VenueElement } from "../model/types";
import { useStore, type Viewport } from "../state/store";

type Tip = { kind: "table"; id: string; x: number; y: number } | { kind: "chair"; id: string; chair: number; x: number; y: number };

type Preview =
  | { kind: "move"; ids: string[]; dx: number; dy: number; guides: Guide[] }
  | { kind: "rotate"; id: string; rotation: number }
  | { kind: "vertex"; index: number; x: number; y: number }
  | { kind: "marquee"; x0: number; y0: number; x1: number; y1: number }
  | { kind: "underlay"; dx: number; dy: number };

interface Gesture {
  kind: Preview["kind"] | "pan" | "seat";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startWorld: Vec;
  startView: Viewport;
  ids: string[];
  moved: boolean;
  marqueeOrigin?: Vec;
  vertex?: number;
  rotate?: { id: string; cx: number; cy: number; startAngle: number; startRotation: number };
  /** null grabs the table body. A string grabs that group. "" is an empty chair. */
  seatTarget?: string | null;
}

type PressHit = { key: string; objectId: string | null; chairIndex: number | null };

/**
 * Identity of the element under the cursor at pointerdown.
 * The table top is painted over the inner half of each chair, so a Select-mode
 * press can report the table even when the pointer is on a chair. Look through
 * the stack for that chair before treating the press as the table body.
 */
function describePress(target: Element, clientX: number, clientY: number): PressHit {
  let chair: Element | null = target.closest?.("[data-chair]") ?? null;
  if (!chair && typeof document.elementsFromPoint === "function") {
    for (const node of document.elementsFromPoint(clientX, clientY)) {
      if (!(node instanceof Element)) continue;
      const found = node.closest("[data-chair]");
      if (found) {
        chair = found;
        break;
      }
    }
  }
  const host = chair ?? target.closest?.("[data-id]") ?? null;
  const objectId = host?.getAttribute("data-id") ?? null;
  const chairIndex = chair ? Number(chair.getAttribute("data-chair")) : null;
  return { key: `${objectId ?? ""}:${chairIndex ?? ""}`, objectId, chairIndex };
}

export function FloorPlan() {
  const svgRef = useRef<SVGSVGElement>(null);
  const doc = useStore((state) => state.doc);
  const ui = useStore((state) => state.ui);
  const [preview, setPreviewState] = useState<Preview | null>(null);
  const previewRef = useRef<Preview | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number; panX: number; panY: number; midX: number; midY: number } | null>(null);
  /** Target from pointerdown. Pointer capture retargets later events to the svg, so dblclick cannot see the chair. */
  const pressHit = useRef<PressHit | null>(null);
  const lastClick = useRef<(PressHit & { at: number; x: number; y: number }) | null>(null);
  const handledDoubleAt = useRef(0);
  const space = useRef(false);
  const fitted = useRef<string | null>(null);
  const [hover, setHover] = useState<Vec | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  const setPreview = (next: Preview | null) => {
    previewRef.current = next;
    setPreviewState(next);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(() => {
      const rect = svg.getBoundingClientRect();
      useStore.getState().patchUi({ canvasSize: { w: rect.width, h: rect.height } });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (ui.canvasSize.w < 20 || ui.canvasSize.h < 20) return;
    if (fitted.current === doc.id) return;
    fitted.current = doc.id;
    useStore.getState().patchUi({ viewport: fitView(doc.boundary, ui.canvasSize.w, ui.canvasSize.h) });
  }, [doc.id, doc.boundary, ui.canvasSize.w, ui.canvasSize.h]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const view = useStore.getState().ui.viewport;
      const rect = svg.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.08 : 1 / 1.08;
      useStore.getState().patchUi({
        viewport: zoomAt(view, event.clientX - rect.left, event.clientY - rect.top, view.zoom * factor),
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space") space.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") space.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const view = ui.viewport;

  function onPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    svg.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size >= 2) {
      gesture.current = null;
      pressHit.current = null;
      setPreview(null);
      const pts = [...pointers.current.values()];
      const viewNow = useStore.getState().ui.viewport;
      pinch.current = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        zoom: viewNow.zoom,
        panX: viewNow.panX,
        panY: viewNow.panY,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      return;
    }
    if (pinch.current) return;
    const state = useStore.getState();
    // A group highlight belongs to the guest list. Any press on the plan dismisses it.
    if (state.ui.selectedGroupId) state.patchUi({ selectedGroupId: null });
    const point = clientToWorld(svg, event.clientX, event.clientY, state.ui.viewport);
    const target = event.target as Element;
    pressHit.current = event.button === 0 && target instanceof Element ? describePress(target, event.clientX, event.clientY) : null;
    const handle = target.closest("[data-handle]")?.getAttribute("data-handle");
    const vertexAttr = target.closest("[data-vertex]")?.getAttribute("data-vertex");
    const id = target.closest("[data-id]")?.getAttribute("data-id");
    const role = target.closest("[data-role]")?.getAttribute("data-role");
    const locked = state.doc.settings.layoutLocked;
    const panning = state.ui.tool === "pan" || event.button === 1 || space.current;

    if (state.ui.tool === "calibrate" && state.doc.underlay && !panning) {
      if (state.ui.calibratePoints.length < 2) {
        state.patchUi({ calibratePoints: [...state.ui.calibratePoints, point] });
      }
      return;
    }
    if (state.ui.tool === "place" && state.ui.placeKind && !panning) {
      const grid = state.doc.settings.gridSize;
      const placed = placeAt(state.doc, state.ui.placeKind, {
        x: snapValue(point.x, grid, state.doc.settings.snap),
        y: snapValue(point.y, grid, state.doc.settings.snap),
      });
      state.commit(() => placed.doc);
      state.patchUi({ selection: [placed.id], tool: "select", mode: "layout", placeKind: null, selectedVertex: null });
      return;
    }
    if (state.ui.tool === "wall" && !panning) {
      if (!state.ui.wallStart) {
        state.patchUi({ wallStart: point });
      } else {
        const wall = addWall(state.doc, state.ui.wallStart, point);
        state.commit(() => wall.doc);
        state.patchUi({ wallStart: null, selection: [wall.id], tool: "select", mode: "layout" });
      }
      return;
    }
    if (panning) {
      gesture.current = {
        kind: "pan",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWorld: point,
        startView: state.ui.viewport,
        ids: [],
        moved: false,
      };
      return;
    }
    if (state.ui.mode === "number" && id && state.doc.tables.some((table) => table.id === id)) {
      const requested = state.ui.numberNext;
      const tables = setTableNumber(state.doc, id, requested).tables;
      const assigned = tables.find((table) => table.id === id)?.number;
      state.commit((current) => setTableNumber(current, id, requested));
      state.patchUi({
        selection: [id],
        selectedVertex: null,
        numberNext: assigned === 0 ? 1 : (assigned ?? requested) + 1,
      });
      return;
    }
    if (handle === "rotate" && id) {
      const box = itemBox(state.doc, id);
      if (!box) return;
      state.patchUi({ selection: [id], selectedVertex: null });
      gesture.current = {
        kind: "rotate",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWorld: point,
        startView: state.ui.viewport,
        ids: [id],
        moved: false,
        rotate: {
          id,
          cx: box.x,
          cy: box.y,
          startAngle: Math.atan2(point.y - box.y, point.x - box.x),
          startRotation: box.rotation,
        },
      };
      return;
    }
    if (vertexAttr !== null && vertexAttr !== undefined && !locked) {
      const index = Number(vertexAttr);
      state.patchUi({ selection: ["boundary"], selectedVertex: index });
      gesture.current = {
        kind: "vertex",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWorld: point,
        startView: state.ui.viewport,
        ids: ["boundary"],
        moved: false,
        vertex: index,
      };
      return;
    }
    if (id && id !== "boundary") {
      const isTable = state.doc.tables.some((table) => table.id === id);
      if (state.ui.mode === "assign" && isTable && event.button === 0 && !panning && state.ui.tool !== "pan") {
        const chair = target.closest("[data-chair]");
        state.patchUi({ selection: [id], selectedVertex: null });
        gesture.current = {
          kind: "seat",
          pointerId: event.pointerId,
          startClientX: event.clientX,
          startClientY: event.clientY,
          startWorld: point,
          startView: state.ui.viewport,
          ids: [id],
          moved: false,
          seatTarget: chair ? chair.getAttribute("data-group") ?? "" : null,
        };
        return;
      }
      const selection = state.ui.selection;
      let nextSelection = selection;
      const additive = event.shiftKey || event.metaKey || event.ctrlKey || state.ui.multiSelect;
      if (additive) nextSelection = selection.includes(id) ? selection.filter((item) => item !== id) : [...selection, id];
      else if (!selection.includes(id)) nextSelection = [id];
      state.patchUi({ selection: nextSelection, selectedVertex: null });
      if (!locked && event.button === 0 && nextSelection.includes(id) && id !== "underlay") {
        const ids = [id, ...nextSelection.filter((item) => item !== id)];
        gesture.current = {
          kind: "move",
          pointerId: event.pointerId,
          startClientX: event.clientX,
          startClientY: event.clientY,
          startWorld: point,
          startView: state.ui.viewport,
          ids,
          moved: false,
        };
      }
      if (!locked && id === "underlay" && state.doc.underlay && !state.doc.underlay.locked) {
        gesture.current = {
          kind: "underlay",
          pointerId: event.pointerId,
          startClientX: event.clientX,
          startClientY: event.clientY,
          startWorld: point,
          startView: state.ui.viewport,
          ids: ["underlay"],
          moved: false,
        };
      }
      return;
    }
    if (id === "boundary") {
      state.patchUi({ selection: ["boundary"], selectedVertex: null });
      return;
    }
    const underlaySelected =
      state.ui.selection.length === 1 &&
      state.ui.selection[0] === "underlay" &&
      state.doc.underlay &&
      !state.doc.underlay.locked &&
      !locked;
    if (underlaySelected) {
      gesture.current = {
        kind: "underlay",
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWorld: point,
        startView: state.ui.viewport,
        ids: ["underlay"],
        moved: false,
      };
      return;
    }
    if (!event.shiftKey && role !== "keep-selection") {
      state.patchUi({ selection: [], selectedVertex: null });
    }
    gesture.current = {
      kind: "marquee",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startWorld: point,
      startView: state.ui.viewport,
      ids: [],
      moved: false,
      marqueeOrigin: point,
    };
  }

  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    if (pointers.current.has(event.pointerId)) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pinch.current && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const rect = svg.getBoundingClientRect();
      const start = pinch.current;
      const zoomed = zoomAt(
        { zoom: start.zoom, panX: start.panX, panY: start.panY },
        start.midX - rect.left,
        start.midY - rect.top,
        start.zoom * (dist / start.dist),
      );
      useStore.getState().patchUi({
        viewport: {
          zoom: zoomed.zoom,
          panX: zoomed.panX + (midX - start.midX),
          panY: zoomed.panY + (midY - start.midY),
        },
      });
      return;
    }
    const state = useStore.getState();
    const point = clientToWorld(svg, event.clientX, event.clientY, state.ui.viewport);
    if (state.ui.tool === "wall" || state.ui.tool === "calibrate") setHover(point);
    if (!gesture.current?.moved) updateTip(event, svg);
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    // A chair press in Select mode otherwise starts a table drag. A few pixels of
    // double-click wobble would move the chair away and the second click would miss it.
    const slop = pressHit.current?.chairIndex != null ? 8 : 3;
    const moved = Math.hypot(event.clientX - current.startClientX, event.clientY - current.startClientY) > slop;
    if (moved) current.moved = true;
    if (!current.moved) return;
    if (current.kind === "seat") {
      if (!useStore.getState().ui.seatDrag && current.seatTarget !== "") {
        const groupId = current.seatTarget;
        state.patchUi({
          seatDrag: groupId
            ? {
                kind: "seated-group",
                id: groupId,
                sourceTableId: current.ids[0],
                x: event.clientX,
                y: event.clientY,
                overId: null,
                overKind: null,
              }
            : { kind: "table", id: current.ids[0], x: event.clientX, y: event.clientY, overId: null, overKind: null },
        });
      }
      return;
    }
    if (current.kind === "pan") {
      state.patchUi({
        viewport: {
          ...current.startView,
          panX: current.startView.panX + (event.clientX - current.startClientX),
          panY: current.startView.panY + (event.clientY - current.startClientY),
        },
      });
      return;
    }
    if (current.kind === "marquee") {
      const origin = current.marqueeOrigin ?? current.startWorld;
      setPreview({ kind: "marquee", x0: origin.x, y0: origin.y, x1: point.x, y1: point.y });
      return;
    }
    if (current.kind === "vertex" && current.vertex !== undefined) {
      const grid = state.doc.settings.gridSize;
      setPreview({
        kind: "vertex",
        index: current.vertex,
        x: snapValue(point.x, grid, state.doc.settings.snap),
        y: snapValue(point.y, grid, state.doc.settings.snap),
      });
      return;
    }
    if (current.kind === "rotate" && current.rotate) {
      const info = current.rotate;
      const angle = Math.atan2(point.y - info.cy, point.x - info.cx);
      const rotation = snapAngle(
        info.startRotation + ((angle - info.startAngle) * 180) / Math.PI,
        15,
        state.doc.settings.snap,
      );
      setPreview({ kind: "rotate", id: info.id, rotation });
      return;
    }
    if (current.kind === "move" || current.kind === "underlay") {
      let dx = point.x - current.startWorld.x;
      let dy = point.y - current.startWorld.y;
      const guides: Guide[] = [];
      if (current.kind === "move") {
        const primary = itemBox(state.doc, current.ids[0]);
        if (primary) {
          const grid = state.doc.settings.gridSize;
          if (state.doc.settings.snap) {
            dx += snapValue(primary.x + dx, grid, true) - (primary.x + dx);
            dy += snapValue(primary.y + dy, grid, true) - (primary.y + dy);
          }
          const bounds = aabbOf({ ...primary, x: primary.x + dx, y: primary.y + dy });
          const others = [...state.doc.tables, ...state.doc.elements]
            .map((item) => item.id)
            .filter((id) => !current.ids.includes(id))
            .map((id) => itemBox(state.doc, id))
            .filter((box): box is NonNullable<typeof box> => box !== null)
            .map((box) => aabbOf(box));
          const frame = boundaryFrame(state.doc.boundary);
          others.push({ minX: frame.minX, minY: frame.minY, maxX: frame.maxX, maxY: frame.maxY });
          const adjust = alignmentAdjust(bounds, others, 8 / state.ui.viewport.zoom);
          dx += adjust.dx;
          dy += adjust.dy;
          guides.push(...adjust.guides);
        }
      }
      setPreview(current.kind === "underlay" ? { kind: "underlay", dx, dy } : { kind: "move", ids: current.ids, dx, dy, guides });
    }
  }

  function onPointerUp(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) {
      // Place, and a locked Select click, never start a drag gesture. The click still counts.
      if (!current) noteClick(event, false);
      else pressHit.current = null;
      return;
    }
    const moved = current.moved;
    gesture.current = null;
    const snap = previewRef.current;
    setPreview(null);
    if (current.kind === "seat") {
      if (!moved && svg) updateTip(event, svg);
      noteClick(event, moved);
      return;
    }
    if (svg && !moved) updateTip(event, svg);
    else setTip(null);
    noteClick(event, moved);
    if (!moved || !snap) return;
    const store = useStore.getState();
    if (snap.kind === "move") store.commit((currentDoc) => translateItems(currentDoc, snap.ids, snap.dx, snap.dy));
    if (snap.kind === "underlay") store.commit((currentDoc) => translateItems(currentDoc, ["underlay"], snap.dx, snap.dy));
    if (snap.kind === "rotate") store.commit((currentDoc) => rotateItem(currentDoc, snap.id, snap.rotation));
    if (snap.kind === "vertex") store.commit((currentDoc) => moveVertex(currentDoc, snap.index, { x: snap.x, y: snap.y }));
    if (snap.kind === "marquee") {
      const minX = Math.min(snap.x0, snap.x1);
      const maxX = Math.max(snap.x0, snap.x1);
      const minY = Math.min(snap.y0, snap.y1);
      const maxY = Math.max(snap.y0, snap.y1);
      if (maxX - minX < 0.4 && maxY - minY < 0.4) return;
      const ids = selectableIds(store.doc).filter((id) => {
        const box = itemBox(store.doc, id);
        return box !== null && box.x >= minX && box.x <= maxX && box.y >= minY && box.y <= maxY;
      });
      store.patchUi({ selection: ids });
    }
  }

  function updateTip(event: React.PointerEvent, svg: SVGSVGElement) {
    const target = event.target as Element;
    const chairEl = target.closest("[data-chair]");
    const host = chairEl ?? target.closest("[data-id]");
    const id = host?.getAttribute("data-id") ?? "";
    const rect = svg.getBoundingClientRect();
    const point = { x: event.clientX - rect.left + 14, y: event.clientY - rect.top + 16 };
    if (chairEl && id) {
      setTip({ kind: "chair", id, chair: Number(chairEl.getAttribute("data-chair")), ...point });
      return;
    }
    if (id && useStore.getState().doc.tables.some((table) => table.id === id)) {
      setTip({ kind: "table", id, ...point });
      return;
    }
    if (event.pointerType !== "touch") setTip(null);
  }

  function noteClick(event: React.PointerEvent<SVGSVGElement>, moved: boolean) {
    const hit = pressHit.current;
    pressHit.current = null;
    const state = useStore.getState();
    const opens = state.ui.mode === "assign" || (state.ui.mode === "layout" && state.ui.tool === "select");
    if (!hit || moved || event.button !== 0 || !opens) {
      lastClick.current = null;
      return;
    }
    const now = performance.now();
    const prev = lastClick.current;
    const repeat =
      prev !== null &&
      prev.key === hit.key &&
      now - prev.at <= 350 &&
      Math.hypot(event.clientX - prev.x, event.clientY - prev.y) <= 5;
    if (!repeat) {
      lastClick.current = { ...hit, at: now, x: event.clientX, y: event.clientY };
      return;
    }
    lastClick.current = null;
    handledDoubleAt.current = now;
    applyDoubleClick(hit, event.clientX, event.clientY);
  }

  function applyDoubleClick(hit: PressHit, clientX: number, clientY: number) {
    const svg = svgRef.current;
    const state = useStore.getState();
    if (hit.chairIndex !== null && hit.objectId) {
      const table = state.doc.tables.find((item) => item.id === hit.objectId);
      const personId = table?.guestIds[hit.chairIndex];
      const groupId = personId ? groupIdForPerson(state.doc, personId) : null;
      if (groupId) state.patchUi({ editingGroupId: groupId });
      return;
    }
    if (hit.objectId === "boundary") {
      if (!svg || state.ui.mode !== "layout" || state.ui.tool !== "select" || state.doc.settings.layoutLocked) return;
      const point = clientToWorld(svg, clientX, clientY, state.ui.viewport);
      state.commit((current) => {
        const next = insertOnNearestEdge(current.boundary, point, 1.5);
        return next ? { ...current, boundary: next } : current;
      });
      return;
    }
    if (hit.objectId) {
      state.patchUi({
        propertiesCollapsed: false,
        sheetOpen: true,
        selection: state.ui.selection.includes(hit.objectId) ? state.ui.selection : [hit.objectId],
      });
    }
  }

  function onDoubleClick(event: React.MouseEvent<SVGSVGElement>) {
    if (performance.now() - handledDoubleAt.current < 400) return;
    const svg = svgRef.current;
    const state = useStore.getState();
    if (!svg) return;
    const opens = state.ui.mode === "assign" || (state.ui.mode === "layout" && state.ui.tool === "select");
    if (!opens) return;
    const target = event.target as Element;
    const chair = target.closest("[data-chair]");
    if (chair) {
      const tableId = chair.getAttribute("data-id") ?? "";
      const index = Number(chair.getAttribute("data-chair"));
      const table = state.doc.tables.find((item) => item.id === tableId);
      const personId = table?.guestIds[index];
      const groupId = personId ? groupIdForPerson(state.doc, personId) : null;
      if (groupId) state.patchUi({ editingGroupId: groupId });
      return;
    }
    const id = target.closest("[data-id]")?.getAttribute("data-id");
    if (id && id !== "boundary") {
      state.patchUi({ propertiesCollapsed: false, sheetOpen: true, selection: state.ui.selection.includes(id) ? state.ui.selection : [id] });
      return;
    }
    if (state.doc.settings.layoutLocked || id !== "boundary") return;
    const point = clientToWorld(svg, event.clientX, event.clientY, state.ui.viewport);
    state.commit((current) => {
      const next = insertOnNearestEdge(current.boundary, point, 1.5);
      return next ? { ...current, boundary: next } : current;
    });
  }

  const visualDoc = applyPreview(doc, preview);
  const boundary = visualDoc.boundary;
  const points = boundary.map((point) => `${point.x},${point.y}`).join(" ");
  const grid = gridLines(view, ui.canvasSize.w, ui.canvasSize.h, doc.settings.gridSize);
  const selected = new Set(ui.selection);
  const scaleFeet = niceScaleFeet(view.zoom);
  const hotGroup =
    tip?.kind === "chair" ? groupIdForPerson(visualDoc, visualDoc.tables.find((item) => item.id === tip.id)?.guestIds[tip.chair] ?? "") : null;
  const selectedGroup = ui.selectedGroupId ? visualDoc.groups.find((group) => group.id === ui.selectedGroupId) : undefined;
  const pickedGroup = selectedGroup?.tableId ? selectedGroup.id : null;

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`floor-svg${ui.tool === "place" || ui.tool === "wall" || ui.tool === "calibrate" ? " placing" : ""}${ui.tool === "pan" ? " panning" : ""}`}
        role="application"
        aria-label="Floor plan"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        <rect className="catch" width="100%" height="100%" fill="transparent" />
        <g transform={`translate(${view.panX} ${view.panY}) scale(${view.zoom})`}>
          {visualDoc.underlay && !visualDoc.underlay.hidden && visualDoc.underlay.above === false && (
            <TraceImage underlay={visualDoc.underlay} />
          )}
          <polygon data-role="floor" points={points} className="floor" />
          <polyline data-id="boundary" points={`${points} ${boundary[0].x},${boundary[0].y}`} className="boundary-hit" />
          {doc.settings.showGrid && (
            <g clipPath="url(#room-clip)" pointerEvents="none" className="grid">
              {grid.xs.map((x) => (
                <line key={`vx${x}`} x1={x} y1={grid.minY} x2={x} y2={grid.maxY} className={major(x) ? "major" : ""} />
              ))}
              {grid.ys.map((y) => (
                <line key={`hy${y}`} x1={grid.minX} y1={y} x2={grid.maxX} y2={y} className={major(y) ? "major" : ""} />
              ))}
            </g>
          )}
          <defs>
            <clipPath id="room-clip">
              <polygon points={points} />
            </clipPath>
          </defs>
          {visualDoc.elements.map((element) => (
            <ElementView key={element.id} element={element} zoom={view.zoom} active={selected.has(element.id)} />
          ))}
          {visualDoc.tables.map((table) => (
            <TableView
              key={table.id}
              table={table}
              doc={visualDoc}
              zoom={view.zoom}
              active={selected.has(table.id)}
              hotTable={tip?.kind === "table" && tip.id === table.id}
              hotGroup={hotGroup}
              hotChair={tip?.kind === "chair" && tip.id === table.id ? tip.chair : null}
              pickedGroup={pickedGroup}
              drop={ui.seatDrag?.overKind === "table" && ui.seatDrag.overId === table.id}
            />
          ))}
          <polygon points={points} className="boundary" pointerEvents="none" />
          {visualDoc.underlay && !visualDoc.underlay.hidden && visualDoc.underlay.above !== false && (
            <TraceImage underlay={visualDoc.underlay} />
          )}
          {selected.has("boundary") &&
            boundary.map((point, index) => (
              <circle
                key={`v${index}`}
                data-id="boundary"
                data-vertex={index}
                cx={point.x}
                cy={point.y}
                r={7 / view.zoom}
                className={ui.selectedVertex === index ? "vertex active" : "vertex"}
              />
            ))}
          {preview?.kind === "move" &&
            preview.guides.map((guide, index) =>
              guide.axis === "x" ? (
                <line key={index} x1={guide.at} x2={guide.at} y1={guide.from} y2={guide.to} className="guide" />
              ) : (
                <line key={index} y1={guide.at} y2={guide.at} x1={guide.from} x2={guide.to} className="guide" />
              ),
            )}
          {ui.wallStart && hover && <line x1={ui.wallStart.x} y1={ui.wallStart.y} x2={hover.x} y2={hover.y} className="guide" />}
          {ui.tool === "calibrate" &&
            ui.calibratePoints.map((point, index) => (
              <circle key={`cal${index}`} cx={point.x} cy={point.y} r={6 / view.zoom} className="cal-point" />
            ))}
          {preview?.kind === "marquee" && (
            <rect
              x={Math.min(preview.x0, preview.x1)}
              y={Math.min(preview.y0, preview.y1)}
              width={Math.abs(preview.x1 - preview.x0)}
              height={Math.abs(preview.y1 - preview.y0)}
              className="marquee"
            />
          )}
          {[...selected].map((id) => {
            const box = itemBox(visualDoc, id);
            if (!box) return null;
            const bounds = aabbOf(box);
            return (
              <rect
                key={`sel${id}`}
                x={bounds.minX}
                y={bounds.minY}
                width={bounds.maxX - bounds.minX}
                height={bounds.maxY - bounds.minY}
                className="selection-box"
                pointerEvents="none"
              />
            );
          })}
        </g>
      </svg>
      <div className="scalebar" style={{ width: Math.max(48, scaleFeet * view.zoom) }}>
        <span>
          {scaleFeet} ft
          {doc.settings.layoutLocked ? " · locked" : ""}
        </span>
        <i />
      </div>
      <SummaryBar />
      {ui.mode === "number" && (
        <div className="mode-banner">
          <span>Click tables in order. Next number is {ui.numberNext}.</span>
          <button type="button" className="banner-exit" onClick={() => useStore.getState().patchUi({ mode: "layout", tool: "select" })}>
            Done
          </button>
          <label className="check">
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
        </div>
      )}
      <ModeChip />
      {tip && <PlanTip tip={tip} doc={visualDoc} />}
      {ui.tool === "place" && <div className="mode-banner">Click the plan to place it. Esc cancels.</div>}
      {ui.tool === "wall" && <div className="mode-banner">Click the start of the wall, then the end.</div>}
      {ui.tool === "calibrate" && (
        <div className="mode-banner">
          {ui.calibratePoints.length === 0 ? "Click the first point of a known distance." : "Click the second point."}
        </div>
      )}
    </div>
  );
}

function ModeChip() {
  const ui = useStore((state) => state.ui);
  const cancelTool = () => useStore.getState().patchUi({ tool: "select", placeKind: null, wallStart: null, calibratePoints: [] });
  if (ui.mode === "number") {
    return (
      <div className="mode-chip">
        <span>Number {ui.numberNext}</span>
        <label className="check">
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
        <button type="button" onClick={() => useStore.getState().patchUi({ mode: "layout", tool: "select" })}>
          Done
        </button>
      </div>
    );
  }
  if (ui.tool !== "place" && ui.tool !== "wall" && ui.tool !== "calibrate") return null;
  const label = ui.tool === "wall" ? "Wall" : ui.tool === "calibrate" ? "Scale" : "Place";
  return (
    <div className="mode-chip">
      <span>{label}</span>
      <button type="button" onClick={cancelTool}>
        Done
      </button>
    </div>
  );
}

function major(value: number): boolean {
  return Math.abs(value / 5 - Math.round(value / 5)) < 0.001;
}

function gridLines(view: Viewport, width: number, height: number, step: number) {
  const minX = (0 - view.panX) / view.zoom;
  const maxX = (width - view.panX) / view.zoom;
  const minY = (0 - view.panY) / view.zoom;
  const maxY = (height - view.panY) / view.zoom;
  const xs: number[] = [];
  const ys: number[] = [];
  if (!(step > 0) || width === 0) return { xs, ys, minX, maxX, minY, maxY };
  const startX = Math.floor(minX / step) * step;
  const startY = Math.floor(minY / step) * step;
  for (let x = startX; x <= maxX + step; x += step) xs.push(Math.round(x * 1000) / 1000);
  for (let y = startY; y <= maxY + step; y += step) ys.push(Math.round(y * 1000) / 1000);
  return { xs, ys, minX, maxX, minY, maxY };
}

function selectableIds(doc: ProjectDocument): string[] {
  return [...doc.tables.map((table) => table.id), ...doc.elements.map((element) => element.id)];
}

function applyPreview(doc: ProjectDocument, preview: Preview | null): ProjectDocument {
  if (!preview) return doc;
  if (preview.kind === "move") return translateItems(doc, preview.ids, preview.dx, preview.dy);
  if (preview.kind === "underlay") return translateItems(doc, ["underlay"], preview.dx, preview.dy);
  if (preview.kind === "rotate") return rotateItem(doc, preview.id, preview.rotation);
  if (preview.kind === "vertex") return moveVertex(doc, preview.index, { x: preview.x, y: preview.y });
  return doc;
}

function TableView({
  table,
  doc,
  zoom,
  active,
  hotTable,
  hotGroup,
  hotChair,
  pickedGroup,
  drop,
}: {
  table: TableItem;
  doc: ProjectDocument;
  zoom: number;
  active: boolean;
  hotTable: boolean;
  hotGroup: string | null;
  hotChair: number | null;
  pickedGroup: string | null;
  drop: boolean;
}) {
  const box = tableBox(table);
  const over = table.guestIds.length > table.maxCapacity;
  const chairs = chairsFor(table);
  const labels = tableLabelLayout({
    shape: table.shape,
    width: table.width,
    height: table.height,
    name: table.name,
    number: table.number,
    oneSided: table.oneSided,
    seated: table.guestIds.length,
    maxCapacity: table.maxCapacity,
    zoom,
  });
  const hot = hotTable;
  return (
    <g data-id={table.id} className={active ? "is-active" : undefined} transform={`translate(${table.x} ${table.y}) rotate(${table.rotation})`}>
      {table.shape === "round" ? (
        <circle r={box.width / 2 + 1.5} fill="transparent" />
      ) : (
        <rect x={-box.width / 2 - 1.2} y={-box.height / 2 - 1.2} width={box.width + 2.4} height={box.height + 2.4} fill="transparent" />
      )}
      <circle className="table-target" r={box.width / 2 + 3.2} fill="transparent" />
      {chairs.map((chair) => {
        const personId = table.guestIds[chair.index];
        const groupId = personId ? groupIdForPerson(doc, personId) : null;
        const inGroup = Boolean(groupId && groupId === hotGroup);
        const picked = Boolean(groupId && groupId === pickedGroup);
        return (
          <ChairGlyph
            key={chair.index}
            tableId={table.id}
            chair={chair}
            groupId={groupId}
            hot={inGroup || chair.index === hotChair}
            picked={picked}
          />
        );
      })}
      {table.shape === "round" && <circle r={table.width / 2} className={topClass(over, hot, drop)} />}
      {table.shape === "oval" && <ellipse rx={table.width / 2} ry={table.height / 2} className={topClass(over, hot, drop)} />}
      {table.shape === "rect" && (
        <rect x={-table.width / 2} y={-table.height / 2} width={table.width} height={table.height} rx={0.08} className={topClass(over, hot, drop)} />
      )}
      <g className="table-labels" transform={`rotate(${-table.rotation})`} pointerEvents="none">
        <TableName labels={labels} />
        {labels.numberText && (
          <text className="table-number" x={labels.numberX} y={labels.numberY} fontSize={labels.numberSize}>
            {labels.numberText}
          </text>
        )}
        <text className={labels.countOver ? "table-count over" : "table-count"} x={labels.countX} y={labels.countY} fontSize={labels.countSize}>
          {labels.countText}
        </text>
      </g>
      {active && (
        <g>
          <line className="handle-stem" x1={0} y1={-box.height / 2} x2={0} y2={-box.height / 2 - 1.3} />
          <circle data-id={table.id} data-handle="rotate" cx={0} cy={-box.height / 2 - 1.3} r={7 / zoom} className="rotate-handle" />
        </g>
      )}
    </g>
  );
}

function topClass(over: boolean, hot: boolean, drop: boolean): string {
  return ["table-top", over ? "over" : "", hot ? "hot" : "", drop ? "drop" : ""].filter(Boolean).join(" ");
}

function SummaryBar() {
  const doc = useStore((state) => state.doc);
  const summary = seatingSummary(doc);
  return (
    <div className="summary-bar" aria-label="Seating summary">
      <span>{summary.guests} guests</span>
      <span>{summary.seated} seated</span>
      <span>{summary.unassigned} unassigned</span>
      <span className={summary.overCapacity > 0 ? "over" : ""}>
        {summary.overCapacity} over capacity
      </span>
    </div>
  );
}

function ChairGlyph({
  tableId,
  chair,
  groupId,
  hot,
  picked,
}: {
  tableId: string;
  chair: ChairPlacement;
  groupId: string | null;
  hot: boolean;
  picked: boolean;
}) {
  const w = CHAIR_WIDTH;
  const d = CHAIR_DEPTH;
  return (
    <g
      data-id={tableId}
      data-chair={chair.index}
      data-group={groupId ?? ""}
      className={["chair", chair.occupied ? "occupied" : "", hot ? "hot" : "", picked ? "picked" : ""].filter(Boolean).join(" ")}
      transform={`translate(${chair.x} ${chair.y}) rotate(${chair.rotation + 90})`}
    >
      <circle className="chair-target" r={Math.max(w, d) * 1.15} fill="transparent" />
      <rect x={-w / 2} y={-d * 0.15} width={w} height={d * 0.62} rx={0.18} />
      <path d={`M ${-w / 2} ${-d * 0.05} Q 0 ${-d * 0.62} ${w / 2} ${-d * 0.05}`} />
    </g>
  );
}

function PlanTip({ tip, doc }: { tip: Tip; doc: ProjectDocument }) {
  const table = doc.tables.find((item) => item.id === tip.id);
  if (!table) return null;
  if (tip.kind === "table") {
    const people = table.guestIds.map((id) => doc.people.find((person) => person.id === id)?.full).filter(Boolean);
    return (
      <div className="plan-tip" style={{ left: tip.x, top: tip.y }}>
        <strong>{hoverTableTitle(table)}</strong>
        <span>
          {people.length} guest{people.length === 1 ? "" : "s"}
          {table.maxCapacity ? ` · max ${table.maxCapacity}` : ""}
        </span>
        {people.length > 0 && <span>{people.join(", ")}</span>}
      </div>
    );
  }
  const personId = table.guestIds[tip.chair];
  const person = doc.people.find((item) => item.id === personId);
  const group = person ? doc.groups.find((item) => item.id === person.groupId || item.memberIds.includes(person.id)) : undefined;
  return (
    <div className="plan-tip" style={{ left: tip.x, top: tip.y }}>
      <strong>{person ? person.full : "Unassigned"}</strong>
      {group && <span>{groupDisplayName(doc, group)}</span>}
    </div>
  );
}

function ElementView({ element, zoom, active }: { element: VenueElement; zoom: number; active: boolean }) {
  if (element.kind === "wall") {
    return (
      <g data-id={element.id}>
        <line x1={element.x1} y1={element.y1} x2={element.x2} y2={element.y2} className="wall-hit" />
        <line x1={element.x1} y1={element.y1} x2={element.x2} y2={element.y2} className="wall" pointerEvents="none" />
      </g>
    );
  }
  const rotate = `translate(${element.x} ${element.y}) rotate(${element.rotation})`;
  const hit = sizeOf(element);
  return (
    <g data-id={element.id} className={active ? "is-active" : undefined} transform={rotate}>
      <rect x={-hit.width / 2} y={-hit.height / 2} width={hit.width} height={hit.height} fill="transparent" />
      {element.kind === "danceFloor" && element.shape === "circle" && <circle r={element.width / 2} className="dance" />}
      {element.kind === "danceFloor" && element.shape === "rect" && (
        <rect x={-element.width / 2} y={-element.height / 2} width={element.width} height={element.height} className="dance" />
      )}
      {element.kind === "stage" && <StageGraphic element={element} />}
      {element.kind === "bar" && (
        <>
          <rect x={-element.width / 2} y={-element.height / 2} width={element.width} height={element.height} rx={0.08} className="bar" />
          <text className="bar-label" fontSize={Math.max(0.7, 12 / zoom)} pointerEvents="none">
            {element.label}
          </text>
        </>
      )}
      {element.kind === "door" && <DoorGraphic width={element.width} double={element.double} />}
      {element.kind === "window" && <WindowGraphic width={element.width} />}
      {element.kind === "pillar" &&
        (element.shape === "round" ? (
          <circle r={element.size / 2} className="pillar" />
        ) : (
          <>
            <rect x={-element.size / 2} y={-element.size / 2} width={element.size} height={element.size} className="pillar" />
            <circle r={element.size * 0.28} className="pillar-core" pointerEvents="none" />
          </>
        ))}
      {element.kind === "label" && (
        <text className="plan-label" fontSize={element.fontSize}>
          {element.text}
        </text>
      )}
      {active && element.kind !== "label" && (
        <circle data-id={element.id} data-handle="rotate" cx={0} cy={-sizeOf(element).height / 2 - 1.2} r={7 / zoom} className="rotate-handle" />
      )}
    </g>
  );
}

function sizeOf(element: Exclude<VenueElement, { kind: "wall" }>): { width: number; height: number } {
  if (element.kind === "danceFloor") return { width: element.width, height: element.shape === "circle" ? element.width : element.height };
  if (element.kind === "stage") return stageSize(element);
  if (element.kind === "bar") return { width: element.width, height: element.height };
  if (element.kind === "door" || element.kind === "window") return { width: element.width, height: 0.8 };
  if (element.kind === "pillar") return { width: element.size, height: element.size };
  return { width: 2, height: element.fontSize };
}

function StageGraphic({ element }: { element: Extract<VenueElement, { kind: "stage" }> }) {
  const size = stageSize(element);
  const cols = element.mode === "decks" ? element.decksX : 1;
  const rows = element.mode === "decks" ? element.decksY : 1;
  const cellW = size.width / cols;
  const cellH = size.height / rows;
  return (
    <g className="stage-art" pointerEvents="none">
      <rect x={-size.width / 2} y={-size.height / 2} width={size.width} height={size.height} className="stage" />
      {Array.from({ length: cols - 1 }, (_, index) => (
        <line key={`c${index}`} className="stage-line" x1={-size.width / 2 + cellW * (index + 1)} x2={-size.width / 2 + cellW * (index + 1)} y1={-size.height / 2} y2={size.height / 2} />
      ))}
      {Array.from({ length: rows - 1 }, (_, index) => (
        <line key={`r${index}`} className="stage-line" y1={-size.height / 2 + cellH * (index + 1)} y2={-size.height / 2 + cellH * (index + 1)} x1={-size.width / 2} x2={size.width / 2} />
      ))}
      <text className="stage-label" fontSize={Math.min(1.4, cellH * 0.45)}>
        Stage
      </text>
    </g>
  );
}

function DoorGraphic({ width, double }: { width: number; double: boolean }) {
  const leaves = double ? [width / 2, width / 2] : [width];
  let cursor = -width / 2;
  return (
    <g className="door">
      <line x1={-width / 2} x2={width / 2} y1={0} y2={0} className="door-threshold" />
      {leaves.map((leaf, index) => {
        const hinge = cursor;
        const sign = index === 0 ? 1 : -1;
        const closedX = hinge + sign * leaf;
        cursor += leaf;
        return (
          <g key={index}>
            <line x1={hinge} y1={0} x2={hinge} y2={leaf} />
            <path d={`M ${closedX} 0 A ${leaf} ${leaf} 0 0 ${index === 0 ? 1 : 0} ${hinge} ${leaf}`} />
          </g>
        );
      })}
    </g>
  );
}

function WindowGraphic({ width }: { width: number }) {
  return (
    <g className="window">
      <rect x={-width / 2} y={-0.45} width={width} height={0.9} />
      <line x1={-width / 6} x2={-width / 6} y1={-0.45} y2={0.45} />
      <line x1={width / 6} x2={width / 6} y1={-0.45} y2={0.45} />
    </g>
  );
}

function TraceImage({ underlay }: { underlay: Underlay }) {
  const height = underlay.width * (underlay.naturalHeight / Math.max(1, underlay.naturalWidth));
  return (
    <image
      href={underlay.dataUrl}
      x={underlay.x}
      y={underlay.y}
      width={underlay.width}
      height={height}
      opacity={underlay.opacity}
      pointerEvents="none"
    />
  );
}
