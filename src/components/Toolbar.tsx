import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import {
  Armchair,
  Circle,
  Ellipsis,
  Columns3,
  Copy,
  DoorOpen,
  GalleryVerticalEnd,
  Hand,
  Hash,
  Image as ImageIcon,
  ListPlus,
  Maximize,
  Menu as MenuIcon,
  MousePointer2,
  Plus,
  RectangleHorizontal,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  Users,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { exportGroupsCsv, exportGuestsCsv } from "../lib/export";
import { calibrateUnderlay } from "../lib/geometry";
import { fitView, zoomAt } from "../lib/view";
import { boundaryFrame } from "../model/measure";
import { deleteItems, duplicateItems, quickAddTables, setUnderlay, type PlaceKind } from "../model/ops";
import { parseProject } from "../model/parse";
import { createBlankProject, createLithosProject, createVenueProject, venueUnderlayPlacement } from "../model/template";
import type { ProjectDocument, TableShape } from "../model/types";
import { deleteCloudProject, listCloudProjects, loadCloudProject, pushProject, readMembers, uploadProject, type CloudProjectSummary, type CloudUser } from "../firebase/api";
import { isFirebaseConfigured } from "../firebase/config";
import { dismissCloudProject, forgetCloudLink, isCloudDismissed, isCloudLinked, markCloudLinked } from "../firebase/links";
import { emailKey } from "../firebase/members";
import { patchCloudSession, useCloudSession } from "../firebase/session";
import { deleteProject, emptyLocalTrash, listProjects, listTrashedProjects, loadProject, projectToOpenAfterTrash, readImageFile, readJsonFile, saveProject, saveProjectFile, saveTextFile } from "../persistence/db";
import { planMenuAction, withTrashed, withoutTrash } from "../persistence/trash";
import { isDirty } from "../state/dirty";
import { openExistingProject } from "../state/open";
import { useStore } from "../state/store";
import { AccountButton, SyncStatus } from "./AccountButton";
import { holdCloudPushes } from "./CloudSync";
import { askAlert, askConfirm, askPrompt } from "./dialogs";
import { ShareDialog } from "./ShareDialog";
import { Menu } from "./Menu";
import { Modal } from "./Modal";
import { SettingsDialog } from "./SettingsDialog";

const PLACES: { kind: PlaceKind; label: string; icon: typeof Circle }[] = [
  { kind: "table-round", label: "Round table", icon: Circle },
  { kind: "table-oval", label: "Oval table", icon: Circle },
  { kind: "table-rect", label: "Rectangular table", icon: RectangleHorizontal },
  { kind: "table-head", label: "Head table", icon: RectangleHorizontal },
  { kind: "dance-circle", label: "Round dance floor", icon: Circle },
  { kind: "dance-rect", label: "Rectangular dance floor", icon: Square },
  { kind: "stage-decks", label: "Stage from 4×4 decks", icon: GalleryVerticalEnd },
  { kind: "stage-rect", label: "Stage rectangle", icon: RectangleHorizontal },
  { kind: "bar", label: "Bar", icon: RectangleHorizontal },
  { kind: "door", label: "Door", icon: DoorOpen },
  { kind: "window", label: "Window", icon: Columns3 },
  { kind: "pillar", label: "Pillar", icon: Square },
  { kind: "label", label: "Text label", icon: Type },
];

export function Toolbar() {
  const doc = useStore((state) => state.doc);
  const ui = useStore((state) => state.ui);
  const past = useStore((state) => state.past.length);
  const future = useStore((state) => state.future.length);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const cloud = useCloudSession();
  const configured = isFirebaseConfigured();
  const linkedHere = Boolean(cloud.user) && isCloudLinked(doc.id);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  useEffect(() => {
    if (!linkedHere || !cloud.user) {
      setOwnerEmail(null);
      return;
    }
    let cancel = false;
    void readMembers(doc.id)
      .then((members) => {
        if (!cancel) setOwnerEmail(members?.ownerEmail ?? "");
      })
      .catch(() => {
        if (!cancel) setOwnerEmail("");
      });
    return () => {
      cancel = true;
    };
  }, [doc.id, linkedHere, cloud.user]);
  const fileAction =
    !linkedHere || !cloud.user || ownerEmail === null
      ? "trash"
      : planMenuAction({ cloudLinked: true, ownerEmail, userEmail: cloud.user.email });
  const selection = ui.selection.filter((id) => id !== "boundary" && id !== "underlay");

  const zoom = (factor: number) => {
    const state = useStore.getState();
    state.patchUi({
      viewport: zoomAt(state.ui.viewport, state.ui.canvasSize.w / 2, state.ui.canvasSize.h / 2, state.ui.viewport.zoom * factor),
    });
  };
  const fit = () => {
    const state = useStore.getState();
    if (state.ui.canvasSize.w < 20) return;
    state.patchUi({ viewport: fitView(state.doc.boundary, state.ui.canvasSize.w, state.ui.canvasSize.h) });
  };

  return (
    <header className="toolbar">
      <Menu label="Menu" icon={<MenuIcon size={18} />} openEvent="seating-open-menu">
        <div className="menu-name">
          <ProjectName name={doc.name} />
        </div>
        <p className="menu-label">Project</p>
        <button type="button" onClick={() => confirmNew("Start a new blank room?", () => useStore.getState().replace(createBlankProject()))}>
          New project
        </button>
        <button type="button" onClick={() => setTemplatesOpen(true)}>
          New from template
        </button>
        <button type="button" onClick={() => setTraceOpen(true)}>
          Trace over an image…
        </button>
        <button type="button" onClick={() => void saveProjectFile(useStore.getState().doc, (suggested) => askPrompt("Save project as", suggested, "Save project"))}>
          Save project
        </button>
        <button type="button" onClick={() => void confirmReplace("Load another plan? Unsaved changes stay in Recent projects.", () => fileRef.current?.click())}>
          Load project
        </button>
        <button type="button" onClick={() => setProjectsOpen(true)}>
          Recent projects
        </button>
        <button type="button" onClick={() => void trashOrRemoveCurrent(cloud.user)}>
          {fileAction === "remove" ? "Remove from my list" : "Move to Trash"}
        </button>
        <button type="button" onClick={() => setTrashOpen(true)}>
          Trash…
        </button>
        {configured && (
          <button type="button" onClick={() => setShareOpen(true)}>
            Share
          </button>
        )}
        <button type="button" onClick={() => window.print()}>
          Print…
        </button>
        {configured && cloud.user && cloud.linkedId !== doc.id && (
          <button
            type="button"
            onClick={() => {
              const user = cloud.user;
              if (!user) return;
              void uploadProject(useStore.getState().doc, user)
                .then(() => {
                  markCloudLinked(useStore.getState().doc.id);
                  patchCloudSession({ linkedId: useStore.getState().doc.id });
                  setShareOpen(true);
                })
                .catch(() => void askAlert("That project could not be uploaded. If it already exists, ask the owner to share it.", "Upload failed"));
            }}
          >
            Upload this local project to cloud
          </button>
        )}
        <p className="menu-label">Guests</p>
        <button type="button" onClick={() => csvRef.current?.click()}>
          Import guests
        </button>
        <button type="button" onClick={() => void exportCsv("groups.csv", "Export groups", "Guest groups", exportGroupsCsv)}>
          Export groups
        </button>
        <button type="button" onClick={() => void exportCsv("guests.csv", "Export guest list", "Guest list", exportGuestsCsv)}>
          Export guest list
        </button>
        <p className="menu-label">Plan</p>
        <button type="button" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
      </Menu>
      <AccountButton />
      <SyncStatus />
      <ProjectName name={doc.name} />
      <div className="tool-group" role="group" aria-label="Tools">
        <IconButton
          label="Select"
          className={ui.mode === "layout" && ui.tool === "select" ? "active" : ""}
          onClick={() => useStore.getState().patchUi({ tool: "select", mode: "layout", placeKind: null })}
        >
          <MousePointer2 size={18} />
        </IconButton>
        <IconButton
          label="Pan"
          className={ui.mode === "layout" && ui.tool === "pan" ? "active" : ""}
          onClick={() => useStore.getState().patchUi({ tool: "pan", mode: "layout", placeKind: null })}
        >
          <Hand size={18} />
        </IconButton>
        <IconButton
          label="Assign seats"
          title="Assign seats. Drag a chair to move that group, or a table to move its guests."
          className={ui.mode === "assign" ? "active" : ""}
          onClick={() => useStore.getState().patchUi({ mode: "assign", tool: "select", placeKind: null })}
        >
          <Armchair size={18} />
        </IconButton>
        <IconButton
          label="Number tables"
          className={ui.mode === "number" ? "active" : ""}
          onClick={() =>
            useStore.getState().patchUi({
              mode: "number",
              tool: "select",
              placeKind: null,
              numberNext: ui.numberStartAtZero ? 0 : Math.max(1, ui.numberNext || 1),
            })
          }
        >
          <Hash size={18} />
        </IconButton>
      </div>
      <div className="tool-group" role="group" aria-label="Edit">
        <Menu label="Add" icon={<Plus size={18} />}>
          {PLACES.map((item) => (
            <button
              type="button"
              key={item.kind}
              onClick={() => useStore.getState().patchUi({ tool: "place", placeKind: item.kind })}
            >
              <item.icon size={16} />
              {item.label}
            </button>
          ))}
          <button type="button" onClick={() => useStore.getState().patchUi({ tool: "wall", wallStart: null })}>
            <RectangleHorizontal size={16} />
            Wall
          </button>
          <button type="button" onClick={() => setQuickOpen(true)}>
            <Plus size={16} />
            Quick-add tables…
          </button>
        </Menu>
        <IconButton className="wide-only" label="Duplicate" disabled={selection.length === 0} onClick={() => duplicateSelection()}>
          <Copy size={18} />
        </IconButton>
        <IconButton className="wide-only" label="Delete" disabled={selection.length === 0} onClick={() => removeSelection()}>
          <Trash2 size={18} />
        </IconButton>
      </div>
      <div className="tool-group wide-only" role="group" aria-label="History">
        <IconButton label="Undo" disabled={past === 0} onClick={() => useStore.getState().undo()}>
          <Undo2 size={18} />
        </IconButton>
        <IconButton label="Redo" disabled={future === 0} onClick={() => useStore.getState().redo()}>
          <Redo2 size={18} />
        </IconButton>
      </div>
      <div className="tool-group wide-only" role="group" aria-label="Zoom">
        <IconButton label="Zoom out" onClick={() => zoom(1 / 1.15)}>
          <ZoomOut size={18} />
        </IconButton>
        <IconButton label="Fit plan" onClick={fit}>
          <Maximize size={18} />
        </IconButton>
        <IconButton label="Zoom in" onClick={() => zoom(1.15)}>
          <ZoomIn size={18} />
        </IconButton>
      </div>
      <Menu label="More" icon={<Ellipsis size={18} />} className="narrow-only">
        <button type="button" disabled={selection.length === 0} onClick={() => duplicateSelection()}>
          Duplicate
        </button>
        <button type="button" disabled={selection.length === 0} onClick={() => removeSelection()}>
          Delete
        </button>
        <button type="button" disabled={past === 0} onClick={() => useStore.getState().undo()}>
          Undo
        </button>
        <button type="button" disabled={future === 0} onClick={() => useStore.getState().redo()}>
          Redo
        </button>
        <button type="button" onClick={() => zoom(1 / 1.15)}>
          Zoom out
        </button>
        <button type="button" onClick={fit}>
          Fit plan
        </button>
        <button type="button" onClick={() => zoom(1.15)}>
          Zoom in
        </button>
        <button type="button" onClick={() => useStore.getState().patchUi({ multiSelect: !ui.multiSelect })}>
          {ui.multiSelect ? "Stop selecting multiple" : "Select multiple"}
        </button>
      </Menu>
      <IconButton
        label={ui.multiSelect ? "Selecting multiple" : "Select multiple"}
        className={`multi-toggle${ui.multiSelect ? " active" : ""}`}
        onClick={() => useStore.getState().patchUi({ multiSelect: !ui.multiSelect })}
      >
        <ListPlus size={18} />
      </IconButton>
      <IconButton
        label="Guests"
        className={`guests-toggle${ui.guestSheetOpen ? " active" : ""}`}
        onClick={() => useStore.getState().patchUi({ guestSheetOpen: !ui.guestSheetOpen, sheetOpen: false })}
      >
        <Users size={18} />
      </IconButton>
      <span className="spacer" />
      {doc.underlay && (
        <IconButton
          label="Plan image"
          className={ui.selection.includes("underlay") ? "active" : ""}
          onClick={() => useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true })}
        >
          <ImageIcon size={18} />
        </IconButton>
      )}
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => void loadJson(event)} />
      <input ref={imageRef} type="file" accept="image/*" hidden onChange={(event) => void loadImage(event)} />
      <input ref={csvRef} id="guest-csv-menu" type="file" accept=".csv,text/csv" hidden onChange={(event) => dispatchCsv(event)} />
      {quickOpen && <QuickAdd onClose={() => setQuickOpen(false)} />}
      {projectsOpen && <Projects onClose={() => setProjectsOpen(false)} />}
      {templatesOpen && <TemplateChooser onClose={() => setTemplatesOpen(false)} />}
      {trashOpen && <TrashDialog onClose={() => setTrashOpen(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      {shareOpen && <ShareDialog onClose={() => setShareOpen(false)} />}
      {traceOpen && (
        <Modal label="Trace over an image" onClose={() => setTraceOpen(false)}>
          <div className="dialog-form">
            <h2>Trace over an image</h2>
            <p className="muted">The picture sits on top of the plan. Drag it while it is unlocked, and set its width or scale from the image properties.</p>
            <button
              type="button"
              onClick={() => {
                setTraceOpen(false);
                imageRef.current?.click();
              }}
            >
              Choose an image file…
            </button>
            <button
              type="button"
              onClick={() => {
                setTraceOpen(false);
                void showVenueImage();
              }}
            >
              Use the included venue plan
            </button>
            <div className="dialog-actions">
              <button type="button" onClick={() => setTraceOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
      {ui.calibratePoints.length === 2 && <DistancePrompt />}
    </header>
  );
}

function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button type="button" className={`icon-button ${className ?? ""}`.trim()} title={label} aria-label={label} {...props}>
      {children}
    </button>
  );
}

function ProjectName({ name }: { name: string }) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  return (
    <input
      className="project-name"
      aria-label="Project name"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = draft.trim() || "Untitled event";
        if (next !== name) useStore.getState().commit((current) => ({ ...current, name: next }));
      }}
    />
  );
}

