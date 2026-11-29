import { boundaryFrame } from "../model/measure";
import type { ProjectDocument, TableItem } from "../model/types";

export interface TableRoster {
  heading: string;
  people: string[];
}

export interface EscortCard {
  name: string;
  table: string;
}

/** Seated tables first, then anyone still unassigned. */
export function rosterByTable(doc: ProjectDocument): TableRoster[] {
  const seated = [...doc.tables]
    .filter((table) => table.guestIds.length > 0)
    .sort((a, b) => (a.number ?? 10_000) - (b.number ?? 10_000) || a.name.localeCompare(b.name))
    .map((table) => ({ heading: tableHeading(table), people: namesOn(doc, table.guestIds) }));
  const seatedIds = new Set(doc.tables.flatMap((table) => table.guestIds));
  const unassigned = doc.people.filter((person) => !seatedIds.has(person.id)).map((person) => person.full);
  if (unassigned.length > 0) seated.push({ heading: "Unassigned", people: unassigned.sort((a, b) => a.localeCompare(b)) });
  return seated;
}

/** Alphabetical by last name, for an escort-card table. */
export function escortList(doc: ProjectDocument): EscortCard[] {
  return [...doc.people]
    .map((person) => {
      const group = doc.groups.find((item) => item.id === person.groupId || item.memberIds.includes(person.id));
      const table = doc.tables.find((item) => item.id === group?.tableId);
      const number = table?.number;
      return {
        name: person.full,
        last: person.last,
        first: person.first,
        table: number === null || number === undefined ? "—" : String(number),
      };
    })
    .sort((a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first) || a.name.localeCompare(b.name))
    .map(({ name, table }) => ({ name, table }));
}

/**
 * Guest names drawn on the plan. The type stays large enough to read on a
 * landscape page; extra names are counted and listed in full on the next pages.
 */
export function planNameLines(names: string[], maxLines = 3): string[] {
  const trimmed = names.map((name) => (name.length > 22 ? `${name.slice(0, 21)}…` : name));
  if (trimmed.length <= maxLines) return trimmed;
  const shown = Math.max(1, maxLines - 1);
  return [...trimmed.slice(0, shown), `+${trimmed.length - shown} more`];
}

export function planFontFt(roomWidthFt: number): number {
  return (9 / 72) * (roomWidthFt / 10);
}

export function planViewBox(doc: ProjectDocument): string {
  const frame = boundaryFrame(doc.boundary);
  let minX = frame.minX;
  let minY = frame.minY;
  let maxX = frame.maxX;
  let maxY = frame.maxY;
  for (const table of doc.tables) {
    minX = Math.min(minX, table.x - table.width);
    maxX = Math.max(maxX, table.x + table.width);
    minY = Math.min(minY, table.y - table.height);
    maxY = Math.max(maxY, table.y + table.height);
  }
  const pad = 4;
  return `${minX - pad} ${minY - pad} ${Math.max(1, maxX - minX) + pad * 2} ${Math.max(1, maxY - minY) + pad * 2}`;
}

function tableHeading(table: TableItem): string {
  const number = table.number === null ? "Unnumbered" : `Table ${table.number}`;
  return table.name ? `${number} · ${table.name}` : number;
}

function namesOn(doc: ProjectDocument, ids: string[]): string[] {
  return ids.map((id) => doc.people.find((person) => person.id === id)?.full).filter((name): name is string => Boolean(name));
}
