// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addGuest } from "../model/guests";
import { createVenueProject } from "../model/template";
import { initialUi, useStore } from "../state/store";
import { DialogHost } from "./dialogs";
import { GroupDialog } from "./GroupDialog";
import { SettingsDialog } from "./SettingsDialog";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem("seating-planner:show-tags");
});

function seed() {
  let doc = createVenueProject("test");
  doc = addGuest(doc, { full: "Alice Chen", tags: ["vip"] });
  doc = addGuest(doc, { full: "Bob Patel" });
  useStore.setState({ doc, past: [], future: [], ui: initialUi() });
  return useStore.getState().doc;
}

function OpenGroup({ id, onClose }: { id: string; onClose: () => void }) {
  const group = useStore((state) => state.doc.groups.find((item) => item.id === id) ?? null);
  if (!group) return null;
  return <GroupDialog group={group} onClose={onClose} />;
}

describe("group dialog", () => {
  it("hides every tag field until the one toggle is on, and does not add a tag just by picking it", () => {
    const doc = seed();
    render(
      <>
        <DialogHost />
        <OpenGroup id={doc.groups[0].id} onClose={() => undefined} />
      </>,
    );
    expect(screen.queryByText("Group tags")).toBeNull();
    expect(screen.queryByLabelText("Tags for Alice Chen: new")).toBeNull();

    expect(screen.queryByRole("button", { name: "Show guest tags" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show group and guest tags" }));
    expect(screen.getByText("Group tags")).toBeTruthy();
    expect(screen.getByLabelText("Tags for Alice Chen: new")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide group and guest tags" }));
    expect(screen.queryByText("Group tags")).toBeNull();
    expect(screen.queryByLabelText("Tags for Alice Chen: new")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show group and guest tags" }));

    fireEvent.change(screen.getByLabelText("Group tags: existing"), { target: { value: "vip" } });
    expect(useStore.getState().doc.groups[0].tags).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Add selected Group tags" }));
    expect(useStore.getState().doc.groups[0].tags).toEqual(["vip"]);
  });

  it("keeps the tag toggle on for the next group dialog until it is turned off", () => {
    const doc = seed();
    const { unmount } = render(<OpenGroup id={doc.groups[0].id} onClose={() => undefined} />);
    expect(screen.queryByText("Group tags")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show group and guest tags" }));
    unmount();
    cleanup();

    render(<OpenGroup id={doc.groups[1].id} onClose={() => undefined} />);
    expect(screen.getByRole("button", { name: "Hide group and guest tags" })).toBeTruthy();
    expect(screen.getByText("Group tags")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide group and guest tags" }));
    cleanup();

    render(<OpenGroup id={doc.groups[0].id} onClose={() => undefined} />);
    expect(screen.getByRole("button", { name: "Show group and guest tags" })).toBeTruthy();
    expect(screen.queryByText("Group tags")).toBeNull();
    expect(localStorage.getItem("seating-planner:show-tags")).toBeNull();
  });

  it("lists merge targets in the same alphabetical order as the guest pane", () => {
    let doc = createVenueProject("sort");
    doc = addGuest(doc, { full: "Zoe Adams" });
    doc = addGuest(doc, { full: "Mia Chen" });
    doc = addGuest(doc, { full: "Amy Brooks" });
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    render(<OpenGroup id={doc.groups[0].id} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Merge..." }));
    const options = [...screen.getByLabelText("Group to merge into").querySelectorAll("option")].map((option) => option.textContent);
    expect(options).toEqual(["Choose a group…", "Amy Brooks", "Mia Chen"]);
  });

  it("merges the open group into the chosen group only after OK", () => {
    const doc = seed();
    const onClose = vi.fn();
    const alice = doc.groups[0].id;
    const bob = doc.groups[1].id;
    render(
      <>
        <DialogHost />
        <OpenGroup id={alice} onClose={onClose} />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Merge..." }));
    expect(screen.getByText(/Select group to merge Alice Chen into:/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Group to merge into"), { target: { value: bob } });
    expect(useStore.getState().doc.groups.map((group) => group.id)).toEqual([alice, bob]);
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    const groups = useStore.getState().doc.groups;
    expect(groups.map((group) => group.id)).toEqual([bob]);
    expect(groups[0].memberIds).toHaveLength(2);
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes only the merge dialog on Escape", () => {
    const doc = seed();
    const onClose = vi.fn();
    render(
      <>
        <DialogHost />
        <OpenGroup id={doc.groups[0].id} onClose={onClose} />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Merge..." }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByLabelText("Group to merge into")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Group" })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("confirms delete in the app instead of a native dialog", () => {
    const doc = seed();
    const onClose = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockImplementation(() => true);
    render(
      <>
        <DialogHost />
        <OpenGroup id={doc.groups[0].id} onClose={onClose} />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Delete group" })).toBeTruthy();
    expect(screen.getByText("Delete Alice Chen and everyone in it?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Group" })).toBeTruthy();
  });
});

describe("settings dialog", () => {
  it("closes when the click is outside the window", () => {
    const onClose = vi.fn();
    render(<SettingsDialog onClose={onClose} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Close" }).parentElement?.classList.contains("dialog-actions")).toBe(true);
  });
});
