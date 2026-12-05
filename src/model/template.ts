import type { Door, Pillar, ProjectDocument, TableItem, Vec, WindowItem } from "./types";
import { SCHEMA_VERSION } from "./types";
import { createId } from "./ids";

/**
 * Scale of the source floor plan: the black stage block is 491 by 197 px
 * and is ten 4 ft decks (20 ft by 8 ft), so 24.55 px per foot. At that scale
 * the round tables measure 72 inches. Coordinates below are feet from the
 * inner top-left corner of the room, +y down.
 */
const PX_PER_FOOT = 24.55;
const ORIGIN_X = 120;
const ORIGIN_Y = 35;

function feet(px: number, py: number): Vec {
  return {
    x: round((px - ORIGIN_X) / PX_PER_FOOT),
    y: round((py - ORIGIN_Y) / PX_PER_FOOT),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

const ROUND_CENTERS: Record<number, [number, number]> = {
  1: [732, 1056],
  2: [1295, 1043],
  3: [557, 857],
  4: [1470, 827],
  5: [526, 605],
  6: [1503, 571],
  7: [581, 361],
  8: [1412, 354],
  9: [345, 180],
  10: [1652, 170],
  11: [269, 428],
  12: [1743, 404],
  13: [269, 673],
  14: [1745, 648],
  15: [269, 918],
  16: [1745, 893],
  17: [412, 1125],
  18: [1640, 1119],
};

function roundTable(number: number): TableItem {
  const center = feet(...ROUND_CENTERS[number]);
  return {
    id: `table-${number}`,
    shape: "round",
    x: center.x,
    y: center.y,
    rotation: 0,
    width: 6,
    height: 6,
    sizeFromCapacity: true,
    minCapacity: 10,
    maxCapacity: 10,
    number,
    name: "",
    oneSided: false,
    endChairs: false,
    guestIds: [],
  };
}

function sweetheart(): TableItem {
  const center = feet(1020, 1130);
  return {
    id: "table-0",
    shape: "rect",
    x: center.x,
    y: center.y,
    rotation: 0,
    width: 6,
    height: 2.5,
    sizeFromCapacity: false,
    minCapacity: 2,
    maxCapacity: 2,
    number: 0,
    name: "Sweetheart",
    oneSided: true,
    endChairs: false,
    guestIds: [],
  };
}

function pillar(id: string, px: number, py: number): Pillar {
  const center = feet(px, py);
  return { id, kind: "pillar", shape: "square", size: 1.5, x: center.x, y: center.y, rotation: 0 };
}

function windowOnTop(id: string, px: number): WindowItem {
  return { id, kind: "window", x: feet(px, ORIGIN_Y).x, y: 0, rotation: 0, width: 8 };
}

function door(id: string, x: number, y: number, rotation: number, width: number): Door {
  return { id, kind: "door", x, y, rotation, width, double: true };
}

export function createVenueProject(id = createId("project")): ProjectDocument {
  const stage = feet(1005.5, 174.5);
  const dance = feet(1007.5, 649);
  const barL = feet(350, 1474.5);
  const barR = feet(1495, 1471.5);
  const leftDoor = feet(ORIGIN_X, 1410);
  const bottomDoorA = feet(688, 1571);
  const bottomDoorB = feet(1247, 1571);

  const leftPillarY = [197.5, 445.5, 526.5, 776.5, 856, 1109];
  const rightPillarY = [192.5, 445.5, 521.5, 776.5, 852.5, 1105.5];
  const bottomPillarX = [312, 765.5, 1249.5, 1703.5];

  return {
    id,
    name: "Venue plan",
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: { gridSize: 1, snap: true, showGrid: true, layoutLocked: false },
    boundary: [
      feet(120, 35),
      feet(1898, 35),
      feet(1898, 1266),
      feet(1621, 1266),
      feet(1621, 1571),
      feet(120, 1571),
    ],
    underlay: null,
    tables: [sweetheart(), ...Array.from({ length: 18 }, (_, index) => roundTable(index + 1))],
    elements: [
      {
        id: "dance-floor",
        kind: "danceFloor",
        shape: "circle",
        x: dance.x,
        y: dance.y,
        rotation: 0,
        width: 30,
        height: 30,
      },
      {
        id: "stage",
        kind: "stage",
        mode: "decks",
        x: stage.x,
        y: stage.y,
        rotation: 0,
        width: 20,
        height: 8,
        decksX: 5,
        decksY: 2,
      },
      { id: "bar-left", kind: "bar", x: barL.x, y: barL.y, rotation: 0, width: 8, height: 1.75, label: "Bar" },
      { id: "bar-right", kind: "bar", x: barR.x, y: barR.y, rotation: 0, width: 8, height: 1.75, label: "Bar" },
      door("door-left", leftDoor.x, leftDoor.y, 90, 7),
      door("door-bottom-a", bottomDoorA.x, bottomDoorA.y, 0, 7),
      door("door-bottom-b", bottomDoorB.x, bottomDoorB.y, 0, 7),
      windowOnTop("window-1", 331),
      windowOnTop("window-2", 784),
      windowOnTop("window-3", 1237),
      windowOnTop("window-4", 1688),
      ...leftPillarY.map((py, index) => pillar(`pillar-left-${index + 1}`, 139, py)),
      ...rightPillarY.map((py, index) => pillar(`pillar-right-${index + 1}`, 1879.5, py)),
      ...bottomPillarX.map((px, index) => pillar(`pillar-bottom-${index + 1}`, px, 1265)),
    ],
    people: [],
    groups: [],
  };
}

export function createBlankProject(id = createId("project")): ProjectDocument {
  return {
    id,
    name: "Untitled event",
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: { gridSize: 1, snap: true, showGrid: true, layoutLocked: false },
    boundary: [
      { x: 0, y: 0 },
      { x: 60, y: 0 },
      { x: 60, y: 40 },
      { x: 0, y: 40 },
    ],
    underlay: null,
    tables: [],
    elements: [],
    people: [],
    groups: [],
  };
}

/** Placement that lines the bundled plan image up with `createVenueProject`. */
export function venueUnderlayPlacement(dataUrl: string) {
  return {
    dataUrl,
    opacity: 0.45,
    locked: true,
    hidden: false,
    x: round(-ORIGIN_X / PX_PER_FOOT),
    y: round(-ORIGIN_Y / PX_PER_FOOT),
    width: round(2026 / PX_PER_FOOT),
    naturalWidth: 2026,
    naturalHeight: 1700,
    above: true,
  };
}

/**
 * Lithos rehearsal dinner, main private room, sketched from a portrait photo.
 * Room is 40 ft wide by 52 ft deep, origin at the upper left, +y down.
 * Rectangular tables are 3 ft wide with 2 ft of length per seat on the long sides
 * and no seats on the short ends. 79 guests are not imported.
 * Upper capacities are 12 + 16 + 14 + 14 + 12 + 12 = 80.
 */
export function createLithosProject(id = createId("project")): ProjectDocument {
  const table = (
    number: number,
    x: number,
    y: number,
    width: number,
    height: number,
    seats: number,
  ): TableItem => ({
    id: `lithos-table-${number}`,
    shape: "rect",
    x,
    y,
    rotation: 0,
    width,
    height,
    sizeFromCapacity: false,
    minCapacity: seats,
    maxCapacity: seats,
    number,
    name: "",
    oneSided: false,
    endChairs: false,
    guestIds: [],
  });

  return {
    id,
    name: "Lithos rehearsal dinner",
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: { gridSize: 1, snap: true, showGrid: true, layoutLocked: false },
    boundary: [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 52 },
      { x: 0, y: 52 },
    ],
    underlay: null,
    tables: [
      table(1, 15, 8, 12, 3, 12),
      table(2, 33.5, 14, 3, 16, 16),
      table(3, 7, 26, 3, 14, 14),
      table(4, 18, 22, 3, 14, 14),
      table(5, 29, 36, 12, 3, 12),
      table(6, 29, 45, 12, 3, 12),
    ],
    elements: [
      { id: "fireplace", kind: "bar", x: 20, y: 1.4, rotation: 0, width: 8, height: 1.6, label: "Fireplace" },
      { id: "alcove-wall", kind: "wall", x1: 7, y1: 0, x2: 7, y2: 6, thickness: 0.5 },
      { id: "alcove-label", kind: "label", x: 3.5, y: 3, rotation: 0, text: "Alcove", fontSize: 1.25 },
      { id: "kitchen-door", kind: "door", x: 0, y: 32, rotation: 90, width: 3, double: false },
      { id: "kitchen-label", kind: "label", x: 3.2, y: 32, rotation: 0, text: "Kitchen", fontSize: 1.25 },
      { id: "entrance-door", kind: "door", x: 12, y: 52, rotation: 0, width: 4, double: true },
      { id: "entrance-label", kind: "label", x: 12, y: 49.2, rotation: 0, text: "Entrance", fontSize: 1.25 },
      { id: "servers", kind: "bar", x: 38.6, y: 22, rotation: 0, width: 1.75, height: 6, label: "Servers" },
    ],
    people: [],
    groups: [],
  };
}
