import { describe, expect, it } from "vitest";
import {
  alignBoxes,
  alignmentAdjust,
  calibrateUnderlay,
  distributeBoxes,
  insertOnNearestEdge,
  mirrorBoxes,
  snapAngle,
  snapToSegments,
  snapValue,
  type OrientedBox,
} from "./geometry";
import type { Underlay } from "../model/types";

function box(id: string, x: number, y: number, width = 2, height = 2, rotation = 0): OrientedBox {
  return { id, x, y, width, height, rotation };
}

describe("snap", () => {
  it("snaps to the grid only when enabled", () => {
    expect(snapValue(1.2, 1, true)).toBe(1);
    expect(snapValue(1.6, 1, true)).toBe(2);
    expect(snapValue(1.3, 0.5, true)).toBe(1.5);
    expect(snapValue(1.24, 0.5, true)).toBe(1);
    expect(snapValue(1.24, 0.5, false)).toBe(1.24);
    expect(snapAngle(22, 15, true)).toBe(15);
    expect(snapAngle(22, 15, false)).toBe(22);
    expect(snapAngle(-10, 15, true)).toBe(345);
  });
});

describe("align, distribute, and mirror", () => {
  it("aligns left edges", () => {
    const moved = alignBoxes([box("a", 0, 0, 4, 2), box("b", 10, 3, 2, 2)], "left");
    const a = moved.find((item) => item.id === "a")!;
    const b = moved.find((item) => item.id === "b")!;
    expect(a.x - 2).toBeCloseTo(b.x - 1, 5);
    expect(b.y).toBe(3);
  });

  it("distributes horizontal gaps equally and keeps the ends put", () => {
    const moved = distributeBoxes(
      [box("a", 1, 0, 2, 2), box("b", 5, 0, 2, 2), box("c", 21, 0, 2, 2)],
      "horizontal",
    );
    const byId = Object.fromEntries(moved.map((item) => [item.id, item]));
    expect(byId.a.x).toBeCloseTo(1, 5);
    expect(byId.c.x).toBeCloseTo(21, 5);
    const left = (center: number) => center - 1;
    const gap1 = left(byId.b.x) - (left(byId.a.x) + 2);
    const gap2 = left(byId.c.x) - (left(byId.b.x) + 2);
    expect(gap1).toBeCloseTo(gap2, 5);
    expect(gap1).toBeGreaterThan(0);
  });

  it("mirrors a pair across the selection and flips a single table vertically", () => {
    const pair = mirrorBoxes([box("a", 0, 0), box("b", 10, 0)], "horizontal");
    expect(pair.find((item) => item.id === "a")!.x).toBeCloseTo(10, 5);
    expect(pair.find((item) => item.id === "b")!.x).toBeCloseTo(0, 5);
    const flipped = mirrorBoxes([box("head", 4, 4, 6, 2, 0)], "vertical");
    expect(flipped[0].x).toBeCloseTo(4, 5);
    expect(flipped[0].y).toBeCloseTo(4, 5);
    expect(flipped[0].rotation).toBe(180);
  });
});

describe("guides, walls, and calibration", () => {
  it("snaps a nearly aligned edge and reports a guide", () => {
    const result = alignmentAdjust(
      { minX: 0.2, minY: 0, maxX: 2.2, maxY: 2 },
      [{ minX: 0, minY: 5, maxX: 2, maxY: 7 }],
      0.5,
    );
    expect(result.dx).toBeCloseTo(-0.2, 5);
    expect(result.guides.some((guide) => guide.axis === "x")).toBe(true);
  });

  it("snaps a door to the nearest wall", () => {
    const hit = snapToSegments({ x: 0.2, y: 5 }, [{ x1: 0, y1: 0, x2: 0, y2: 10 }], 1);
    expect(hit).not.toBeNull();
    expect(hit!.point.x).toBeCloseTo(0, 5);
    expect(hit!.point.y).toBeCloseTo(5, 5);
    expect(hit!.rotation).toBe(90);
  });

  it("inserts a vertex on the nearest edge", () => {
    const next = insertOnNearestEdge(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
      { x: 5, y: 0.2 },
      1,
    );
    expect(next).toHaveLength(5);
    expect(next![1].x).toBeCloseTo(5, 5);
    expect(next![1].y).toBeCloseTo(0, 5);
  });

  it("calibrates an underlay around the first point", () => {
    const underlay: Underlay = {
      dataUrl: "data:",
      opacity: 1,
      locked: false,
      hidden: false,
      x: 0,
      y: 0,
      width: 100,
      naturalWidth: 100,
      naturalHeight: 50,
      above: true,
    };
    const scaled = calibrateUnderlay(underlay, { x: 0, y: 0 }, { x: 100, y: 0 }, 50);
    expect(scaled.x).toBeCloseTo(0, 5);
    expect(scaled.y).toBeCloseTo(0, 5);
    expect(scaled.width).toBeCloseTo(50, 5);
  });
});
