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
  it("curves a round name over the center and keeps the number above the count", () => {
    const layout = tableLabelLayout(round);
    expect(layout.numberX).toBe(0);
    expect(layout.numberY).toBe(0);
    expect(layout.numberSize).toBeLessThan(32 / round.zoom);
    expect(layout.nameText).toBe("Family");
    expect(layout.nameCurve).not.toBeNull();
    expect(layout.nameCurve!.startX).toBeLessThan(0);
    expect(layout.nameCurve!.endX).toBeGreaterThan(0);
    expect(layout.nameCurve!.apexY).toBeLessThan(0);
    expect(layout.nameCurve!.apexY).toBeLessThan(layout.nameCurve!.startY);
    expect(layout.nameCurve!.d).toContain("C");
    expect(layout.nameCurve!.apexY).toBeLessThan(-round.height / 2);
    expect(layout.nameCurve!.apexY).toBeGreaterThan(-round.height / 2 - 0.4);
    expect(layout.nameOutside).toBe(false);
    expect(layout.countText).toBe("14/14");
    expect(layout.countOver).toBe(true);
    expect(layout.countY).toBeGreaterThan(0);
  });

  it("curves an oval name and keeps a rect name straight", () => {
    const oval = tableLabelLayout({ ...round, shape: "oval", width: 8, height: 5, name: "Patio", seated: 4, maxCapacity: 10 });
    expect(oval.nameCurve).not.toBeNull();
    expect(oval.nameCurve!.d).toContain("C");
    expect(oval.countText).toBe("4/10");
    expect(oval.countOver).toBe(false);
    const rect = tableLabelLayout({ ...round, shape: "rect", name: "Head", seated: 4, maxCapacity: 10 });
    expect(rect.nameCurve).toBeNull();
    expect(rect.nameText).toBe("Head");
    expect(rect.nameY).toBeLessThan(0);
    expect(rect.countText).toBe("4/10");
    expect(rect.countY).toBeGreaterThan(0);
    expect(Math.abs(rect.nameY + rect.countY)).toBeLessThan(0.05);
  });

  it("parks a sweetheart name above the rect and still counts the seats", () => {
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
    expect(layout.nameCurve).toBeNull();
    expect(layout.nameOutside).toBe(true);
    expect(layout.nameY).toBeLessThan(-2.5 / 2);
    expect(layout.nameText).toBe("Sweetheart");
    expect(layout.countText).toBe("2/2");
    expect(layout.countOver).toBe(false);
    expect(layout.countY).toBeGreaterThan(0);
  });

  it("curves typical round-table names instead of falling back to a straight line", () => {
    for (const name of ["Family", "College Friends", "Bride's Family"]) {
      const layout = tableLabelLayout({ ...round, name, seated: 4, maxCapacity: 10 });
      expect(layout.nameText).toBe(name);
      expect(layout.nameCurve, name).not.toBeNull();
      expect(layout.nameCurve!.d).toContain("C");
      expect(layout.nameCurve!.startX).toBeLessThan(0);
      expect(layout.nameCurve!.endX).toBeGreaterThan(0);
    }
  });

  it("keeps a name that will not fit the arc, in full and on one straight line", () => {
    const name = "The Very Long Family Name That Runs Past The Whole Table";
    const layout = tableLabelLayout({ ...round, name, seated: 4, maxCapacity: 10 });
    expect(layout.nameText).toBe(name);
    expect(layout.nameText).not.toContain("…");
    expect(layout.nameCurve).toBeNull();
    expect(layout.nameY).toBeLessThan(layout.numberY);
    expect(layout.countText).toBe("4/10");
    expect(layout.countY).toBeGreaterThan(layout.numberY);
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
    expect(layout.nameCurve).toBeNull();
    expect(layout.nameOutside).toBe(true);
    expect(layout.nameY).toBeLessThan(-2.5 / 2);
    expect(layout.numberY).toBe(0);
    expect(layout.countText).toBe("2/2");
  });

  it("centers digits with central baseline and colors only an overfull count", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
    expect(css).toMatch(/\.table-number[\s\S]*dominant-baseline:\s*central/);
    expect(css).toMatch(/\.table-number[\s\S]*tabular-nums/);
    expect(css).toMatch(/\.table-count\.over[^{]*\{[^}]*fill:\s*#9f2d2d/);
    expect(css).toMatch(/\.table-count \{[^}]*fill:\s*#6f6258/);
  });
});
