import { describe, expect, it } from "vitest";
import { chairCount, layoutChairs } from "../lib/chairs";
import { numberingProblems } from "../lib/numbering";
import { inchesToFeet } from "../lib/units";
import { deleteItems } from "./ops";
import { createLithosProject, createVenueProject } from "./template";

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

describe("Lithos rehearsal dinner", () => {
  const doc = createLithosProject("lithos-test");

  it("keeps the venue wedding plan as its own template", () => {
    expect(createVenueProject("venue").name).toBe("Venue plan");
    expect(doc.name).toBe("Lithos rehearsal dinner");
    expect(doc.people).toEqual([]);
    expect(doc.groups).toEqual([]);
  });

  it("uses a 40 by 52 ft room and six long-side rectangles", () => {
    expect(doc.boundary).toEqual([
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 52 },
      { x: 0, y: 52 },
    ]);
    expect(doc.tables.map((table) => [table.number, table.x, table.y, table.width, table.height, table.maxCapacity])).toEqual([
      [1, 15, 8, 12, 3, 12],
      [2, 33.5, 14, 3, 16, 16],
      [3, 7, 26, 3, 14, 14],
      [4, 18, 22, 3, 14, 14],
      [5, 29, 36, 12, 3, 12],
      [6, 29, 45, 12, 3, 12],
    ]);
    expect(doc.tables.reduce((sum, table) => sum + table.maxCapacity, 0)).toBe(80);
    for (const table of doc.tables) {
      expect(table.shape).toBe("rect");
      expect(table.endChairs).toBe(false);
      expect(table.oneSided).toBe(false);
      expect(table.sizeFromCapacity).toBe(false);
      const chairs = layoutChairs(table, 0);
      expect(chairs).toHaveLength(table.maxCapacity);
      const alongX = table.width >= table.height;
      for (const chair of chairs) {
        if (alongX) expect(Math.abs(chair.x)).toBeLessThanOrEqual(table.width / 2);
        else expect(Math.abs(chair.y)).toBeLessThanOrEqual(table.height / 2);
      }
    }
  });

  it("marks the fireplace, alcove, kitchen, entrance, and servers", () => {
    const fireplace = doc.elements.find((element) => element.kind === "bar" && element.label === "Fireplace");
    const servers = doc.elements.find((element) => element.kind === "bar" && element.label === "Servers");
    const alcove = doc.elements.find((element) => element.kind === "wall");
    const kitchen = doc.elements.find((element) => element.id === "kitchen-door");
    const entrance = doc.elements.find((element) => element.id === "entrance-door");
    expect(fireplace).toMatchObject({ x: 20, y: 1.4, width: 8, height: 1.6 });
    expect(servers).toMatchObject({ x: 38.6, y: 22, width: 1.75, height: 6 });
    expect(alcove).toMatchObject({ x1: 7, y1: 0, x2: 7, y2: 6 });
    expect(doc.elements.find((element) => element.kind === "label" && element.text === "Alcove")).toMatchObject({ x: 3.5, y: 3 });
    expect(kitchen).toMatchObject({ x: 0, y: 32, rotation: 90, width: 3, double: false });
    expect(doc.elements.find((element) => element.kind === "label" && element.text === "Kitchen")).toMatchObject({ x: 3.2, y: 32 });
    expect(entrance).toMatchObject({ x: 12, y: 52, width: 4, double: true });
    expect(doc.elements.find((element) => element.kind === "label" && element.text === "Entrance")).toMatchObject({ x: 12, y: 49.2 });
  });
});
