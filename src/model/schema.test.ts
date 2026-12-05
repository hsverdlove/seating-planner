import { describe, expect, it } from "vitest";
import { addTable, changeTableShape, updateTable } from "./ops";
import { parseProject } from "./parse";
import { createBlankProject } from "./template";
import { SCHEMA_VERSION } from "./types";

function saved(schemaVersion: number, table: Record<string, unknown>, underlay?: Record<string, unknown>) {
  return parseProject({
    id: "old",
    name: "Saved",
    schemaVersion,
    updatedAt: "2020-01-01T00:00:00.000Z",
    boundary: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ],
    tables: [table],
    elements: [],
    underlay,
  });
}

describe("schema 3", () => {
  it("turns short-end seats on for a two-sided rectangle saved before schema 3", () => {
    const doc = saved(2, { id: "t", shape: "rect", width: 12, height: 3, endChairs: false, oneSided: false });
    expect(doc?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc?.updatedAt).toBe("2020-01-01T00:00:00.000Z");
    expect(doc?.tables[0]?.endChairs).toBe(true);
    expect(doc?.trashedAt).toBeUndefined();
  });

  it("keeps a one-sided table's stored end chairs", () => {
    const doc = saved(2, { id: "t", shape: "rect", width: 6, height: 2.5, endChairs: false, oneSided: true });
    expect(doc?.tables[0]?.endChairs).toBe(false);
    expect(doc?.tables[0]?.oneSided).toBe(true);
  });

  it("keeps a schema 3 rectangle that has no end chairs", () => {
    const doc = saved(3, { id: "t", shape: "rect", width: 12, height: 3, endChairs: false });
    expect(doc?.tables[0]?.endChairs).toBe(false);
  });

  it("defaults a trace image to sit above the plan", () => {
    const doc = saved(2, { id: "t", shape: "round", width: 6 }, { dataUrl: "data:image/png;base64,aa", width: 40, x: 1, y: 2 });
    expect(doc?.underlay?.above).toBe(true);
    const under = saved(3, { id: "t", shape: "round", width: 6 }, { dataUrl: "data:image/png;base64,aa", above: false });
    expect(under?.underlay?.above).toBe(false);
  });

  it("starts a shape change onto a rectangle with long sides only", () => {
    const doc = addTable(createBlankProject("b"), { id: "t", x: 1, y: 2, shape: "round", endChairs: true });
    const rect = changeTableShape(doc, "t", "rect");
    expect(rect.tables[0]?.endChairs).toBe(false);
    const kept = changeTableShape(updateTable(rect, "t", { endChairs: true }), "t", "rect");
    expect(kept.tables[0]?.endChairs).toBe(true);
  });
});
