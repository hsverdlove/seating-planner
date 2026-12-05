// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBlankProject } from "../model/template";
import type { ProjectDocument } from "../model/types";
import { initialUi, useStore } from "../state/store";
import { DialogHost } from "./dialogs";
import { Toolbar } from "./Toolbar";

const saveProject = vi.fn(async (_doc: ProjectDocument) => undefined);
const listProjects = vi.fn(async () => [] as { id: string; name: string; updatedAt: string }[]);
const projectToOpenAfterTrash = vi.fn(async (_id: string): Promise<ProjectDocument | null> => null);

vi.mock("../persistence/db", () => ({
  listProjects: () => listProjects(),
  listTrashedProjects: vi.fn(async () => []),
  loadProject: vi.fn(async () => null),
  saveProject: (doc: ProjectDocument) => saveProject(doc),
  deleteProject: vi.fn(async () => undefined),
  emptyLocalTrash: vi.fn(async () => undefined),
  projectToOpenAfterTrash: (id: string) => projectToOpenAfterTrash(id),
  readImageFile: vi.fn(),
  readJsonFile: vi.fn(),
  saveProjectFile: vi.fn(),
  saveTextFile: vi.fn(),
}));

vi.mock("../firebase/api", () => ({
  readMembers: vi.fn(async () => null),
  listCloudProjects: vi.fn(async () => []),
  loadCloudProject: vi.fn(async () => null),
  pushProject: vi.fn(async () => undefined),
  deleteCloudProject: vi.fn(async () => undefined),
  uploadProject: vi.fn(async () => undefined),
}));

afterEach(() => {
  cleanup();
  saveProject.mockClear();
  listProjects.mockReset();
  listProjects.mockResolvedValue([]);
  projectToOpenAfterTrash.mockReset();
  projectToOpenAfterTrash.mockResolvedValue(null);
});

function renderApp() {
  render(
    <>
      <Toolbar />
      <DialogHost />
    </>,
  );
}

describe("Move to Trash", () => {
  it("cancels from the file menu when Escape is pressed", () => {
    const doc = { ...createBlankProject("open-plan"), name: "Dinner" };
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));
    expect(screen.getByRole("dialog", { name: "Move to Trash" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Move to Trash" })).toBeNull();
    expect(saveProject).not.toHaveBeenCalled();
    expect(useStore.getState().doc.id).toBe("open-plan");
  });

  it("trashes the open plan and opens another saved plan", async () => {
    const doc = { ...createBlankProject("open-plan"), name: "Dinner" };
    const other = createBlankProject("other-plan");
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    projectToOpenAfterTrash.mockResolvedValue(other);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));
    await waitFor(() => expect(useStore.getState().doc.id).toBe("other-plan"));
    const saved = saveProject.mock.calls[0]?.[0];
    expect(saved?.id).toBe("open-plan");
    expect(saved?.trashedAt).toEqual(expect.any(String));
  });

  it("offers Move to Trash on each file in Recent projects", async () => {
    const doc = { ...createBlankProject("open-plan"), name: "Dinner" };
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    listProjects.mockResolvedValue([{ id: "saved-plan", name: "Rehearsal", updatedAt: "2024-01-01T00:00:00.000Z" }]);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Recent projects" }));
    expect(await screen.findByRole("button", { name: "Move Rehearsal to Trash" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Move Rehearsal to Trash" }));
    expect(screen.getByRole("dialog", { name: "Move to Trash" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(saveProject).not.toHaveBeenCalled();
    expect(useStore.getState().doc.id).toBe("open-plan");
  });

  it("lists the Lithos rehearsal dinner next to the venue wedding plan", () => {
    useStore.setState({ doc: createBlankProject("open-plan"), past: [], future: [], ui: initialUi() });
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "New from template" }));
    expect(screen.getByRole("button", { name: "Venue wedding plan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lithos rehearsal dinner" })).toBeTruthy();
  });
});
