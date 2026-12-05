import { layoutChairs } from "../lib/chairs";
import { alignBoxes, distributeBoxes, mirrorBoxes, normDeg, snapToSegments } from "../lib/geometry";
import { assignTableNumber } from "../lib/numbering";
import { defaultTableSize } from "../lib/units";
import { createId } from "./ids";
import { boundarySegments, centroid, elementBox, tableBox } from "./measure";
import type {
  ProjectDocument,
  TableItem,
  TableShape,
  Underlay,
  Vec,
  VenueElement,
} from "./types";

export function withTables(doc: ProjectDocument, tables: TableItem[]): ProjectDocument {
  return { ...doc, tables };
}

export function setTableNumber(doc: ProjectDocument, id: string, requested: number | null): ProjectDocument {
  const tables = assignTableNumber(doc.tables, id, requested);
  if (tables === doc.tables) return doc;
  return withTables(doc, tables as TableItem[]);
}

export function updateTable(doc: ProjectDocument, id: string, patch: Partial<TableItem>): ProjectDocument {
  return withTables(
    doc,
    doc.tables.map((table) => (table.id === id ? normalizeTable({ ...table, ...patch }) : table)),
  );
}

export function changeTableShape(doc: ProjectDocument, id: string, shape: TableShape): ProjectDocument {
  return withTables(
    doc,
    doc.tables.map((table) => {
      if (table.id !== id) return table;
      const next = normalizeTable({ ...table, shape });
      if (shape === "round") {
        const diameter = Math.max(next.width, next.height);
        next.width = diameter;
        next.height = diameter;
      }
      if (shape === "rect" && table.shape !== "rect") next.endChairs = false;
      if (next.sizeFromCapacity) {
        const size = defaultTableSize(shape, next.maxCapacity);
        next.width = size.width;
        next.height = size.height;
      }
      return next;
    }),
  );
}

export function setTableCapacity(
  doc: ProjectDocument,
  id: string,
  patch: { minCapacity?: number; maxCapacity?: number },
): ProjectDocument {
  return withTables(
    doc,
    doc.tables.map((table) => {
      if (table.id !== id) return table;
      let minCapacity = patch.minCapacity ?? table.minCapacity;
      let maxCapacity = patch.maxCapacity ?? table.maxCapacity;
      minCapacity = Math.max(0, Math.round(minCapacity));
      maxCapacity = Math.max(minCapacity, Math.round(maxCapacity));
      const next = normalizeTable({ ...table, minCapacity, maxCapacity });
      if (next.sizeFromCapacity) {
        const size = defaultTableSize(next.shape, next.maxCapacity);
        next.width = size.width;
        next.height = size.height;
      }
      return next;
    }),
  );
}

export function setTableSize(
  doc: ProjectDocument,
  id: string,
  size: { width?: number; height?: number },
): ProjectDocument {
  return withTables(
    doc,
    doc.tables.map((table) => {
      if (table.id !== id) return table;
      const width = size.width ?? table.width;
      const height = table.shape === "round" ? width : (size.height ?? table.height);
      return normalizeTable({ ...table, width, height, sizeFromCapacity: false });
    }),
  );
}

function normalizeTable(table: TableItem): TableItem {
  const minCapacity = Math.max(0, Math.round(table.minCapacity));
  const maxCapacity = Math.max(minCapacity, Math.round(table.maxCapacity));
  let width = Math.max(1, table.width);
  let height = Math.max(1, table.height);
  if (table.shape === "round") {
    const diameter = Math.max(width, height);
    width = diameter;
    height = diameter;
  }
  return { ...table, minCapacity, maxCapacity, width, height, rotation: normDeg(table.rotation) };
}

export function deleteItems(doc: ProjectDocument, ids: string[]): ProjectDocument {
  const idSet = new Set(ids);
  let tables = doc.tables;
  for (const table of doc.tables) {
    if (idSet.has(table.id) && table.number !== null) {
      tables = assignTableNumber(tables, table.id, null) as TableItem[];
    }
  }
  const keptTables = tables.filter((table) => !idSet.has(table.id));
  const keptIds = new Set(keptTables.map((table) => table.id));
  return {
    ...doc,
    tables: keptTables,
    elements: doc.elements.filter((element) => !idSet.has(element.id)),
    groups: doc.groups.map((group) => (group.tableId && !keptIds.has(group.tableId) ? { ...group, tableId: null } : group)),
  };
}

