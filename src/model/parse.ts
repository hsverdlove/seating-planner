import { createId } from "./ids";
import { SCHEMA_VERSION, type GuestGroup, type Person, type ProjectDocument, type TableItem, type Underlay, type Vec, type VenueElement } from "./types";

/**
 * Read a saved plan. Schema 1 and 2 use the same guest fields: each guest has an id,
 * groups point at those ids, and tables store seat ids. A repeated name stays a
 * different guest. Schema 3 records short-end seats. Older two-sided rectangles
 * were drawn with those seats, so they load with end chairs on. One-sided tables
 * keep the flag they stored. Loading stamps the current version and does not
 * change updatedAt. IndexedDB, opened JSON files, and Firestore snapshots all
 * come through here.
 */
export function parseProject(value: unknown): ProjectDocument | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ProjectDocument>;
  if (!Array.isArray(raw.boundary) || !Array.isArray(raw.tables) || !Array.isArray(raw.elements)) return null;
  const boundary = raw.boundary.filter(isVec);
  if (boundary.length < 3) return null;
  const settings = raw.settings;
  const people = Array.isArray(raw.people) ? raw.people.map(parsePerson).filter((person): person is Person => person !== null) : [];
  const groups = Array.isArray(raw.groups) ? raw.groups.map(parseGroup).filter((group): group is GuestGroup => group !== null) : [];
  const incomingVersion = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0;
  const trashedAt = typeof raw.trashedAt === "string" && raw.trashedAt ? raw.trashedAt : undefined;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : createId("project"),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : "Untitled event",
    schemaVersion: SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    settings: {
      gridSize: settings?.gridSize === 0.5 ? 0.5 : 1,
      snap: settings?.snap !== false,
      showGrid: settings?.showGrid !== false,
      layoutLocked: settings?.layoutLocked === true,
    },
    boundary,
    underlay: parseUnderlay(raw.underlay),
    tables: raw.tables.map((table) => parseTable(table, incomingVersion < 3)).filter((table): table is TableItem => table !== null),
    elements: raw.elements.map(parseElement).filter((element): element is VenueElement => element !== null),
    people,
    groups,
    ...(trashedAt ? { trashedAt } : {}),
  };
}

function parsePerson(value: unknown): Person | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<Person>;
  if (typeof raw.id !== "string" || !raw.id) return null;
  return {
    id: raw.id,
    first: typeof raw.first === "string" ? raw.first : "",
    last: typeof raw.last === "string" ? raw.last : "",
    full: typeof raw.full === "string" ? raw.full : "",
    groupId: typeof raw.groupId === "string" ? raw.groupId : null,
    tags: stringList(raw.tags),
  };
}

function parseGroup(value: unknown): GuestGroup | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<GuestGroup>;
  if (typeof raw.id !== "string" || !raw.id) return null;
  return {
    id: raw.id,
    memberIds: stringList(raw.memberIds),
    tags: stringList(raw.tags),
    displayNameOverride: typeof raw.displayNameOverride === "string" ? raw.displayNameOverride : null,
    tableId: typeof raw.tableId === "string" ? raw.tableId : null,
  };
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function isVec(value: unknown): value is Vec {
  if (!value || typeof value !== "object") return false;
  const point = value as Vec;
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function parseTable(value: unknown, legacyHeads: boolean): TableItem | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<TableItem>;
  if (typeof raw.id !== "string") return null;
  const shape = raw.shape === "oval" || raw.shape === "rect" || raw.shape === "round" ? raw.shape : null;
  if (!shape) return null;
  const width = Math.max(1, num(raw.width, 6));
  const oneSided = raw.oneSided === true;
  const endChairs = shape === "rect" && !oneSided && legacyHeads ? true : raw.endChairs === true;
  return {
    id: raw.id,
    shape,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    rotation: num(raw.rotation, 0),
    width,
    height: shape === "round" ? width : Math.max(1, num(raw.height, 2.5)),
    sizeFromCapacity: raw.sizeFromCapacity === true,
    minCapacity: Math.max(0, Math.round(num(raw.minCapacity, 8))),
    maxCapacity: Math.max(0, Math.round(num(raw.maxCapacity, 8))),
    number: raw.number === null || raw.number === undefined ? null : Math.round(num(raw.number, 0)),
    name: typeof raw.name === "string" ? raw.name : "",
    oneSided,
    endChairs,
    guestIds: Array.isArray(raw.guestIds) ? raw.guestIds.filter((id): id is string => typeof id === "string") : [],
  };
}

function parseUnderlay(value: unknown): Underlay | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<Underlay>;
  if (typeof raw.dataUrl !== "string" || !raw.dataUrl) return null;
  return {
    dataUrl: raw.dataUrl,
    opacity: Math.min(1, Math.max(0, num(raw.opacity, 0.5))),
    locked: raw.locked === true,
    hidden: raw.hidden === true,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: Math.max(1, num(raw.width, 40)),
    naturalWidth: Math.max(1, num(raw.naturalWidth, 1)),
    naturalHeight: Math.max(1, num(raw.naturalHeight, 1)),
    above: raw.above !== false,
  };
}

function parseElement(value: unknown): VenueElement | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as VenueElement;
  if (typeof raw.id !== "string" || typeof raw.kind !== "string") return null;
  switch (raw.kind) {
    case "danceFloor":
      return {
        id: raw.id,
        kind: "danceFloor",
        shape: raw.shape === "rect" ? "rect" : "circle",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        width: Math.max(1, num(raw.width, 20)),
        height: Math.max(1, num(raw.height, 20)),
      };
    case "stage":
      return {
        id: raw.id,
        kind: "stage",
        mode: raw.mode === "rect" ? "rect" : "decks",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        width: Math.max(1, num(raw.width, 16)),
        height: Math.max(1, num(raw.height, 8)),
        decksX: Math.max(1, Math.round(num(raw.decksX, 4))),
        decksY: Math.max(1, Math.round(num(raw.decksY, 2))),
      };
    case "bar":
      return {
        id: raw.id,
        kind: "bar",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        width: Math.max(1, num(raw.width, 8)),
        height: Math.max(0.5, num(raw.height, 2)),
        label: typeof raw.label === "string" ? raw.label : "Bar",
      };
    case "door":
      return {
        id: raw.id,
        kind: "door",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        width: Math.max(1, num(raw.width, 3)),
        double: raw.double !== false,
      };
    case "window":
      return {
        id: raw.id,
        kind: "window",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        width: Math.max(1, num(raw.width, 4)),
      };
    case "pillar":
      return {
        id: raw.id,
        kind: "pillar",
        shape: raw.shape === "round" ? "round" : "square",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        size: Math.max(0.4, num(raw.size, 1.5)),
      };
    case "wall":
      return {
        id: raw.id,
        kind: "wall",
        x1: num(raw.x1, 0),
        y1: num(raw.y1, 0),
        x2: num(raw.x2, 4),
        y2: num(raw.y2, 0),
        thickness: Math.max(0.1, num(raw.thickness, 0.5)),
      };
    case "label":
      return {
        id: raw.id,
        kind: "label",
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        rotation: num(raw.rotation, 0),
        text: typeof raw.text === "string" ? raw.text : "Label",
        fontSize: Math.max(0.4, num(raw.fontSize, 1)),
      };
    default:
      return null;
  }
}
