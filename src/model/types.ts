/**
 * Serializable project document.
 *
 * Coordinates are in feet. +x is right, +y is down, matching the SVG floor plan.
 * Every id is stable so a later Firestore sync layer can address the same records.
 * Dates are ISO strings. There are no class instances, functions, or undefined values
 * in the document that gets saved.
 */

/**
 * 1: guests, groups, and seat lists were already stored by id.
 * 2: the same shape. A repeated name is a different guest, never a key.
 * 3: two-sided rectangles store whether seats sit on the short ends.
 *    Plans from before 3 drew those seats, so they load with end chairs on.
 *    One-sided tables keep the flag they stored. New rectangles use the long sides only.
 */
export const SCHEMA_VERSION = 3;

export interface Vec {
  x: number;
  y: number;
}

export type TableShape = "round" | "oval" | "rect";

export interface TableItem {
  id: string;
  shape: TableShape;
  /** Center, feet. */
  x: number;
  y: number;
  /** Clockwise degrees in y-down space. */
  rotation: number;
  /** Feet. For a round table this is the diameter and height matches it. */
  width: number;
  height: number;
  /** When true, width and height follow the capacity default until the user edits them. */
  sizeFromCapacity: boolean;
  minCapacity: number;
  maxCapacity: number;
  /** Null means unnumbered. 0 is allowed and unique. */
  number: number | null;
  name: string;
  /** Rectangular tables: chairs only on the local +y side (the side facing +y when rotation is 0). */
  oneSided: boolean;
  /** With one-sided seating, also place chairs on the short ends. */
  endChairs: boolean;
  /** People seated here, in assignment order. Empty in milestone 1. */
  guestIds: string[];
}

export interface ElementBase {
  id: string;
  x: number;
  y: number;
  rotation: number;
}

export interface DanceFloor extends ElementBase {
  kind: "danceFloor";
  shape: "circle" | "rect";
  width: number;
  height: number;
}

export interface Stage extends ElementBase {
  kind: "stage";
  mode: "rect" | "decks";
  width: number;
  height: number;
  /** Used when mode is "decks". Each unit is 4 ft by 4 ft. */
  decksX: number;
  decksY: number;
}

export interface Bar extends ElementBase {
  kind: "bar";
  width: number;
  height: number;
  label: string;
}

export interface Door extends ElementBase {
  kind: "door";
  /** Opening width along local +x, feet. */
  width: number;
  double: boolean;
}

export interface WindowItem extends ElementBase {
  kind: "window";
  width: number;
}

export interface Pillar extends ElementBase {
  kind: "pillar";
  shape: "square" | "round";
  size: number;
}

export interface WallItem {
  id: string;
  kind: "wall";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface LabelItem extends ElementBase {
  kind: "label";
  text: string;
  /** Feet. */
  fontSize: number;
}

export type VenueElement =
  | DanceFloor
  | Stage
  | Bar
  | Door
  | WindowItem
  | Pillar
  | WallItem
  | LabelItem;

export interface Underlay {
  dataUrl: string;
  opacity: number;
  locked: boolean;
  hidden: boolean;
  /** World position of the image's top-left corner, feet. */
  x: number;
  y: number;
  /** Display width in feet. Height follows the image's aspect ratio. */
  width: number;
  naturalWidth: number;
  naturalHeight: number;
  /** Drawn over the room and tables. Missing on older files, which means on top. */
  above: boolean;
}

export interface ProjectSettings {
  /** 1 or 0.5 feet. */
  gridSize: number;
  snap: boolean;
  showGrid: boolean;
  layoutLocked: boolean;
}

/** A person. Milestone 2 fills these in; the field is on the document now so sync can round-trip it. */
export interface Person {
  id: string;
  first: string;
  last: string;
  full: string;
  groupId: string | null;
  tags: string[];
}

/** A placeable group. `tableId` is the assignment; milestone 3 owns the rules. */
export interface GuestGroup {
  id: string;
  memberIds: string[];
  tags: string[];
  displayNameOverride: string | null;
  tableId: string | null;
}

export interface ProjectDocument {
  id: string;
  name: string;
  schemaVersion: number;
  updatedAt: string;
  settings: ProjectSettings;
  /** Closed room polygon, feet. At least 3 points. */
  boundary: Vec[];
  underlay: Underlay | null;
  tables: TableItem[];
  elements: VenueElement[];
  people: Person[];
  groups: GuestGroup[];
  /** Set when the plan is in Trash. Absent on a live plan. */
  trashedAt?: string;
}

export type ElementKind = VenueElement["kind"];