export function duplicateItems(doc: ProjectDocument, ids: string[], offset = 2): { doc: ProjectDocument; ids: string[] } {
  const idSet = new Set(ids);
  const newIds: string[] = [];
  const tables = doc.tables.slice();
  const elements = doc.elements.slice();
  for (const table of doc.tables) {
    if (!idSet.has(table.id)) continue;
    const id = createId("table");
    newIds.push(id);
    tables.push({ ...table, id, number: null, name: table.name, x: table.x + offset, y: table.y + offset, guestIds: [] });
  }
  for (const element of doc.elements) {
    if (!idSet.has(element.id)) continue;
    const id = createId(element.kind);
    newIds.push(id);
    if (element.kind === "wall") {
      elements.push({ ...element, id, x1: element.x1 + offset, y1: element.y1 + offset, x2: element.x2 + offset, y2: element.y2 + offset });
    } else {
      elements.push({ ...element, id, x: element.x + offset, y: element.y + offset });
    }
  }
  return { doc: { ...doc, tables, elements }, ids: newIds };
}

export function translateItems(doc: ProjectDocument, ids: string[], dx: number, dy: number): ProjectDocument {
  if (dx === 0 && dy === 0) return doc;
  const idSet = new Set(ids);
  return {
    ...doc,
    tables: doc.tables.map((table) => (idSet.has(table.id) ? { ...table, x: table.x + dx, y: table.y + dy } : table)),
    elements: doc.elements.map((element) => {
      if (!idSet.has(element.id)) return element;
      if (element.kind === "wall") {
        return { ...element, x1: element.x1 + dx, y1: element.y1 + dy, x2: element.x2 + dx, y2: element.y2 + dy };
      }
      return { ...element, x: element.x + dx, y: element.y + dy };
    }),
    underlay:
      doc.underlay && idSet.has("underlay")
        ? { ...doc.underlay, x: doc.underlay.x + dx, y: doc.underlay.y + dy }
        : doc.underlay,
    boundary: idSet.has("boundary") ? doc.boundary.map((point) => ({ x: point.x + dx, y: point.y + dy })) : doc.boundary,
  };
}

export function alignItems(
  doc: ProjectDocument,
  ids: string[],
  mode: "left" | "right" | "top" | "bottom" | "centerX" | "centerY",
): ProjectDocument {
  const boxes = ids.map((id) => boxOf(doc, id)).filter((box): box is NonNullable<typeof box> => box !== null);
  const moved = alignBoxes(boxes, mode);
  return applyCenters(doc, moved);
}

export function distributeItems(doc: ProjectDocument, ids: string[], axis: "horizontal" | "vertical"): ProjectDocument {
  const boxes = ids.map((id) => boxOf(doc, id)).filter((box): box is NonNullable<typeof box> => box !== null);
  return applyCenters(doc, distributeBoxes(boxes, axis));
}

export function mirrorItems(doc: ProjectDocument, ids: string[], axis: "horizontal" | "vertical"): ProjectDocument {
  const boxes = ids.map((id) => boxOf(doc, id)).filter((box): box is NonNullable<typeof box> => box !== null);
  const moved = mirrorBoxes(boxes, axis);
  let next = applyCenters(doc, moved);
  const rotations = new Map(moved.map((item) => [item.id, item.rotation]));
  next = {
    ...next,
    tables: next.tables.map((table) => (rotations.has(table.id) ? { ...table, rotation: rotations.get(table.id)! } : table)),
    elements: next.elements.map((element) => {
      if (!rotations.has(element.id) || element.kind === "wall") return element;
      return { ...element, rotation: rotations.get(element.id)! };
    }),
  };
  return mirrorWalls(doc, next, ids, axis);
}

