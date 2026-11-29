import { describe, expect, it } from "vitest";
import { sharedValue } from "./values";

describe("sharedValue", () => {
  it("reports one value or a mix", () => {
    expect(sharedValue([10, 10, 10])).toEqual({ mixed: false, value: 10 });
    expect(sharedValue([10, 12])).toEqual({ mixed: true, value: undefined });
    expect(sharedValue(["round", "round"])).toEqual({ mixed: false, value: "round" });
  });
});