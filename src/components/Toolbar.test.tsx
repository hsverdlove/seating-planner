// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { initialUi, useStore } from "../state/store";
import { createVenueProject } from "../model/template";
import { Toolbar } from "./Toolbar";

afterEach(() => cleanup());

function active(name: string) {
  return screen.getByRole("button", { name }).className.includes("active");
}

describe("tool radio group", () => {
  it("keeps exactly one of Select, Pan, Assign, and Number active", () => {
    useStore.setState({ doc: createVenueProject("tools"), past: [], future: [], ui: initialUi() });
    render(<Toolbar />);
    expect(active("Select")).toBe(true);
    expect(active("Pan")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Pan" }));
    expect(active("Pan")).toBe(true);
    expect(active("Select")).toBe(false);
    expect(active("Assign seats")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Assign seats" }));
    expect(active("Assign seats")).toBe(true);
    expect(active("Pan")).toBe(false);
    expect(active("Select")).toBe(false);
    expect(active("Number tables")).toBe(false);
    expect(useStore.getState().ui).toMatchObject({ mode: "assign", tool: "select" });

    fireEvent.click(screen.getByRole("button", { name: "Number tables" }));
    expect(active("Number tables")).toBe(true);
    expect(active("Assign seats")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(active("Select")).toBe(true);
    expect(active("Number tables")).toBe(false);
    expect(useStore.getState().ui).toMatchObject({ mode: "layout", tool: "select" });

    fireEvent.click(screen.getByRole("button", { name: "Pan" }));
    fireEvent.click(screen.getByRole("button", { name: "Pan" }));
    expect(active("Pan")).toBe(true);
    expect(useStore.getState().ui.tool).toBe("pan");
  });
});