function mirrorWalls(before: ProjectDocument, after: ProjectDocument, ids: string[], axis: "horizontal" | "vertical"): ProjectDocument {
  const idSet = new Set(ids);
  const walls = before.elements.filter((element) => element.kind === "wall" && idSet.has(element.id));
  if (walls.length === 0) return after;
  const boxes = ids.map((id) => boxOf(before, id)).filter((box): box is NonNullable<typeof box> => box !== null);
  if (boxes.length === 0) return after;
  const minX = Math.min(...boxes.map((box) => box.x - box.width / 2));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width / 2));
  const minY = Math.min(...boxes.map((box) => box.y - box.height / 2));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height / 2));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const flip = (x: number, y: number) =>
    axis === "horizontal" ? { x: 2 * centerX - x, y } : { x, y: 2 * centerY - y };
  return {
    ...after,
    elements: after.elements.map((element) => {
      if (element.kind !== "wall" || !idSet.has(element.id)) return element;
      const a = flip(element.x1, element.y1);
      const b = flip(element.x2, element.y2);
      return { ...element, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }),
  };
}

function boxOf(doc: ProjectDocument, id: string) {
  const table = doc.tables.find((item) => item.id === id);
  if (table) return tableBox(table);
  const element = doc.elements.find((item) => item.id === id);
  if (!element || element.kind === "wall") return null;
  return elementBox(element);
}

function applyCenters(doc: ProjectDocument, moved: { id: string; x: number; y: number }[]): ProjectDocument {
  const byId = new Map(moved.map((item) => [item.id, item]));
  return {
    ...doc,
    tables: doc.tables.map((table) => {
      const next = byId.get(table.id);
      return next ? { ...table, x: next.x, y: next.y } : table;
    }),
    elements: doc.elements.map((element) => {
      const next = byId.get(element.id);
      if (!next || element.kind === "wall") return element;
      return { ...element, x: next.x, y: next.y };
    }),
  };
}

export function rotateItem(doc: ProjectDocument, id: string, rotation: number): ProjectDocument {
  const next = normDeg(rotation);
  return {
    ...doc,
    tables: doc.tables.map((table) => (table.id === id ? { ...table, rotation: next } : table)),
    elements: doc.elements.map((element) => (element.id === id && element.kind !== "wall" ? { ...element, rotation: next } : element)),
  };
}

export function addTable(doc: ProjectDocument, partial: Partial<TableItem> & Pick<TableItem, "x" | "y" | "shape">): ProjectDocument {
  const capacity = partial.maxCapacity ?? partial.minCapacity ?? 8;
  const size = partial.width && partial.height ? { width: partial.width, height: partial.height } : defaultTableSize(partial.shape, capacity);
  const table = normalizeTable({
    id: partial.id ?? createId("table"),
    shape: partial.shape,
    x: partial.x,
    y: partial.y,
    rotation: partial.rotation ?? 0,
    width: size.width,
    height: size.height,
    sizeFromCapacity: partial.sizeFromCapacity ?? true,
    minCapacity: partial.minCapacity ?? capacity,
    maxCapacity: partial.maxCapacity ?? capacity,
    number: null,
    name: partial.name ?? "",
    oneSided: partial.oneSided ?? false,
    endChairs: partial.endChairs ?? false,
    guestIds: [],
  });
  return withTables(doc, [...doc.tables, table]);
}

export function quickAddTables(
  doc: ProjectDocument,
  count: number,
  shape: TableShape,
  capacity: number,
  oneSided: boolean,
): { doc: ProjectDocument; ids: string[] } {
  const n = Math.max(1, Math.min(40, Math.round(count)));
  const size = defaultTableSize(shape, capacity);
  const spacing = Math.max(size.width, size.height) + 2;
  const cols = Math.ceil(Math.sqrt(n));
  const origin = centroid(doc.boundary);
  const ids: string[] = [];
  let next = doc;
  for (let i = 0; i < n; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const id = createId("table");
    ids.push(id);
    next = addTable(next, {
      id,
      shape,
      x: origin.x + (col - (cols - 1) / 2) * spacing,
      y: origin.y + (row - (Math.ceil(n / cols) - 1) / 2) * spacing,
      maxCapacity: capacity,
      minCapacity: capacity,
      oneSided: shape === "rect" && oneSided,
      endChairs: false,
      name: oneSided ? "Head" : "",
    });
  }
  return { doc: next, ids };
}

export function addElement(doc: ProjectDocument, element: VenueElement): ProjectDocument {
  return { ...doc, elements: [...doc.elements, element] };
}

