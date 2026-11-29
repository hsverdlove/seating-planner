import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { tableLabelLayout, type TableLabelInput } from "./tableLabels";

const round: TableLabelInput = {
  shape: "round",
  width: 6,
  height: 6,
  name: "Family",
  number: 1,
  oneSided: false,
  seated: 14,
  maxCapacity: 10,
  zoom: 12,
};

describe("table labels", () => {
  it("centers the number and stacks the name above the count inside a round table", () => {
    const layout = tableLabelLayout(round);
    expect(layout.numberX).toBe(0);
    expect(layout.numberY).toBe(0);
    expect(layout.numberSize).toBeLessThan(32 / round.zoom);
    expect(layout.nameText).toBe("Family");
    expect(layout.nameOutside).toBe(false);
    expect(layout.nameY).toBeLessThan(0);
    expect(layout.countText).toBe("14/10");
    expect(layout.countY).toBeGreaterThan(0);
    expect(Math.abs(layout.nameY + layout.countY)).toBeLessThan(0.05);
    expect(layout.countY + layout.countSize / 2).toBeLessThan(round.height / 2 - 0.2);
    expect(Math.abs(layout.nameY) + layout.nameSize / 2).toBeLessThan(round.height / 2 - 0.2);
  });

  it("uses the same center for oval, rect, and one-sided tables", () => {
    for (const shape of ["oval", "rect"] as const) {
      const layout = tableLabelLayout({ ...round, shape, name: "", seated: 4, maxCapacity: 10 });
      expect(layout.numberX).toBe(0);
      expect(layout.numberY).toBe(0);
      expect(layout.countText).toBeNull();
      expect(layout.nameText).toBeNull();
    }
    const sided = tableLabelLayout({ ...round, shape: "rect", oneSided: true, name: "", seated: 2, maxCapacity: 8 });
    expect(sided.numberX).toBe(0);
    expect(sided.numberY).toBe(0);
  });

  it("parks a sweetheart name above the rect, clear of the chairs", () => {
    const layout = tableLabelLayout({
      shape: "rect",
      width: 6,
      height: 2.5,
      name: "Sweetheart",
      number: 0,
      oneSided: true,
      seated: 2,
      maxCapacity: 2,
      zoom: 12,
    });
    expect(layout.numberY).toBe(0);
    expect(layout.numberSize).toBeLessThanOrEqual(2.5 - 0.4);
    expect(layout.nameOutside).toBe(true);
    expect(layout.nameY).toBeLessThan(-2.5 / 2);
    expect(layout.nameText).toBe("Sweetheart");
    expect(layout.countText).toBeNull();
    const zoomedOut = tableLabelLayout({
      shape: "rect",
      width: 6,
      height: 2.5,
      name: "Sweetheart",
      number: 0,
      oneSided: true,
      seated: 2,
      maxCapacity: 2,
      zoom: 8,
    });
    expect(zoomedOut.nameText).toBe("Sweetheart");
    expect(zoomedOut.nameOutside).toBe(true);
  });

  it("keeps a long name in full, above the number and clear of the count", () => {
    const name = "The Very Long Family Name";
    const layout = tableLabelLayout({ ...round, name });
    expect(layout.nameText).toBe(name);
    expect(layout.nameText).not.toContain("…");
    expect(layout.nameY).toBeLessThan(layout.numberY);
    expect(layout.numberY).toBe(0);
    expect(layout.countText).toBe("14/10");
    expect(layout.countY).toBeGreaterThan(layout.numberY);
    expect(layout.nameOutside).toBe(false);
  });

  it("lets a long sweetheart name run past the rectangle on one line", () => {
    const name = "The Very Long Sweetheart Table";
    const layout = tableLabelLayout({
      shape: "rect",
      width: 6,
      height: 2.5,
      name,
      number: 0,
      oneSided: true,
      seated: 2,
      maxCapacity: 2,
      zoom: 12,
    });
    expect(layout.nameText).toBe(name);
    expect(layout.nameOutside).toBe(true);
    expect(layout.nameY).toBeLessThan(-2.5 / 2);
    expect(layout.numberY).toBe(0);
    expect(layout.countText).toBeNull();
  });

  it("centers digits with central baseline and tabular figures", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
    expect(css).toMatch(/\.table-number[\s\S]*dominant-baseline:\s*central/);
    expect(css).toMatch(/\.table-number[\s\S]*tabular-nums/);
  });
});