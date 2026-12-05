// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { addGuest, assignGroupTable } from "../model/guests";
import { createVenueProject } from "../model/template";
import { initialUi, useStore } from "../state/store";
import { resolveSeatDrop } from "./assign";
import { FloorPlan } from "./FloorPlan";
import { flushPropertyEdits } from "./DraftNumber";
import { GuestPanel } from "./GuestPanel";
import { PrintView } from "./PrintView";
import { Properties } from "./Properties";
import { SettingsDialog } from "./SettingsDialog";
import { Toolbar } from "./Toolbar";

afterEach(() => cleanup());

function tableByNumber(number: number) {
  return useStore.getState().doc.tables.find((table) => table.number === number)!;
}

function seatedGroups() {
  let doc = addGuest(createVenueProject("highlight"), { full: "Ada Stone" });
  const ada = doc.groups[0].id;
  doc = addGuest(doc, { full: "Bea Stone", groupId: ada });
  doc = addGuest(doc, { full: "Cara Lane" });
  const cara = doc.groups.find((group) => group.id !== ada)!.id;
  doc = addGuest(doc, { full: "Dee Moss" });
  const dee = doc.groups.find((group) => group.id !== ada && group.id !== cara)!.id;
  const table1 = doc.tables.find((table) => table.number === 1)!;
  const table2 = doc.tables.find((table) => table.number === 2)!;
  doc = assignGroupTable(doc, ada, table1.id);
  doc = assignGroupTable(doc, cara, table2.id);
  useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), canvasSize: { w: 800, h: 600 } } });
  return { ada, cara, dee, table1, table2 };
}

function pickedGroups() {
  return [...document.querySelectorAll(".chair.picked")].map((chair) => chair.getAttribute("data-group"));
}