function confirmNew(message: string, run: () => void) {
  const extra = isDirty(useStore.getState().doc) ? " Unsaved changes will be left behind." : "";
  void askConfirm(`${message}${extra} This plan stays in Recent projects.`, { title: "New project", confirmLabel: "Continue" }).then((ok) => {
    if (ok) run();
  });
}

function confirmReplace(message: string, run: () => void) {
  if (!isDirty(useStore.getState().doc)) {
    run();
    return;
  }
  void askConfirm(message, { title: "Unsaved changes", confirmLabel: "Continue" }).then((ok) => {
    if (ok) run();
  });
}

function exportCsv(filename: string, title: string, description: string, build: (doc: ReturnType<typeof useStore.getState>["doc"]) => string) {
  const doc = useStore.getState().doc;
  return saveTextFile(build(doc), filename, { description, mime: "text/csv", extension: ".csv" }, (suggested) =>
    askPrompt("Save file as", suggested, title),
  );
}

function duplicateSelection() {
  const ids = useStore.getState().ui.selection.filter((id) => id !== "boundary");
  if (ids.length === 0) return;
  const result = duplicateItems(useStore.getState().doc, ids);
  useStore.getState().commit(() => result.doc);
  useStore.getState().patchUi({ selection: result.ids });
}

function removeSelection() {
  const ids = useStore.getState().ui.selection.filter((id) => id !== "boundary" && id !== "underlay");
  if (ids.length === 0) return;
  useStore.getState().commit((doc) => deleteItems(doc, ids));
  useStore.getState().patchUi({ selection: [] });
}

