// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { setTableCapacity } from "../model/ops";
import { createVenueProject } from "../model/template";
import { initialUi, useStore } from "../state/store";
import { Properties } from "./Properties";

afterEach(() => cleanup());

function tableByNumber(number: number) {
  return useStore.getState().doc.tables.find((table) => table.number === number)!;
}

describe("property numbers", () => {
  it("lets you replace Max seats instead of inserting digits into the old value", () => {
    const doc = createVenueProject("numbers");
    const table = doc.tables.find((item) => item.number === 1)!;
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), selection: [table.id] } });
    render(<Properties />);
    const input = screen.getByRole("spinbutton", { name: "Max seats" }) as HTMLInputElement;
    expect(input.value).toBe(String(table.maxCapacity));

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "1" } });
    expect(input.value).toBe("1");
    expect(tableByNumber(1).maxCapacity).toBe(table.maxCapacity);

    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(tableByNumber(1).maxCapacity).toBe(12);
  });

  it("applies a typed Mixed value to every selected table on Enter", () => {
    let doc = createVenueProject("mixed");
    const first = doc.tables.find((item) => item.number === 1)!;
    const second = doc.tables.find((item) => item.number === 2)!;
    doc = setTableCapacity(doc, second.id, { minCapacity: 8, maxCapacity: 8 });
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), selection: [first.id, second.id] } });
    render(<Properties />);
    const input = screen.getByRole("spinbutton", { name: "Max seats" }) as HTMLInputElement;
    expect(input.placeholder).toBe("Mixed");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "15" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(tableByNumber(1).maxCapacity).toBe(15);
    expect(tableByNumber(2).maxCapacity).toBe(15);
  });
});
