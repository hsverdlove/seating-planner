import { syncSeating } from "./guests";
import type { ProjectDocument, TableItem } from "./types";

/** One or two lines for a seat drag. No trailing separator. */
export function seatDragLines(count: number, tableNumber: number | null, groupName?: string): string[] {
  const guests = `${count} ${count === 1 ? "guest" : "guests"}`;
  const table = tableNumber === null ? "unnumbered table" : `table ${tableNumber}`;
  const line = `${guests} from ${table}`;
  return groupName ? [line, groupName] : [line];
}

export function tableLabel(table: TableItem): string {
  if (table.number === null) return table.name || "Unnumbered table";
  return table.name ? `Table ${table.number} · ${table.name}` : `Table ${table.number}`;
}

/** Hover title. A name is appended for every table shape, including table 0. */
export function hoverTableTitle(table: Pick<TableItem, "number" | "name">): string {
  const number = table.number === null ? "Table" : `Table ${table.number}`;
  const name = table.name.trim();
  return name ? `${number} - ${name}` : number;
}

export function guestsAt(doc: ProjectDocument, tableId: string): number {
  return doc.groups.filter((group) => group.tableId === tableId).reduce((sum, group) => sum + group.memberIds.length, 0);
}

export interface MoveImpact {
  sourceGuests: number;
  targetGuests: number;
  targetMax: number;
  combined: number;
  over: boolean;
  targetOccupied: boolean;
}

export function moveImpact(doc: ProjectDocument, fromId: string, toId: string): MoveImpact {
  const target = doc.tables.find((table) => table.id === toId);
  const sourceGuests = guestsAt(doc, fromId);
  const targetGuests = guestsAt(doc, toId);
  const targetMax = target?.maxCapacity ?? 0;
  const combined = sourceGuests + targetGuests;
  return {
    sourceGuests,
    targetGuests,
    targetMax,
    combined,
    over: combined > targetMax,
    targetOccupied: targetGuests > 0,
  };
}

/** Move every group on the source table onto the target. The source is left empty and both tables are re-packed. */
export function moveTableGuests(doc: ProjectDocument, fromId: string, toId: string): ProjectDocument {
  if (fromId === toId) return doc;
  if (!doc.tables.some((table) => table.id === fromId) || !doc.tables.some((table) => table.id === toId)) return doc;
  return syncSeating({
    ...doc,
    groups: doc.groups.map((group) => (group.tableId === fromId ? { ...group, tableId: toId } : group)),
  });
}

/**
 * Exchange the groups seated at two tables, and the table names that travel with them.
 * The number, place, shape, and capacities stay on each table. Tables have no notes or tags.
 */
export function swapTableGuests(doc: ProjectDocument, a: string, b: string): ProjectDocument {
  if (a === b) return doc;
  const left = doc.tables.find((table) => table.id === a);
  const right = doc.tables.find((table) => table.id === b);
  if (!left || !right) return doc;
  return syncSeating({
    ...doc,
    tables: doc.tables.map((table) => {
      if (table.id === a) return { ...table, name: right.name };
      if (table.id === b) return { ...table, name: left.name };
      return table;
    }),
    groups: doc.groups.map((group) => {
      if (group.tableId === a) return { ...group, tableId: b };
      if (group.tableId === b) return { ...group, tableId: a };
      return group;
    }),
  });
}

export interface SeatingSummary {
  guests: number;
  seated: number;
  unassigned: number;
  overCapacity: number;
}

export function seatingSummary(doc: ProjectDocument): SeatingSummary {
  const seatedIds = new Set(doc.groups.filter((group) => group.tableId).flatMap((group) => group.memberIds));
  const seated = doc.people.filter((person) => seatedIds.has(person.id)).length;
  return {
    guests: doc.people.length,
    seated,
    unassigned: doc.people.length - seated,
    overCapacity: doc.tables.filter((table) => table.guestIds.length > table.maxCapacity).length,
  };
}
