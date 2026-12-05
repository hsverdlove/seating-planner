/**
 * Chairs drawn on a table = max(minimum capacity, people assigned).
 * Positions are in feet, relative to the table center, before the table is rotated.
 * +y is the one-sided seating side (down the screen when rotation is 0).
 * `rotation` is the outward heading in degrees, clockwise from +x.
 */

export const CHAIR_WIDTH = 1.5;
export const CHAIR_DEPTH = 1.45;
export const CHAIR_GAP = 0.15;

export interface ChairPlacement {
  index: number;
  x: number;
  y: number;
  rotation: number;
  occupied: boolean;
}

export interface ChairTable {
  shape: "round" | "oval" | "rect";
  width: number;
  height: number;
  minCapacity: number;
  oneSided?: boolean;
  endChairs?: boolean;
}

export function chairCount(minCapacity: number, assigned: number): number {
  return Math.max(nonNeg(minCapacity), nonNeg(assigned));
}

export function layoutChairs(table: ChairTable, assigned: number): ChairPlacement[] {
  const count = chairCount(table.minCapacity, assigned);
  const seated = Math.min(count, nonNeg(assigned));
  if (count === 0) return [];
  if (table.shape === "round") return layoutRound(Math.max(table.width, table.height), count, seated);
  if (table.shape === "oval") return layoutOval(table.width, table.height, count, seated);
  return layoutRect(table, count, seated);
}

function nonNeg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function layoutRound(diameter: number, count: number, seated: number): ChairPlacement[] {
  const radius = diameter / 2 + CHAIR_GAP + CHAIR_DEPTH / 2;
  const chairs: ChairPlacement[] = [];
  for (let i = 0; i < count; i += 1) {
    const theta = Math.PI / 2 + (i * 2 * Math.PI) / count;
    const x = radius * Math.cos(theta);
    const y = radius * Math.sin(theta);
    chairs.push({
      index: i,
      x,
      y,
      rotation: degrees(Math.atan2(y, x)),
      occupied: i < seated,
    });
  }
  return chairs;
}

function layoutOval(width: number, height: number, count: number, seated: number): ChairPlacement[] {
  const a = Math.max(width / 2, 0.05);
  const b = Math.max(height / 2, 0.05);
  const push = CHAIR_GAP + CHAIR_DEPTH / 2;
  const chairs: ChairPlacement[] = [];
  for (let i = 0; i < count; i += 1) {
    const theta = Math.PI / 2 + (i * 2 * Math.PI) / count;
    const ex = a * Math.cos(theta);
    const ey = b * Math.sin(theta);
    let nx = Math.cos(theta) / a;
    let ny = Math.sin(theta) / b;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const x = ex + nx * push;
    const y = ey + ny * push;
    chairs.push({
      index: i,
      x,
      y,
      rotation: degrees(Math.atan2(ny, nx)),
      occupied: i < seated,
    });
  }
  return chairs;
}

type SideName = "front" | "right" | "back" | "left";

function layoutRect(table: ChairTable, count: number, seated: number): ChairPlacement[] {
  const width = Math.max(table.width, 0.5);
  const height = Math.max(table.height, 0.5);
  const oneSided = Boolean(table.oneSided);
  const endChairs = Boolean(table.endChairs);
  // End chairs keep the old front, right, back, left order so saved seat indexes stay put.
  // Without them, only the long sides are used. A square treats the front and back as the long sides.
  const sides: { name: SideName; length: number }[] = oneSided
    ? endChairs
      ? [
          { name: "left", length: height },
          { name: "front", length: width },
          { name: "right", length: height },
        ]
      : [{ name: "front", length: width }]
    : endChairs
      ? [
          { name: "front", length: width },
          { name: "right", length: height },
          { name: "back", length: width },
          { name: "left", length: height },
        ]
      : width >= height
        ? [
            { name: "front", length: width },
            { name: "back", length: width },
          ]
        : [
            { name: "left", length: height },
            { name: "right", length: height },
          ];
  const counts = distributeByLength(
    count,
    sides.map((side) => side.length),
  );
  const chairs: ChairPlacement[] = [];
  sides.forEach((side, index) => {
    const n = counts[index] ?? 0;
    for (let i = 0; i < n; i += 1) {
      const t = (i + 1) / (n + 1);
      const placed = pointOnSide(side.name, t, width, height);
      const chairIndex = chairs.length;
      chairs.push({
        index: chairIndex,
        x: placed.x,
        y: placed.y,
        rotation: placed.rotation,
        occupied: chairIndex < seated,
      });
    }
  });
  return chairs;
}

function pointOnSide(
  side: SideName,
  t: number,
  width: number,
  height: number,
): { x: number; y: number; rotation: number } {
  const hw = width / 2;
  const hh = height / 2;
  const push = CHAIR_GAP + CHAIR_DEPTH / 2;
  if (side === "front") {
    return { x: -hw + t * width, y: hh + push, rotation: 90 };
  }
  if (side === "back") {
    return { x: hw - t * width, y: -hh - push, rotation: -90 };
  }
  if (side === "right") {
    return { x: hw + push, y: hh - t * height, rotation: 0 };
  }
  return { x: -hw - push, y: -hh + t * height, rotation: 180 };
}

export function distributeByLength(total: number, lengths: number[]): number[] {
  if (lengths.length === 0) return [];
  if (total <= 0) return lengths.map(() => 0);
  const safe = lengths.map((length) => Math.max(0, length));
  const sum = safe.reduce((acc, length) => acc + length, 0);
  if (sum <= 0) return safe.map((_, index) => (index === 0 ? total : 0));
  const raw = safe.map((length) => (length / sum) * total);
  const base = raw.map((value) => Math.floor(value));
  let remaining = total - base.reduce((acc, value) => acc + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let i = 0; i < remaining; i += 1) base[order[i].index] += 1;
  return base;
}

function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** True when a chair center sits outside an axis-aligned ellipse of the given radii. */
export function outsideEllipse(x: number, y: number, radiusX: number, radiusY: number): boolean {
  if (radiusX <= 0 || radiusY <= 0) return true;
  return (x * x) / (radiusX * radiusX) + (y * y) / (radiusY * radiusY) > 1;
}
