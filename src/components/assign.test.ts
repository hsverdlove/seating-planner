import { describe, expect, it } from "vitest";
import { samplePoints } from "./assign";

describe("finger drop targets", () => {
  it("samples only the pointer on a desktop and a ring around a finger", () => {
    expect(samplePoints(10, 20, 0)).toEqual([[10, 20]]);
    expect(samplePoints(10, 20, 28)).toHaveLength(9);
    expect(samplePoints(10, 20, 28)).toContainEqual([10 - 28, 20]);
  });
});