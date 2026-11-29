import { describe, expect, it } from "vitest";
import { createBlankProject, createVenueProject } from "../model/template";
import { openExistingProject } from "./open";
import { initialUi, useStore } from "./store";

describe("opening a project", () => {
  it("starts an existing plan in Assign mode and leaves a new plan in Select", () => {
    useStore.setState({ doc: createBlankProject("blank"), past: [], future: [], ui: { ...initialUi(), mode: "number", tool: "pan" } });
    openExistingProject(createVenueProject("saved"));
    expect(useStore.getState().doc.id).toBe("saved");
    expect(useStore.getState().ui).toMatchObject({ mode: "assign", tool: "select" });

    useStore.getState().replace(createBlankProject("fresh"));
    expect(useStore.getState().ui).toMatchObject({ mode: "layout", tool: "select" });
  });
});
