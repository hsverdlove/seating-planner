import { describe, expect, it } from "vitest";
import { createBlankProject, createVenueProject } from "../model/template";
import { openExistingProject } from "./open";
import { initialUi, useStore } from "./store";

describe("opening a project", () => {
  it("starts an existing plan in Assign mode and leaves a new plan in Select", () => {
    useStore.setState({ doc: createBlankProject("blank"), past: [], future: [], ui: { ...initialUi(), mode: "number", tool: "pan" } });
    const saved = createVenueProject("saved");
    saved.settings.layoutLocked = true;
    openExistingProject(saved);
    expect(useStore.getState().doc.id).toBe("saved");
    expect(useStore.getState().doc.settings.layoutLocked).toBe(true);
    expect(useStore.getState().ui).toMatchObject({ mode: "assign", tool: "select" });

    useStore.getState().replace(createBlankProject("fresh"));
    expect(useStore.getState().ui).toMatchObject({ mode: "layout", tool: "select" });
  });
});