async function showVenueImage() {
  const response = await fetch(`${import.meta.env.BASE_URL}venue-plan.png`);
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  useStore.getState().commit((doc) => setUnderlay(doc, venueUnderlayPlacement(dataUrl)));
  useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true });
}

async function loadJson(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  const parsed = parseProject(await readJsonFile(file));
  if (!parsed) {
    void askAlert("That file is not a seating plan.", "Can't open file");
    return;
  }
  openExistingProject(parsed.trashedAt ? withoutTrash(parsed) : parsed);
}

async function loadImage(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  const image = await readImageFile(file);
  const frame = boundaryFrame(useStore.getState().doc.boundary);
  useStore.getState().commit((current) =>
    setUnderlay(current, {
      dataUrl: image.dataUrl,
      opacity: 0.45,
      locked: false,
      hidden: false,
      above: true,
      x: frame.minX,
      y: frame.minY,
      width: Math.max(1, frame.maxX - frame.minX),
      naturalWidth: image.width,
      naturalHeight: image.height,
    }),
  );
  useStore.getState().patchUi({ selection: ["underlay"], sheetOpen: true, tool: "select" });
}

function dispatchCsv(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  window.dispatchEvent(new CustomEvent("seating-import-csv", { detail: file }));
}

function QuickAdd({ onClose }: { onClose: () => void }) {
  const [count, setCount] = useState(6);
  const [shape, setShape] = useState<TableShape>("round");
  const [capacity, setCapacity] = useState(10);
  const [oneSided, setOneSided] = useState(false);
  return (
    <Modal label="Quick-add tables" onClose={onClose}>
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          const result = quickAddTables(useStore.getState().doc, count, shape, capacity, shape === "rect" && oneSided);
          useStore.getState().commit(() => result.doc);
          useStore.getState().patchUi({ selection: result.ids, sheetOpen: true });
          onClose();
        }}
      >
        <h2>Quick-add tables</h2>
        <label>
          How many
          <input type="number" min={1} max={40} value={count} onChange={(event) => setCount(Number(event.target.value))} />
        </label>
        <label>
          Shape
          <select value={shape} onChange={(event) => setShape(event.target.value as TableShape)}>
            <option value="round">Round</option>
            <option value="oval">Oval</option>
            <option value="rect">Rectangular</option>
          </select>
        </label>
        <label>
          Capacity
          <input type="number" min={1} max={20} value={capacity} onChange={(event) => setCapacity(Number(event.target.value))} />
        </label>
        {shape === "rect" && (
          <label className="check">
            <input type="checkbox" checked={oneSided} onChange={(event) => setOneSided(event.target.checked)} />
            One-sided seating
          </label>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Add
          </button>
        </div>
      </form>
    </Modal>
  );
}

