import { describe, expect, it } from "vitest";
import {
  CHAIR_DEPTH,
  CHAIR_GAP,
  chairCount,
  layoutChairs,
  outsideEllipse,
  type ChairPlacement,
} from "./chairs";

function radiusOf(chair: ChairPlacement): number {
  return Math.hypot(chair.x, chair.y);
}

describe("chairCount", () => {
  it("draws the greater of the minimum and the number assigned", () => {
    expect(chairCount(10, 0)).toBe(10);
    expect(chairCount(8, 12)).toBe(12);
    expect(chairCount(10, 4)).toBe(10);
    expect(chairCount(0, 0)).toBe(0);
  });

  it("treats negatives and non-numbers as zero", () => {
    expect(chairCount(-3, 2)).toBe(2);
    expect(chairCount(Number.NaN, 5)).toBe(5);
    expect(chairCount(4.2, 0)).toBe(4);
  });
});

describe("layoutChairs", () => {
  it("draws min chairs, all empty, when nobody is assigned", () => {
    const chairs = layoutChairs({ shape: "round", width: 6, height: 6, minCapacity: 10 }, 0);
    expect(chairs).toHaveLength(10);
    expect(chairs.every((chair) => !chair.occupied)).toBe(true);
  });

  it("marks the first assigned chairs occupied and adds chairs past the minimum", () => {
    const chairs = layoutChairs({ shape: "round", width: 6, height: 6, minCapacity: 8 }, 12);
    expect(chairs).toHaveLength(12);
    expect(chairs.filter((chair) => chair.occupied)).toHaveLength(12);
    const partial = layoutChairs({ shape: "round", width: 6, height: 6, minCapacity: 10 }, 4);
    expect(partial).toHaveLength(10);
    expect(partial.filter((chair) => chair.occupied).map((chair) => chair.index)).toEqual([0, 1, 2, 3]);
  });

  it("spaces round chairs evenly on one circle, starting at the bottom", () => {
    const diameter = 6;
    const chairs = layoutChairs({ shape: "round", width: diameter, height: diameter, minCapacity: 10 }, 0);
    const expected = diameter / 2 + CHAIR_GAP + CHAIR_DEPTH / 2;
    for (const chair of chairs) {
      expect(radiusOf(chair)).toBeCloseTo(expected, 5);
    }
    expect(chairs[0].x).toBeCloseTo(0, 5);
    expect(chairs[0].y).toBeGreaterThan(0);
    const angles = chairs.map((chair) => Math.atan2(chair.y, chair.x));
    for (let i = 1; i < angles.length; i += 1) {
      const step = (angles[i] - angles[i - 1] + Math.PI * 2) % (Math.PI * 2);
      expect(step).toBeCloseTo((Math.PI * 2) / chairs.length, 5);
    }
  });

  it("points each round chair outward", () => {
    const chairs = layoutChairs({ shape: "round", width: 6, height: 6, minCapacity: 8 }, 0);
    for (const chair of chairs) {
      const heading = (Math.atan2(chair.y, chair.x) * 180) / Math.PI;
      expect(chair.rotation).toBeCloseTo(heading, 5);
    }
  });

  it("keeps oval chairs outside the tabletop", () => {
    const width = 7;
    const height = 5;
    const chairs = layoutChairs({ shape: "oval", width, height, minCapacity: 10 }, 0);
    expect(chairs).toHaveLength(10);
    for (const chair of chairs) {
      expect(outsideEllipse(chair.x, chair.y, width / 2, height / 2)).toBe(true);
    }
  });

  it("puts every one-sided chair on the front edge and not on the ends", () => {
    const width = 6;
    const height = 2.5;
    const chairs = layoutChairs(
      { shape: "rect", width, height, minCapacity: 2, oneSided: true, endChairs: false },
      0,
    );
    expect(chairs).toHaveLength(2);
    for (const chair of chairs) {
      expect(chair.y).toBeGreaterThan(height / 2);
      expect(Math.abs(chair.x)).toBeLessThanOrEqual(width / 2);
    }
  });

  it("adds end chairs only when that option is on", () => {
    const chairs = layoutChairs(
      { shape: "rect", width: 8, height: 2.5, minCapacity: 8, oneSided: true, endChairs: true },
      0,
    );
    expect(chairs.some((chair) => chair.y > 2.5 / 2 && Math.abs(chair.x) <= 4)).toBe(true);
    expect(chairs.some((chair) => chair.x > 4)).toBe(true);
    expect(chairs.some((chair) => chair.x < -4)).toBe(true);
    expect(chairs.some((chair) => chair.y < -2.5 / 2)).toBe(false);
  });

  it("uses all four sides of a rectangle when end chairs are on", () => {
    const chairs = layoutChairs(
      { shape: "rect", width: 6, height: 2.5, minCapacity: 10, oneSided: false, endChairs: true },
      0,
    );
    expect(chairs).toHaveLength(10);
    expect(chairs[0]?.y).toBeGreaterThan(1.25);
    expect(chairs.some((chair) => chair.y > 1.25 && Math.abs(chair.x) <= 3)).toBe(true);
    expect(chairs.some((chair) => chair.y < -1.25 && Math.abs(chair.x) <= 3)).toBe(true);
    expect(chairs.some((chair) => chair.x > 3)).toBe(true);
    expect(chairs.some((chair) => chair.x < -3)).toBe(true);
  });

  it("keeps a new rectangle on its long sides", () => {
    const wide = layoutChairs(
      { shape: "rect", width: 12, height: 3, minCapacity: 12, oneSided: false, endChairs: false },
      0,
    );
    expect(wide).toHaveLength(12);
    expect(wide.some((chair) => Math.abs(chair.x) > 6)).toBe(false);
    expect(wide.some((chair) => chair.y > 1.5)).toBe(true);
    expect(wide.some((chair) => chair.y < -1.5)).toBe(true);

    const tall = layoutChairs(
      { shape: "rect", width: 3, height: 16, minCapacity: 16, oneSided: false, endChairs: false },
      0,
    );
    expect(tall).toHaveLength(16);
    expect(tall.some((chair) => Math.abs(chair.y) > 8)).toBe(false);
    expect(tall.some((chair) => chair.x > 1.5)).toBe(true);
    expect(tall.some((chair) => chair.x < -1.5)).toBe(true);
  });

  it("returns no chairs when the minimum and the assignment are both zero", () => {
    expect(layoutChairs({ shape: "rect", width: 6, height: 2.5, minCapacity: 0 }, 0)).toEqual([]);
  });
});
