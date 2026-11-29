import type { ProjectDocument } from "../model/types";

/**
 * Seat order for one table. Groups stay in contiguous blocks, in the order the
 * groups appear on the plan (assignment order). Members keep their order in the group.
 */
export function packedSeatIds(doc: ProjectDocument, tableId: string): string[] {
  const known = new Set(doc.people.map((person) => person.id));
  const ids: string[] = [];
  for (const group of doc.groups) {
    if (group.tableId !== tableId) continue;
    for (const id of group.memberIds) {
      if (known.has(id) && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}

export function groupIdForPerson(doc: ProjectDocument, personId: string): string | null {
  return doc.people.find((person) => person.id === personId)?.groupId ?? doc.groups.find((group) => group.memberIds.includes(personId))?.id ?? null;
}