type LocalRow = { id: string; name: string; updatedAt: string; action: "trash" | "remove" };

function Projects({ onClose }: { onClose: () => void }) {
  const cloud = useCloudSession();
  const [rows, setRows] = useState<LocalRow[]>([]);
  const [cloudRows, setCloudRows] = useState<CloudProjectSummary[]>([]);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancel = false;
    void (async () => {
      const listed = await listProjects();
      const user = cloud.user;
      const decorated: LocalRow[] = [];
      for (const row of listed) {
        let action: LocalRow["action"] = "trash";
        if (user && isCloudLinked(row.id)) {
          const members = await readMembers(row.id).catch(() => null);
          action = planMenuAction({ cloudLinked: true, ownerEmail: members?.ownerEmail ?? null, userEmail: user.email });
        }
        decorated.push({ ...row, action });
      }
      if (!cancel) setRows(decorated);
    })();
    if (cloud.user) {
      void listCloudProjects(cloud.user.email)
        .then((listed) => {
          if (!cancel) setCloudRows(listed.filter((row) => !row.trashedAt && !isCloudDismissed(row.id)));
        })
        .catch(() => {
          if (!cancel) setCloudRows([]);
        });
    }
    return () => {
      cancel = true;
    };
  }, [cloud.user, revision]);
  const reload = () => setRevision((value) => value + 1);
  const openLocal = (id: string) => {
    confirmReplace("Open this project? Unsaved changes stay in Recent projects.", () => {
      void loadProject(id).then((loaded) => {
        if (loaded && !loaded.trashedAt) openExistingProject(loaded);
        onClose();
      });
    });
  };
  const openCloud = (id: string) => {
    confirmReplace("Open this project? Unsaved changes stay in Recent projects.", () => {
      void loadCloudProject(id).then((loaded) => {
        if (!loaded || loaded.trashedAt) return;
        markCloudLinked(loaded.id);
        patchCloudSession({ linkedId: loaded.id });
        openExistingProject(loaded);
        onClose();
      });
    });
  };
  const actOnLocal = (row: LocalRow) => {
    if (row.action === "remove") {
      void removeFromList(row.name, row.id).then(reload);
      return;
    }
    void confirmTrash(row.name).then(async (ok) => {
      if (!ok) return;
      const loaded = row.id === useStore.getState().doc.id ? useStore.getState().doc : await loadProject(row.id);
      if (!loaded) return;
      await trashDocument(loaded, { push: Boolean(cloud.user) && isCloudLinked(loaded.id) });
      reload();
    });
  };
  return (
    <Modal label="Recent projects" onClose={onClose}>
      <div className="dialog-form">
        <h2>Recent projects</h2>
        {cloud.user && (
          <>
            <p className="menu-label">In the cloud</p>
            {cloudRows.length === 0 && <p className="muted">No cloud projects yet.</p>}
            <ul className="project-list">
              {cloudRows.map((row) => {
                const mine = emailKey(row.ownerEmail) === emailKey(cloud.user?.email ?? "");
                return (
                  <li key={row.id} className="project-row">
                    <button type="button" onClick={() => openCloud(row.id)}>
                      <strong>{row.name}</strong>
                      <span>{row.updatedAt ? new Date(row.updatedAt).toLocaleString() : "Cloud"}</span>
                    </button>
                    <button
                      type="button"
                      className="row-action"
                      aria-label={mine ? `Move ${row.name} to Trash` : `Remove ${row.name} from my list`}
                      onClick={() => {
                        if (!mine) {
                          void removeFromList(row.name, row.id).then(reload);
                          return;
                        }
                        void confirmTrash(row.name).then(async (ok) => {
                          if (!ok) return;
                          const loaded = await loadCloudProject(row.id);
                          if (!loaded) return;
                          await trashDocument(row.id === useStore.getState().doc.id ? useStore.getState().doc : loaded, { push: true });
                          reload();
                        });
                      }}
                    >
                      {mine ? "Trash" : "Remove"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="menu-label">On this device</p>
        {rows.length === 0 && <p className="muted">Nothing else is saved in this browser yet.</p>}
        <ul className="project-list">
          {rows.map((row) => (
            <li key={row.id} className="project-row">
              <button type="button" onClick={() => openLocal(row.id)}>
                <strong>{row.name}</strong>
                <span>{new Date(row.updatedAt).toLocaleString()}</span>
              </button>
              <button
                type="button"
                className="row-action"
                aria-label={row.action === "remove" ? `Remove ${row.name} from my list` : `Move ${row.name} to Trash`}
                onClick={() => actOnLocal(row)}
              >
                {row.action === "remove" ? "Remove" : "Trash"}
              </button>
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button type="button" className="primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

function TemplateChooser({ onClose }: { onClose: () => void }) {
  const open = (message: string, create: () => ProjectDocument) => {
    confirmNew(message, () => {
      onClose();
      useStore.getState().replace(create());
    });
  };
  return (
    <Modal label="New from template" onClose={onClose}>
      <div className="dialog-form">
        <h2>New from template</h2>
        <button type="button" onClick={() => open("Open the venue wedding plan?", () => createVenueProject())}>
          Venue wedding plan
        </button>
        <button type="button" onClick={() => open("Open the Lithos rehearsal dinner?", () => createLithosProject())}>
          Lithos rehearsal dinner
        </button>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}

function TrashDialog({ onClose }: { onClose: () => void }) {
  const cloud = useCloudSession();
  const [localRows, setLocalRows] = useState<{ id: string; name: string; updatedAt: string }[]>([]);
  const [cloudRows, setCloudRows] = useState<CloudProjectSummary[]>([]);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancel = false;
    void (async () => {
      if (cloud.user) {
        const listed = await listCloudProjects(cloud.user.email).catch(() => []);
        const mine = listed.filter((row) => row.trashedAt && emailKey(row.ownerEmail) === emailKey(cloud.user?.email ?? ""));
        for (const row of mine) {
          const copy = await loadProject(row.id);
          if (copy && !copy.trashedAt && row.trashedAt && copy.id !== useStore.getState().doc.id) {
            await saveProject({ ...copy, trashedAt: row.trashedAt, updatedAt: row.updatedAt || copy.updatedAt });
          }
        }
        if (!cancel) setCloudRows(mine);
      }
      const trashed = await listTrashedProjects();
      if (!cancel) setLocalRows(trashed.map((row) => ({ id: row.id, name: row.name, updatedAt: row.updatedAt })));
    })();
    return () => {
      cancel = true;
    };
  }, [cloud.user, revision]);
  const cloudIds = new Set(cloudRows.map((row) => row.id));
  const deviceRows = localRows.filter((row) => !cloudIds.has(row.id));
  const reload = () => setRevision((value) => value + 1);
  const leaveIfOpen = async (id: string) => {
    if (useStore.getState().doc.id !== id) return;
    const next = await projectToOpenAfterTrash(id);
    if (next) openExistingProject(next);
    else useStore.getState().replace(createBlankProject());
  };
  return (
    <Modal label="Trash" onClose={onClose}>
      <div className="dialog-form">
        <h2>Trash</h2>
        {deviceRows.length === 0 && cloudRows.length === 0 && <p className="muted">Trash is empty.</p>}
        {cloudRows.length > 0 && <p className="menu-label">In the cloud</p>}
        <ul className="project-list">
          {cloudRows.map((row) => (
            <li key={row.id} className="project-row">
              <button type="button" onClick={() => void restoreCloud(row.id).then(onClose)}>
                <strong>{row.name}</strong>
                <span>Restore</span>
              </button>
              <button
                type="button"
                className="row-action"
                aria-label={`Delete ${row.name} permanently`}
                onClick={() =>
                  void confirmPermanent(row.name).then(async (ok) => {
                    if (!ok) return;
                    await deleteCloudProject(row.id).catch(() => undefined);
                    await deleteProject(row.id).catch(() => undefined);
                    forgetCloudLink(row.id);
                    await leaveIfOpen(row.id);
                    reload();
                  })
                }
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        {deviceRows.length > 0 && <p className="menu-label">On this device</p>}
        <ul className="project-list">
          {deviceRows.map((row) => (
            <li key={row.id} className="project-row">
              <button type="button" onClick={() => void restoreLocal(row.id).then(onClose)}>
                <strong>{row.name}</strong>
                <span>Restore</span>
              </button>
              <button
                type="button"
                className="row-action"
                aria-label={`Delete ${row.name} permanently`}
                onClick={() =>
                  void confirmPermanent(row.name).then(async (ok) => {
                    if (!ok) return;
                    await deleteProject(row.id);
                    forgetCloudLink(row.id);
                    await leaveIfOpen(row.id);
                    reload();
                  })
                }
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button
            type="button"
            className="danger"
            disabled={deviceRows.length === 0 && cloudRows.length === 0}
            onClick={() =>
              void askConfirm("Empty the trash? Plans in it are deleted permanently.", {
                title: "Empty trash",
                confirmLabel: "Empty trash",
                danger: true,
              }).then(async (ok) => {
                if (!ok) return;
                const openId = useStore.getState().doc.id;
                const closing = localRows.some((row) => row.id === openId) || cloudRows.some((row) => row.id === openId);
                await emptyLocalTrash();
                for (const row of cloudRows) await deleteCloudProject(row.id).catch(() => undefined);
                if (closing) await leaveIfOpen(openId);
                reload();
              })
            }
          >
            Empty trash
          </button>
          <button type="button" className="primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

function confirmTrash(name: string): Promise<boolean> {
  return askConfirm(`Move “${name}” to Trash? You can restore it later.`, {
    title: "Move to Trash",
    confirmLabel: "Move to Trash",
    danger: true,
  });
}

function confirmPermanent(name: string): Promise<boolean> {
  return askConfirm(`Delete “${name}” permanently?`, {
    title: "Delete permanently",
    confirmLabel: "Delete permanently",
    danger: true,
  });
}

async function removeFromList(name: string, id: string): Promise<void> {
  const ok = await askConfirm(`Remove “${name}” from your list? The owner keeps the shared plan.`, {
    title: "Remove from my list",
    confirmLabel: "Remove",
  });
  if (!ok) return;
  dismissCloudProject(id);
  if (useStore.getState().doc.id === id) patchCloudSession({ linkedId: null });
}

async function restoreLocal(id: string): Promise<void> {
  const loaded = await loadProject(id);
  if (!loaded) return;
  const restored = withoutTrash(loaded);
  await saveProject(restored);
  openExistingProject(restored);
}

async function restoreCloud(id: string): Promise<void> {
  const loaded = await loadCloudProject(id);
  if (!loaded) return;
  const restored = withoutTrash(loaded);
  await pushProject(restored);
  await saveProject(restored);
  markCloudLinked(restored.id);
  patchCloudSession({ linkedId: restored.id });
  openExistingProject(restored);
}

async function trashDocument(doc: ProjectDocument, options: { push: boolean }): Promise<void> {
  const release = holdCloudPushes();
  try {
    const current = useStore.getState().doc.id === doc.id ? useStore.getState().doc : doc;
    const trashed = withTrashed(current);
    forgetCloudLink(current.id);
    if (useStore.getState().doc.id === current.id) {
      patchCloudSession({ linkedId: null });
      useStore.getState().replace(trashed);
    }
    await saveProject(trashed);
    if (options.push) await pushProject(trashed).catch(() => undefined);
    if (useStore.getState().doc.id === current.id) {
      const next = await projectToOpenAfterTrash(current.id);
      if (useStore.getState().doc.id !== current.id) return;
      if (next) openExistingProject(next);
      else useStore.getState().replace(createBlankProject());
    }
  } catch {
    void askAlert("The plan could not be moved to Trash.", "Trash failed");
  } finally {
    release();
  }
}

async function trashOrRemoveCurrent(user: CloudUser | null): Promise<void> {
  const current = useStore.getState().doc;
  const linked = Boolean(user) && isCloudLinked(current.id);
  if (linked && user) {
    const members = await readMembers(current.id).catch(() => null);
    const action = planMenuAction({ cloudLinked: true, ownerEmail: members?.ownerEmail ?? null, userEmail: user.email });
    if (action === "remove") {
      await removeFromList(current.name, current.id);
      return;
    }
  }
  const latest = useStore.getState().doc;
  if (latest.id !== current.id) return;
  if (!(await confirmTrash(latest.name)) || useStore.getState().doc.id !== latest.id) return;
  await trashDocument(useStore.getState().doc, { push: linked });
}

function DistancePrompt() {
  const points = useStore((state) => state.ui.calibratePoints);
  const [feet, setFeet] = useState("10");
  return (
    <Modal label="Known distance" onClose={() => useStore.getState().patchUi({ calibratePoints: [], tool: "select" })} dismissOnBackdrop={false}>
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          const distance = Number(feet);
          if (!(distance > 0) || points.length < 2) return;
          useStore.getState().commit((doc) => (doc.underlay ? setUnderlay(doc, calibrateUnderlay(doc.underlay, points[0], points[1], distance)) : doc));
          useStore.getState().patchUi({ calibratePoints: [], tool: "select" });
        }}
      >
        <h2>Known distance</h2>
        <p className="muted">How many feet is it between the two points you clicked?</p>
        <label>
          Feet
          <input type="number" min={0.1} step={0.1} value={feet} onChange={(event) => setFeet(event.target.value)} autoFocus />
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={() => useStore.getState().patchUi({ calibratePoints: [], tool: "select" })}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Set scale
          </button>
        </div>
      </form>
    </Modal>
  );
}
