import { create } from "zustand";
import type { Vec } from "../model/types";
import type { ProjectDocument } from "../model/types";
import type { PlaceKind } from "../model/ops";
import { createVenueProject } from "../model/template";
import { markClean } from "./dirty";

const HISTORY_LIMIT = 100;

export type Tool = "select" | "pan" | "place" | "wall" | "calibrate";

export interface SeatDrag {
  /** group: from the guest list. table: the whole table. seated-group: the group in the grabbed chair. */
  kind: "group" | "table" | "seated-group";
  id: string;
  sourceTableId?: string;
  x: number;
  y: number;
  overId: string | null;
  overKind: "group" | "table" | null;
}

export interface Viewport {
  panX: number;
  panY: number;
  zoom: number;
}

export interface UiState {
  mode: "layout" | "number" | "assign";
  numberStartAtZero: boolean;
  numberNext: number;
  selection: string[];
  selectedVertex: number | null;
  tool: Tool;
  placeKind: PlaceKind | null;
  wallStart: Vec | null;
  viewport: Viewport;
  canvasSize: { w: number; h: number };
  sheetOpen: boolean;
  guestSheetOpen: boolean;
  guestsCollapsed: boolean;
  propertiesCollapsed: boolean;
  /** On a phone, taps add to the selection instead of replacing it. */
  multiSelect: boolean;
  calibratePoints: Vec[];
  selectedGroupId: string | null;
  /** Group whose properties dialog is open. */
  editingGroupId: string | null;
  seatDrag: SeatDrag | null;
  movePrompt: boolean;
}

export function initialUi(): UiState {
  return {
    mode: "layout",
    numberStartAtZero: false,
    numberNext: 1,
    selection: [],
    selectedVertex: null,
    tool: "select",
    placeKind: null,
    wallStart: null,
    viewport: { panX: 48, panY: 48, zoom: 12 },
    canvasSize: { w: 0, h: 0 },
    sheetOpen: false,
    guestSheetOpen: false,
    guestsCollapsed: false,
    propertiesCollapsed: false,
    multiSelect: false,
    calibratePoints: [],
    selectedGroupId: null,
    editingGroupId: null,
    seatDrag: null,
    movePrompt: false,
  };
}

interface Store {
  past: ProjectDocument[];
  doc: ProjectDocument;
  future: ProjectDocument[];
  ui: UiState;
  commit: (recipe: (doc: ProjectDocument) => ProjectDocument) => void;
  setDoc: (recipe: (doc: ProjectDocument) => ProjectDocument) => void;
  replace: (doc: ProjectDocument) => void;
  /** A remote snapshot. Replaces the plan and clears undo. Does not reset the rest of the UI. */
  applyRemote: (doc: ProjectDocument) => void;
  undo: () => void;
  redo: () => void;
  patchUi: (patch: Partial<UiState>) => void;
}

function stamp(doc: ProjectDocument): ProjectDocument {
  return { ...doc, updatedAt: new Date().toISOString() };
}

export const useStore = create<Store>((set) => ({
  past: [],
  doc: createVenueProject("venue-welcome"),
  future: [],
  ui: initialUi(),
  commit: (recipe) =>
    set((state) => {
      const next = recipe(state.doc);
      if (next === state.doc) return state;
      return {
        past: [...state.past, state.doc].slice(-HISTORY_LIMIT),
        doc: stamp(next),
        future: [],
      };
    }),
  setDoc: (recipe) =>
    set((state) => {
      const next = recipe(state.doc);
      if (next === state.doc) return state;
      return { doc: stamp(next) };
    }),
  replace: (doc) => {
    markClean(doc);
    set((state) => ({
      past: [],
      doc,
      future: [],
      ui: { ...initialUi(), viewport: state.ui.viewport },
    }));
  },
  applyRemote: (doc) => {
    markClean(doc);
    set(() => ({
      past: [],
      doc,
      future: [],
    }));
  },
  undo: () =>
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        doc: previous,
        future: [state.doc, ...state.future],
      };
    }),
  redo: () =>
    set((state) => {
      const next = state.future[0];
      if (!next) return state;
      return {
        past: [...state.past, state.doc].slice(-HISTORY_LIMIT),
        doc: next,
        future: state.future.slice(1),
      };
    }),
  patchUi: (patch) => set((state) => ({ ui: { ...state.ui, ...patch } })),
}));

markClean(useStore.getState().doc);
