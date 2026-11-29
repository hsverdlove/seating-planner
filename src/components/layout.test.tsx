// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createVenueProject } from "../model/template";
import { initialUi, useStore } from "../state/store";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FloorPlan } from "./FloorPlan";
import { Properties } from "./Properties";
import { SettingsDialog } from "./SettingsDialog";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

afterEach(() => cleanup());

describe("field layout", () => {
  it("keeps a checkbox beside its label and lets two number fields share the row", () => {
    const doc = createVenueProject("layout");
    const table = doc.tables.find((item) => item.number === 1)!;
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), selection: [table.id] } });
    render(
      <>
        <Properties />
        <SettingsDialog onClose={() => undefined} />
      </>,
    );

    const checkbox = screen.getByRole("checkbox", { name: "Size follows capacity" });
    const label = checkbox.closest("label") as HTMLLabelElement;
    const labelStyle = getComputedStyle(label);
    const boxStyle = getComputedStyle(checkbox);
    expect(labelStyle.display).toBe("flex");
    expect(labelStyle.flexDirection).toBe("row");
    expect(labelStyle.flexWrap).toBe("nowrap");
    expect(labelStyle.alignItems).toBe("center");
    expect(label.firstElementChild).toBe(checkbox);
    expect(checkbox.nextSibling?.textContent).toMatch(/Size follows capacity/);
    expect(parseFloat(boxStyle.width)).toBeLessThan(20);
    expect(boxStyle.flexGrow).toBe("0");

    for (const name of ["Min seats", "Max seats", "X (ft)", "Y (ft)"]) {
      const input = screen.getByRole("spinbutton", { name });
      const split = input.closest(".split") as HTMLElement;
      const columns = getComputedStyle(split).gridTemplateColumns;
      expect(columns).toContain("minmax(0");
      expect(getComputedStyle(input).maxWidth).toBe("100%");
      expect(getComputedStyle(input).boxSizing).toBe("border-box");
    }

    const grid = screen.getByRole("checkbox", { name: "Show grid" });
    expect(getComputedStyle(grid.closest("label") as HTMLElement).flexDirection).toBe("row");
    expect(getComputedStyle(grid).width).toBe(getComputedStyle(checkbox).width);
  });
});

describe("assign mode copy", () => {
  it("describes dragging, not tapping a group then a table", () => {
    useStore.setState({
      doc: createVenueProject("banner"),
      past: [],
      future: [],
      ui: { ...initialUi(), mode: "assign" },
    });
    render(<FloorPlan />);
    expect(screen.getByText("Drag a chair to move that group. Drag a table to move its guests.")).toBeTruthy();
    expect(screen.queryByText(/tap a group/i)).toBeNull();
  });
});
