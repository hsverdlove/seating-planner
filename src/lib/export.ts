import Papa from "papaparse";
import { groupDisplayName, membersOf } from "../model/guests";
import type { ProjectDocument } from "../model/types";
import { packedSeatIds } from "./pack";

/** Group list: name, count, table number (blank if unassigned). */
export function exportGroupsCsv(doc: ProjectDocument): string {
  const rows = doc.groups.map((group) => {
    const table = doc.tables.find((item) => item.id === group.tableId);
    return {
      name: groupDisplayName(doc, group),
      count: membersOf(doc, group).length,
      table: table?.number ?? "",
    };
  });
  return Papa.unparse(rows, { columns: ["name", "count", "table"], newline: "\n" });
}

/** One row per person: name, group, table, seat (1-based, blank if unassigned). */
export function exportGuestsCsv(doc: ProjectDocument): string {
  const rows = doc.people.map((person) => {
    const group = doc.groups.find((item) => item.id === person.groupId || item.memberIds.includes(person.id));
    const table = group ? doc.tables.find((item) => item.id === group.tableId) : undefined;
    const seats = table ? packedSeatIds(doc, table.id) : [];
    const index = seats.indexOf(person.id);
    return {
      name: person.full,
      group: group ? groupDisplayName(doc, group) : "",
      table: table?.number ?? "",
      seat: index >= 0 ? index + 1 : "",
    };
  });
  return Papa.unparse(rows, { columns: ["name", "group", "table", "seat"], newline: "\n" });
}