describe("Harry's latest feedback", () => {
  it("does not offer Clear project", () => {
    useStore.setState({ doc: createVenueProject("menu"), past: [], future: [], ui: initialUi() });
    render(<Toolbar />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.queryByRole("button", { name: "Clear project" })).toBeNull();
    expect(screen.getByRole("button", { name: "New project" })).toBeTruthy();
    const labels = [...document.querySelectorAll(".menu-pop button")].map((button) => button.textContent?.replace(/\s+/g, " ").trim());
    const recent = labels.indexOf("Recent projects");
    const trash = labels.indexOf("Trash…");
    const print = labels.indexOf("Print…");
    const share = labels.indexOf("Share");
    const guests = labels.indexOf("Import guests");
    expect(recent).toBeGreaterThan(-1);
    expect(trash).toBeGreaterThan(recent);
    expect(print).toBeLessThan(guests);
    expect(print).toBe(share === -1 ? trash + 1 : share + 1);
  });

  it("opens the group dialog from an occupied chair and ignores an empty one", () => {
    let doc = addGuest(createVenueProject("chair"), { full: "Ada Stone" });
    const groupId = doc.groups[0].id;
    const table = doc.tables.find((item) => item.number === 1)!;
    doc = assignGroupTable(doc, groupId, table.id);
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), canvasSize: { w: 800, h: 600 } } });
    render(
      <>
        <FloorPlan />
        <GuestPanel />
      </>,
    );
    const occupied = document.querySelector(`[data-id="${table.id}"][data-chair="0"]`) as Element;
    fireEvent.doubleClick(occupied);
    expect(useStore.getState().ui.editingGroupId).toBe(groupId);
    expect(screen.getByRole("dialog", { name: "Group" })).toBeTruthy();

    useStore.getState().patchUi({ editingGroupId: null });
    const empty = document.querySelector(`[data-id="${table.id}"][data-chair="1"]`) as Element;
    expect(empty).toBeTruthy();
    fireEvent.doubleClick(empty);
    expect(useStore.getState().ui.editingGroupId).toBeNull();
  });

  it("opens a hidden properties pane when a table is double-clicked", () => {
    const doc = createVenueProject("pane");
    const table = doc.tables.find((item) => item.number === 1)!;
    useStore.setState({
      doc,
      past: [],
      future: [],
      ui: { ...initialUi(), propertiesCollapsed: true, canvasSize: { w: 800, h: 600 } },
    });
    render(<FloorPlan />);
    const top = document.querySelector(`g[data-id="${table.id}"] .table-top`) as Element;
    fireEvent.doubleClick(top);
    expect(useStore.getState().ui.propertiesCollapsed).toBe(false);
    expect(useStore.getState().ui.selection).toContain(table.id);
  });

  it("keeps the rotate handle when the layout is locked", () => {
    const doc = createVenueProject("lock");
    const table = doc.tables.find((item) => item.number === 1)!;
    useStore.setState({
      doc: { ...doc, settings: { ...doc.settings, layoutLocked: true } },
      past: [],
      future: [],
      ui: { ...initialUi(), selection: [table.id], canvasSize: { w: 800, h: 600 } },
    });
    render(<FloorPlan />);
    expect(document.querySelector(`[data-id="${table.id}"][data-handle="rotate"]`)).toBeTruthy();
  });

  it("unassigns a seated group dropped on empty space", async () => {
    let doc = addGuest(createVenueProject("drop"), { full: "Bea Stone" });
    const groupId = doc.groups[0].id;
    const table = doc.tables.find((item) => item.number === 1)!;
    doc = assignGroupTable(doc, groupId, table.id);
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    await resolveSeatDrop(
      { kind: "seated-group", id: groupId, sourceTableId: table.id, x: 0, y: 0, overId: null, overKind: null },
      { id: null, kind: null },
    );
    expect(useStore.getState().doc.groups.find((group) => group.id === groupId)?.tableId).toBeNull();
  });

  it("saves a numeric draft onto the original table when another object is clicked", () => {
    const doc = createVenueProject("draft");
    const first = doc.tables.find((item) => item.number === 1)!;
    const second = doc.tables.find((item) => item.number === 2)!;
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), selection: [first.id] } });
    render(<Properties />);
    const input = screen.getByRole("spinbutton", { name: "Max seats" }) as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "14" } });
    document.documentElement.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    useStore.getState().patchUi({ selection: [second.id] });
    expect(tableByNumber(1).maxCapacity).toBe(14);
    expect(tableByNumber(2).maxCapacity).not.toBe(14);
  });

  it("saves a name draft the same way, and Escape drops it", () => {
    const doc = createVenueProject("name");
    const table = doc.tables.find((item) => item.number === 1)!;
    useStore.setState({ doc, past: [], future: [], ui: { ...initialUi(), selection: [table.id] } });
    render(<Properties />);
    const name = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
    fireEvent.focus(name);
    fireEvent.change(name, { target: { value: "Head table" } });
    flushPropertyEdits();
    expect(tableByNumber(1).name).toBe("Head table");

    fireEvent.focus(name);
    fireEvent.change(name, { target: { value: "Nope" } });
    fireEvent.keyDown(name, { key: "Escape" });
    fireEvent.blur(name);
    expect(tableByNumber(1).name).toBe("Head table");
  });

  it("highlights every assigned chair of a selected group, and only while that selection stands", () => {
    const { ada, cara, dee, table1, table2 } = seatedGroups();
    render(
      <>
        <FloorPlan />
        <GuestPanel />
        <PrintView />
      </>,
    );

    fireEvent.click(screen.getByRole("row", { name: /Ada and Bea Stone/ }));
    expect(useStore.getState().ui.selectedGroupId).toBe(ada);
    expect(pickedGroups()).toEqual([ada, ada]);
    expect(document.querySelectorAll(`[data-id="${table1.id}"].chair.picked`)).toHaveLength(2);
    expect(document.querySelector(`[data-id="${table2.id}"].chair.picked`)).toBeNull();

    const caraChair = document.querySelector(`[data-id="${table2.id}"][data-group="${cara}"]`) as Element;
    fireEvent.pointerMove(caraChair);
    expect(caraChair.classList.contains("hot")).toBe(true);
    expect(caraChair.classList.contains("picked")).toBe(false);
    expect(pickedGroups()).toEqual([ada, ada]);
    const adaChair = document.querySelector(`[data-id="${table1.id}"][data-group="${ada}"]`) as Element;
    fireEvent.pointerMove(adaChair);
    expect(adaChair.classList.contains("hot")).toBe(true);
    expect(adaChair.classList.contains("picked")).toBe(true);

    fireEvent.click(screen.getByRole("row", { name: /Cara Lane/ }));
    expect(pickedGroups()).toEqual([cara]);

    fireEvent.click(screen.getByRole("row", { name: /Dee Moss/ }));
    expect(useStore.getState().ui.selectedGroupId).toBe(dee);
    expect(pickedGroups()).toEqual([]);

    fireEvent.click(screen.getByRole("row", { name: /Ada and Bea Stone/ }));
    expect(pickedGroups()).toEqual([ada, ada]);
    fireEvent.click(screen.getByRole("row", { name: /Ada and Bea Stone/ }));
    expect(useStore.getState().ui.selectedGroupId).toBeNull();
    expect(pickedGroups()).toEqual([]);

    fireEvent.click(screen.getByRole("row", { name: /Cara Lane/ }));
    fireEvent.pointerDown(document.querySelector(".catch") as Element);
    expect(useStore.getState().ui.selectedGroupId).toBeNull();
    expect(pickedGroups()).toEqual([]);

    fireEvent.click(screen.getByRole("row", { name: /Ada and Bea Stone/ }));
    fireEvent.pointerDown(document.querySelector(`g[data-id="${table2.id}"] .table-top`) as Element);
    expect(useStore.getState().ui.selectedGroupId).toBeNull();
    expect(pickedGroups()).toEqual([]);

    fireEvent.click(screen.getByRole("row", { name: /Ada and Bea Stone/ }));
    expect(document.querySelector(".print-root .chair.picked, .print-root .chair.hot")).toBeNull();
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
    const printCss = css.slice(css.indexOf("@media print"));
    expect(printCss).toContain(".chair.picked rect");
    expect(printCss).toContain("stroke: #241c18");
    expect(printCss).not.toContain("#1d4e89");
    expect(printCss).not.toContain("#2f9d57");
  });

  it("switches to Assign mode when the layout is locked", () => {
    useStore.setState({ doc: createVenueProject("lock-mode"), past: [], future: [], ui: { ...initialUi(), mode: "layout", tool: "select" } });
    render(<SettingsDialog onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Lock layout" }));
    expect(useStore.getState().doc.settings.layoutLocked).toBe(true);
    expect(useStore.getState().ui).toMatchObject({ mode: "assign", tool: "select" });
  });
});
