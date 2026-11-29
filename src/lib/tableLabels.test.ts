import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { tableLabelLayout, wrapTableName, type TableLabelInput } from "./tableLabels";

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
  it("keeps a short name on one straight line above the number and the count below", () => {
    for (const shape of ["round", "oval", "rect"] as const) {
      const layout = tableLabelLayout({ ...round, shape });
      expect(layout.numberX).toBe(0);
      expect(layout.numberY).toBe(0);
      expect(layout.nameLines).toEqual(["Family"]);
      expect(layout.nameText).toBe("Family");
      expect(layout.nameY).toBeLessThan(layout.numberY);
      expect(layout.nameY + layout.nameSize / 2).toBeLessThan(-layout.numberSize / 2);
      expect(layout.countText).toBe("14/14");
      expect(layout.countOver).toBe(true);
      expect(layout.countY).toBeGreaterThan(0);
    }
  });

  it("wraps on spaces into two lines and never cuts a word", () => {
    expect(wrapTableName("College Friends", 3, 1)).toEqual(["College", "Friends"]);
    expect(wrapTableName("Bride's Family", 3, 1)).toEqual(["Bride's", "Family"]);
    expect(wrapTableName("Supercalifragilistic", 2, 1)).toEqual(["Supercalifragilistic"]);
    const layout = tableLabelLayout({ ...round, name: "College Friends", seated: 4, maxCapacity: 10 });
    expect(layout.nameLines).toEqual(["College", "Friends"]);
    expect(layout.nameLines.join(" ")).toBe("College Friends");
    expect(layout.nameLineY).toHaveLength(2);
    expect(layout.nameLineY[0]).toBeLessThan(layout.nameLineY[1]);
    expect(layout.nameLineY[1] + layout.nameSize / 2).toBeLessThan(-layout.numberSize / 2);
    expect(layout.countText).toBe("4/10");
    expect(layout.countOver).toBe(false);
    expect(layout.nameText).not.toContain("…");
  });

  it("puts every extra word on the second line instead of a third", () => {
    const name = "The Very Long Family Name";
    const layout = tableLabelLayout({ ...round, name, seated: 4, maxCapacity: 10 });
    expect(layout.nameLines).toHaveLength(2);
    expect(layout.nameLines.join(" ")).toBe(name);
    expect(layout.nameLineY[1]).toBeLessThan(layout.numberY);
    expect(layout.countY).toBeGreaterThan(layout.numberY);
  });

  it("parks a sweetheart name above the rect, wrapping a long one clear of the number", () => {
    const short = tableLabelLayout({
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
    expect(short.nameLines).toEqual(["Sweetheart"]);
    expect(short.nameOutside).toBe(true);
    expect(short.nameY).toBeLessThan(-2.5 / 2);
    expect(short.countText).toBe("2/2");
    expect(short.countOver).toBe(false);

    const name = "The Very Long Sweetheart Table";
    const long = tableLabelLayout({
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
    expect(long.nameLines).toHaveLength(2);
    expect(long.nameLines.join(" ")).toBe(name);
    expect(long.nameLineY[1]).toBeLessThan(-2.5 / 2);
    expect(long.nameLineY[1] + long.nameSize / 2).toBeLessThan(-long.numberSize / 2);
  });

  it("centers digits with central baseline and colors only an overfull count", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
    expect(css).toMatch(/\.table-number[\s\S]*dominant-baseline:\s*central/);
    expect(css).toMatch(/\.table-number[\s\S]*tabular-nums/);
    expect(css).toMatch(/\.table-count\.over[^{]*\{[^}]*fill:\s*#9f2d2d/);
    expect(css).toMatch(/\.table-count \{[^}]*fill:\s*#6f6258/);
    expect(css).not.toMatch(/table-name-curve/);
    expect(css).toMatch(/\.table-name[\s\S]*paint-order:\s*stroke fill/);
    expect(css).toMatch(/\.table-name[\s\S]*stroke:\s*white/);
    expect(css).toMatch(/pointer-events:\s*none/);
  });

  it("draws the name and the count one pixel smaller than a 14px label, and leaves the number at 26", () => {
    const layout = tableLabelLayout({ ...round, zoom: 100, seated: 4, maxCapacity: 10 });
    expect(layout.nameSize * 100).toBeCloseTo(13, 5);
    expect(layout.countSize * 100).toBeCloseTo(13, 5);
    expect(layout.numberSize * 100).toBeCloseTo(26, 5);
  });
});