export function updateElement(doc: ProjectDocument, id: string, patch: object): ProjectDocument {
  return {
    ...doc,
    elements: doc.elements.map((element) => (element.id === id ? ({ ...element, ...patch } as VenueElement) : element)),
  };
}

export function moveVertex(doc: ProjectDocument, index: number, point: Vec): ProjectDocument {
  if (!doc.boundary[index]) return doc;
  const boundary = doc.boundary.map((vertex, i) => (i === index ? point : vertex));
  return { ...doc, boundary };
}

export function setUnderlay(doc: ProjectDocument, underlay: Underlay | null): ProjectDocument {
  return { ...doc, underlay };
}

export function placeOnWall(doc: ProjectDocument, point: Vec, threshold = 1.25): { point: Vec; rotation: number } {
  return snapToSegments(point, boundarySegments(doc), threshold) ?? { point, rotation: 0 };
}

export function chairsFor(table: TableItem) {
  return layoutChairs(table, table.guestIds.length);
}

export function newRoundTable(x: number, y: number): Partial<TableItem> & Pick<TableItem, "x" | "y" | "shape"> {
  return { x, y, shape: "round", minCapacity: 8, maxCapacity: 8 };
}

export type PlaceKind =
  | "table-round"
  | "table-oval"
  | "table-rect"
  | "table-head"
  | "dance-circle"
  | "dance-rect"
  | "stage-decks"
  | "stage-rect"
  | "bar"
  | "door"
  | "window"
  | "pillar"
  | "label";

export function placeAt(doc: ProjectDocument, kind: PlaceKind, point: Vec): { doc: ProjectDocument; id: string } {
  if (kind === "table-round" || kind === "table-oval" || kind === "table-rect" || kind === "table-head") {
    const shape: TableShape = kind === "table-oval" ? "oval" : kind === "table-round" ? "round" : "rect";
    const oneSided = kind === "table-head";
    const id = createId("table");
    const capacity = kind === "table-round" ? 10 : 8;
    return {
      id,
      doc: addTable(doc, {
        id,
        x: point.x,
        y: point.y,
        shape,
        maxCapacity: capacity,
        minCapacity: capacity,
        oneSided,
        name: oneSided ? "Head" : "",
      }),
    };
  }
  const id = createId(kind);
  const snapped = kind === "door" || kind === "window" ? placeOnWall(doc, point) : null;
  const x = snapped?.point.x ?? point.x;
  const y = snapped?.point.y ?? point.y;
  const rotation = snapped?.rotation ?? 0;
  let element: VenueElement;
  switch (kind) {
    case "dance-circle":
      element = { id, kind: "danceFloor", shape: "circle", x, y, rotation: 0, width: 20, height: 20 };
      break;
    case "dance-rect":
      element = { id, kind: "danceFloor", shape: "rect", x, y, rotation: 0, width: 20, height: 16 };
      break;
    case "stage-decks":
      element = { id, kind: "stage", mode: "decks", x, y, rotation: 0, width: 16, height: 8, decksX: 4, decksY: 2 };
      break;
    case "stage-rect":
      element = { id, kind: "stage", mode: "rect", x, y, rotation: 0, width: 16, height: 8, decksX: 4, decksY: 2 };
      break;
    case "bar":
      element = { id, kind: "bar", x, y, rotation: 0, width: 8, height: 2, label: "Bar" };
      break;
    case "door":
      element = { id, kind: "door", x, y, rotation, width: 6, double: true };
      break;
    case "window":
      element = { id, kind: "window", x, y, rotation, width: 6 };
      break;
    case "pillar":
      element = { id, kind: "pillar", shape: "square", x, y, rotation: 0, size: 1.5 };
      break;
    case "label":
      element = { id, kind: "label", x, y, rotation: 0, text: "Label", fontSize: 1.2 };
      break;
    default:
      element = { id, kind: "label", x, y, rotation: 0, text: "Label", fontSize: 1.2 };
  }
  return { doc: addElement(doc, element), id };
}

export function addWall(doc: ProjectDocument, a: Vec, b: Vec): { doc: ProjectDocument; id: string } {
  const id = createId("wall");
  return {
    id,
    doc: addElement(doc, { id, kind: "wall", x1: a.x, y1: a.y, x2: b.x, y2: b.y, thickness: 0.5 }),
  };
}
