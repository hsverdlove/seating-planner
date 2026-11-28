import { describe, expect, it } from "vitest";
import { defaultTableSize, feetToInches, feetToPx, inchesToFeet, niceScaleFeet, pxToFeet } from "./units";

describe("unit conversions", () => {
  it("converts inches and feet", () => {
    expect(inchesToFeet(72)).toBe(6);
    expect(inchesToFeet(60)).toBe(5);
    expect(inchesToFeet(30)).toBe(2.5);
    expect(feetToInches(6)).toBe(72);
    expect(feetToInches(4)).toBe(48);
    expect(feetToInches(inchesToFeet(72))).toBe(72);
  });

  it("converts feet and pixels at a scale", () => {
    expect(feetToPx(10, 24.55)).toBeCloseTo(245.5, 5);
    expect(pxToFeet(245.5, 24.55)).toBeCloseTo(10, 5);
    expect(pxToFeet(feetToPx(12.5, 8), 8)).toBeCloseTo(12.5, 5);
    expect(pxToFeet(10, 0)).toBe(0);
  });

  it("derives real table sizes from capacity", () => {
    expect(defaultTableSize("round", 8)).toEqual({ width: 5, height: 5 });
    expect(defaultTableSize("round", 10)).toEqual({ width: 6, height: 6 });
    expect(defaultTableSize("round", 12)).toEqual({ width: 6, height: 6 });
    expect(defaultTableSize("round", 4)).toEqual({ width: 4, height: 4 });
    expect(defaultTableSize("rect", 8)).toEqual({ width: 8, height: 2.5 });
    expect(defaultTableSize("rect", 6)).toEqual({ width: 6, height: 2.5 });
    expect(defaultTableSize("rect", 2).height).toBe(2.5);
    const oval = defaultTableSize("oval", 10);
    expect(oval.width).toBeGreaterThan(oval.height);
    expect(oval.width).toBeCloseTo(7.5, 5);
  });

  it("picks a scale-bar length that is a round number of feet", () => {
    expect(niceScaleFeet(12)).toBe(10);
    expect(niceScaleFeet(4)).toBe(25);
    expect(niceScaleFeet(40)).toBe(2);
  });
});
