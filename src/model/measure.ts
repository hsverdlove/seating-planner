import { aabbOf, type Aabb, type OrientedBox, type Segment } from "../lib/geometry";
import type { ProjectDocument, TableItem, VenueElement, Vec } from "./types";

export const DECK_FEET = 4;

export function stageSize(element: Extract<VenueElement, { kind: "stage" }>): { width: number; height: number } {
  if (element.mode === "decks") {
    return { width: Math.max(1, element.decksX) * DECK_FEET, height: Math.max(1, element.decksY) * DECK_FEET };
  }
  return { width: element.width, height: element.height };
}

export function elementBox(element: VenueElement): OrientedBox | null {
  if (element.kind === "wall") {
    const x = (element.x1 + element.x2) / 2;
    const y = (element.y1 + element.y2) / 2;
    const width = Math.max(0.5, Math.hypot(element.x2 - element.x1, element.y2 - element.y1));
    const rotation = (Math.atan2(element.y2 - element.y1, element.x2 - element.x1) * 180) / Math.PI;
    return { id: element.id, x, y, width, height: element.thickness, rotation };
  }
  if (element.kind === "danceFloor") {
    return { id: element.id, x: element.x, y: element.y, width: element.width, height: element.shape === "circle" ? element.width : element.height, rotation: element.rotation };
  }
  if (element.kind === "stage") {
    const size = stageSize(element);
    return { id: element.id, x: element.x, y: element.y, width: size.width, height: size.height, rotation: element.rotation };
  }
  if (element.kind === "bar") {
    return { id: element.id, x: element.x, y: element.y, width: element.width, height: element.height, rotation: element.rotation };
  }
  if (element.kind === "door" || element.kind === "window") {
    return { id: element.id, x: element.x, y: element.y, width: element.width, height: 0.6, rotation: element.rotation };
  }
  if (element.kind === "pillar") {
    return { id: element.id, x: element.x, y: element.y, width: element.size, height: element.size, rotation: element.rotation };
  }
  return { id: element.id, x: element.x, y: element.y, width: Math.max(2, element.text.length * element.fontSize * 0.6), height: element.fontSize, rotation: element.rotation };
}

export function tableBox(table: TableItem): OrientedBox {
  return {
    id: table.id,
    x: table.x,
    y: table.y,
    width: table.width,
    height: table.shape === "round" ? table.width : table.height,
    rotation: table.rotation,
  };
}

export function itemBox(doc: ProjectDocument, id: string): OrientedBox | null {
  const table = doc.tables.find((item) => item.id === id);
  if (table) return tableBox(table);
  const element = doc.elements.find((item) => item.id === id);
  if (element) return elementBox(element);
  if (id === "underlay" && doc.underlay) {
    const height = doc.underlay.width * (doc.underlay.naturalHeight / Math.max(1, doc.underlay.naturalWidth));
    return {
      id,
      x: doc.underlay.x + doc.underlay.width / 2,
      y: doc.underlay.y + height / 2,
      width: doc.underlay.width,
      height,
      rotation: 0,
    };
  }
  return null;
}

export function itemBounds(doc: ProjectDocument, id: string): Aabb | null {
  const box = itemBox(doc, id);
  return box ? aabbOf(box) : null;
}

export function boundarySegments(doc: ProjectDocument): Segment[] {
  const segments: Segment[] = [];
  const points = doc.boundary;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  for (const element of doc.elements) {
    if (element.kind === "wall") {
      segments.push({ x1: element.x1, y1: element.y1, x2: element.x2, y2: element.y2 });
    }
  }
  return segments;
}

export function centroid(points: Vec[]): Vec {
  if (points.length === 0) return { x: 0, y: 0 };
  const sum = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function boundaryFrame(points: Vec[]): { minX: number; minY: number; maxX: number; maxY: number } {
  return {
    minX: Math.min(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxX: Math.max(...points.map((point) => point.x)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}
