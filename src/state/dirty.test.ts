import { describe, expect, it } from "vitest";
import { createBlankProject } from "../model/template";
import { isDirty, markClean } from "./dirty";
import { useStore } from "./store";

describe("unsaved changes", () => {
  it("is clean after open or replace, and dirty after an edit", () => {
    const doc = createBlankProject("dirty");
    useStore.getState().replace(doc);
    expect(isDirty(useStore.getState().doc)).toBe(false);
    useStore.getState().commit((current) => ({ ...current, name: "Edited" }));
    expect(isDirty(useStore.getState().doc)).toBe(true);
    markClean(useStore.getState().doc);
    expect(isDirty(useStore.getState().doc)).toBe(false);
  });
});
