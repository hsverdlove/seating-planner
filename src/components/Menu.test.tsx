// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menu } from "./Menu";

afterEach(() => cleanup());

function renderMenu() {
  const onPick = vi.fn();
  render(
    <div>
      <button type="button">Outside</button>
      <Menu label="Add">
        <button type="button" onClick={onPick}>
          Round table
        </button>
      </Menu>
    </div>,
  );
  return onPick;
}

describe("toolbar menu", () => {
  it("closes when you click or tap outside it", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on Escape and does not close when the click is inside", () => {
    const onPick = renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Round table" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("button", { name: "Round table" }));
    expect(onPick).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
