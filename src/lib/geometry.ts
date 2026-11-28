import type { Underlay, Vec } from "../model/types";

export interface OrientedBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface Aabb {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type AlignMode = "left" | "right" | "top" | "bottom" | "centerX" | "centerY";

export interface Guide {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

export function normDeg(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  const wrapped = degrees % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

export function snapValue(value: number, grid: number, enabled: boolean): number {
  if (!enabled || !(grid > 0) || !Number.isFinite(value)) return value;
  return Math.round(value / grid) * grid;
}

export function snapAngle(degrees: number, step: number, enabled: boolean): number {
  if (!enabled || !(step > 0)) return normDeg(degrees);
  return normDeg(Math.round(degrees / step) * step);
}

export function aabbOf(box: OrientedBox): Aabb {
  const rad = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = box.width / 2;
  const hh = box.height / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of corners) {
    const x = box.x + px * cos - py * sin;
    const y = box.y + px * sin + py * cos;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

export function alignBoxes(
  boxes: OrientedBox[],
  mode: AlignMode,
): { id: string; x: number; y: number }[] {
  if (boxes.length < 2) return boxes.map((box) => ({ id: box.id, x: box.x, y: box.y }));
  const measured = boxes.map((box) => ({ box, bounds: aabbOf(box) }));
  const minX = Math.min(...measured.map((item) => item.bounds.minX));
  const maxX = Math.max(...measured.map((item) => item.bounds.maxX));
  const minY = Math.min(...measured.map((item) => item.bounds.minY));
  const maxY = Math.max(...measured.map((item) => item.bounds.maxY));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  return measured.map(({ box, bounds }) => {
    let x = box.x;
    let y = box.y;
    if (mode === "left") x += minX - bounds.minX;
    if (mode === "right") x += maxX - bounds.maxX;
    if (mode === "centerX") x += midX - (bounds.minX + bounds.maxX) / 2;
    if (mode === "top") y += minY - bounds.minY;
    if (mode === "bottom") y += maxY - bounds.maxY;
    if (mode === "centerY") y += midY - (bounds.minY + bounds.maxY) / 2;
    return { id: box.id, x, y };
  });
}

export function distributeBoxes(
  boxes: OrientedBox[],
  axis: "horizontal" | "vertical",
): { id: string; x: number; y: number }[] {
  if (boxes.length < 3) return boxes.map((box) => ({ id: box.id, x: box.x, y: box.y }));
  const horizontal = axis === "horizontal";
  const items = boxes.map((box) => ({ box, bounds: aabbOf(box) }));
  items.sort((a, b) => (horizontal ? a.bounds.minX - b.bounds.minX : a.bounds.minY - b.bounds.minY));
  const first = items[0];
  const last = items[items.length - 1];
  const span = horizontal ? last.bounds.maxX - first.bounds.minX : last.bounds.maxY - first.bounds.minY;
  const sum = items.reduce((total, item) => {
    const size = horizontal ? item.bounds.maxX - item.bounds.minX : item.bounds.maxY - item.bounds.minY;
    return total + size;
  }, 0);
  const gap = (span - sum) / (items.length - 1);
  let cursor = horizontal ? first.bounds.minX : first.bounds.minY;
  return items.map((item) => {
    const size = horizontal ? item.bounds.maxX - item.bounds.minX : item.bounds.maxY - item.bounds.minY;
    const start = cursor;
    cursor += size + gap;
    if (horizontal) return { id: item.box.id, x: item.box.x + (start - item.bounds.minX), y: item.box.y };
    return { id: item.box.id, x: item.box.x, y: item.box.y + (start - item.bounds.minY) };
  });
}

export function mirrorBoxes(
  boxes: OrientedBox[],
  axis: "horizontal" | "vertical",
): { id: string; x: number; y: number; rotation: number }[] {
  if (boxes.length === 0) return [];
  const bounds = boxes.map((box) => aabbOf(box));
  const minX = Math.min(...bounds.map((box) => box.minX));
  const maxX = Math.max(...bounds.map((box) => box.maxX));
  const minY = Math.min(...bounds.map((box) => box.minY));
  const maxY = Math.max(...bounds.map((box) => box.maxY));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return boxes.map((box) => {
    if (axis === "horizontal") {
      return { id: box.id, x: 2 * centerX - box.x, y: box.y, rotation: normDeg(-box.rotation) };
    }
    return { id: box.id, x: box.x, y: 2 * centerY - box.y, rotation: normDeg(180 - box.rotation) };
  });
}

export function alignmentAdjust(
  moving: Aabb,
  others: Aabb[],
  threshold: number,
): { dx: number; dy: number; guides: Guide[] } {
  let bestX: { delta: number; guide: Guide } | null = null;
  let bestY: { delta: number; guide: Guide } | null = null;
  const movingX = [moving.minX, (moving.minX + moving.maxX) / 2, moving.maxX];
  const movingY = [moving.minY, (moving.minY + moving.maxY) / 2, moving.maxY];
  for (const other of others) {
    const otherX = [other.minX, (other.minX + other.maxX) / 2, other.maxX];
    const otherY = [other.minY, (other.minY + other.maxY) / 2, other.maxY];
    for (const from of movingX) {
      for (const to of otherX) {
        const delta = to - from;
        if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
          bestX = {
            delta,
            guide: {
              axis: "x",
              at: to,
              from: Math.min(moving.minY, other.minY),
              to: Math.max(moving.maxY, other.maxY),
            },
          };
        }
      }
    }
    for (const from of movingY) {
      for (const to of otherY) {
        const delta = to - from;
        if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
          bestY = {
            delta,
            guide: {
              axis: "y",
              at: to,
              from: Math.min(moving.minX, other.minX),
              to: Math.max(moving.maxX, other.maxX),
            },
          };
        }
      }
    }
  }
  const guides: Guide[] = [];
  if (bestX) guides.push(bestX.guide);
  if (bestY) guides.push(bestY.guide);
  return { dx: bestX?.delta ?? 0, dy: bestY?.delta ?? 0, guides };
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function closestPointOnSegment(a: Vec, b: Vec, point: Vec): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

export function snapToSegments(
  point: Vec,
  segments: Segment[],
  threshold: number,
): { point: Vec; rotation: number } | null {
  let best: { point: Vec; rotation: number; dist: number } | null = null;
  for (const segment of segments) {
    const snapped = closestPointOnSegment(
      { x: segment.x1, y: segment.y1 },
      { x: segment.x2, y: segment.y2 },
      point,
    );
    const dist = Math.hypot(snapped.x - point.x, snapped.y - point.y);
    if (dist <= threshold && (!best || dist < best.dist)) {
      best = {
        point: snapped,
        rotation: normDeg((Math.atan2(segment.y2 - segment.y1, segment.x2 - segment.x1) * 180) / Math.PI),
        dist,
      };
    }
  }
  return best ? { point: best.point, rotation: best.rotation } : null;
}

export function insertOnNearestEdge(boundary: Vec[], point: Vec, maxDist: number): Vec[] | null {
  if (boundary.length < 2) return null;
  let bestIndex = -1;
  let bestPoint: Vec | null = null;
  let bestDist = maxDist;
  for (let i = 0; i < boundary.length; i += 1) {
    const a = boundary[i];
    const b = boundary[(i + 1) % boundary.length];
    const closest = closestPointOnSegment(a, b, point);
    const dist = Math.hypot(closest.x - point.x, closest.y - point.y);
    if (dist <= bestDist) {
      bestDist = dist;
      bestIndex = i;
      bestPoint = closest;
    }
  }
  if (bestIndex < 0 || !bestPoint) return null;
  const next = boundary.slice();
  next.splice(bestIndex + 1, 0, bestPoint);
  return next;
}

/** Scale the underlay so the distance between two world points becomes `distanceFt`, keeping the first point fixed. */
export function calibrateUnderlay(underlay: Underlay, p1: Vec, p2: Vec, distanceFt: number): Underlay {
  const current = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (!(current > 0) || !(distanceFt > 0)) return underlay;
  const scale = distanceFt / current;
  return {
    ...underlay,
    x: p1.x - (p1.x - underlay.x) * scale,
    y: p1.y - (p1.y - underlay.y) * scale,
    width: underlay.width * scale,
  };
}

export function unionAabb(boxes: Aabb[]): Aabb | null {
  if (boxes.length === 0) return null;
  return {
    minX: Math.min(...boxes.map((box) => box.minX)),
    minY: Math.min(...boxes.map((box) => box.minY)),
    maxX: Math.max(...boxes.map((box) => box.maxX)),
    maxY: Math.max(...boxes.map((box) => box.maxY)),
  };
}
