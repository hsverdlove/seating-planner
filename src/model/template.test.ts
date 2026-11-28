import { describe, expect, it } from "vitest";
import { chairCount, layoutChairs } from "../lib/chairs";
import { numberingProblems } from "../lib/numbering";
import { inchesToFeet } from "../lib/units";
import { deleteItems } from "./ops";
import { createVenueProject } from "./template";

describe("venue template", () => {
  const doc = createVenueProject("venue-test");

  it("matches the measured room: 18 rounds, table 0, a notched plan", () => {
    expect(doc.tables).toHaveLength(19);
    const numbers = doc.tables.map((table) => table.number).sort((a, b) => (a ?? 99) - (b ?? 99));
    expect(numbers).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(numberingProblems(doc.tables)).toEqual([]);
    const rounds = doc.tables.filter((table) => table.shape === "round");
    expect(rounds).toHaveLength(18);
    for (const table of rounds) {
      expect(table.width).toBe(inchesToFeet(72));
      expect(chairCount(table.minCapacity, table.guestIds.length)).toBe(10);
      expect(layoutChairs(table, 0)).toHaveLength(10);
    }
  });

  it("places the sweetheart table, dance floor, stage, bars, and openings", () => {
    const sweetheart = doc.tables.find((table) => table.number === 0)!;
    expect(sweetheart.shape).toBe("rect");
    expect(sweetheart.oneSided).toBe(true);
    expect(sweetheart.endChairs).toBe(false);
    expect(sweetheart.name).toBe("Sweetheart");
    expect(layoutChairs(sweetheart, 0)).toHaveLength(2);
    const dance = doc.elements.find((element) => element.kind === "danceFloor");
    const stage = doc.elements.find((element) => element.kind === "stage");
    expect(dance && dance.kind === "danceFloor" && dance.shape).toBe("circle");
    expect(dance && dance.kind === "danceFloor" && dance.width).toBe(30);
    expect(stage && stage.kind === "stage" && stage.mode).toBe("decks");
    expect(stage && stage.kind === "stage" && stage.decksX).toBe(5);
    expect(stage && stage.kind === "stage" && stage.decksY).toBe(2);
    expect(doc.elements.filter((element) => element.kind === "bar")).toHaveLength(2);
    expect(doc.elements.filter((element) => element.kind === "door" && element.double)).toHaveLength(3);
    expect(doc.elements.filter((element) => element.kind === "window").length).toBeGreaterThanOrEqual(4);
    expect(doc.elements.filter((element) => element.kind === "pillar").length).toBeGreaterThanOrEqual(8);
  });

  it("notches the lower-right corner", () => {
    const top = doc.boundary.filter((point) => point.y === Math.min(...doc.boundary.map((p) => p.y)));
    const bottom = doc.boundary.filter((point) => point.y === Math.max(...doc.boundary.map((p) => p.y)));
    const topWidth = Math.max(...top.map((point) => point.x)) - Math.min(...top.map((point) => point.x));
    const bottomWidth = Math.max(...bottom.map((point) => point.x)) - Math.min(...bottom.map((point) => point.x));
    expect(bottomWidth).toBeLessThan(topWidth);
  });

  it("closes the number gap when a numbered table is deleted", () => {
    const id = doc.tables.find((table) => table.number === 5)!.id;
    const next = deleteItems(doc, [id]);
    expect(next.tables).toHaveLength(18);
    expect(numberingProblems(next.tables)).toEqual([]);
    expect(next.tables.some((table) => table.number === 0)).toBe(true);
    const positives = next.tables
      .map((table) => table.number)
      .filter((n): n is number => n !== null && n > 0)
      .sort((a, b) => a - b);
    expect(positives).toEqual(Array.from({ length: 17 }, (_, index) => index + 1));
  });
});
