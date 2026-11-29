import { parseGuestCsv, type CsvPreview, type ImportedGroup } from "../lib/csv";
import { displayName, splitName } from "../lib/names";
import { assignTableNumber } from "../lib/numbering";
import { addTable } from "./ops";
import { boundaryFrame } from "./measure";
import { createId } from "./ids";
import type { GuestGroup, Person, ProjectDocument, TableItem } from "./types";

export type TableFilter = "all" | "unassigned" | number;
export type GuestSort = "name" | "count" | "table";

export function groupDisplayName(doc: ProjectDocument, group: GuestGroup): string {
  return displayName(membersOf(doc, group), group.displayNameOverride);
}

export function membersOf(doc: ProjectDocument, group: GuestGroup): Person[] {
  const byId = new Map(doc.people.map((person) => [person.id, person]));
  return group.memberIds.map((id) => byId.get(id)).filter((person): person is Person => Boolean(person));
}

export function collectTags(doc: ProjectDocument): string[] {
  const tags = new Set<string>();
  for (const group of doc.groups) for (const tag of group.tags) tags.add(tag);
  for (const person of doc.people) for (const tag of person.tags) tags.add(tag);
  return [...tags].sort((a, b) => a.localeCompare(b));
}

export function filterGroups(
  doc: ProjectDocument,
  options: { query: string; tags: string[]; table: TableFilter },
): GuestGroup[] {
  const query = options.query.trim().toLocaleLowerCase();
  const wanted = new Set(options.tags.map((tag) => tag.toLocaleLowerCase()));
  const tableId = options.table === "all" || options.table === "unassigned" ? null : tableIdForNumber(doc, options.table);
  return doc.groups.filter((group) => {
    if (options.table === "unassigned" && group.tableId) return false;
    if (typeof options.table === "number" && group.tableId !== tableId) return false;
    if (wanted.size > 0 && !groupHasTag(doc, group, wanted)) return false;
    if (!query) return true;
    if (groupDisplayName(doc, group).toLocaleLowerCase().includes(query)) return true;
    return membersOf(doc, group).some((person) =>
      [person.full, person.first, person.last].some((part) => part.toLocaleLowerCase().includes(query)),
    );
  });
}

export function sortGroups(doc: ProjectDocument, groups: readonly GuestGroup[], sort: GuestSort): GuestGroup[] {
  const copy = [...groups];
  const numberOf = (group: GuestGroup) => doc.tables.find((table) => table.id === group.tableId)?.number;
  copy.sort((a, b) => {
    if (sort === "count") return b.memberIds.length - a.memberIds.length || groupDisplayName(doc, a).localeCompare(groupDisplayName(doc, b));
    if (sort === "table") {
      const an = numberOf(a);
      const bn = numberOf(b);
      if (an == null && bn != null) return 1;
      if (an != null && bn == null) return -1;
      if (an != null && bn != null && an !== bn) return an - bn;
    }
    return groupDisplayName(doc, a).localeCompare(groupDisplayName(doc, b));
  });
  return copy;
}

export function addGuest(
  doc: ProjectDocument,
  input: { full: string; tags?: string[]; groupId?: string | null },
): ProjectDocument {
  const parsed = splitName(input.full);
  if (!parsed.full) return doc;
  const person: Person = {
    id: createId("person"),
    first: parsed.first,
    last: parsed.last,
    full: parsed.full,
    groupId: null,
    tags: cleanTags(input.tags ?? []),
  };
  let groups = doc.groups;
  let groupId = input.groupId ?? null;
  if (!groupId || !groups.some((group) => group.id === groupId)) {
    groupId = createId("group");
    groups = [...groups, emptyGroup(groupId, [person.id])];
  } else {
    groups = groups.map((group) => (group.id === groupId ? { ...group, memberIds: [...group.memberIds, person.id] } : group));
  }
  person.groupId = groupId;
  return syncSeating({ ...doc, people: [...doc.people, person], groups });
}

export function setGroupOverride(doc: ProjectDocument, groupId: string, override: string | null): ProjectDocument {
  return {
    ...doc,
    groups: doc.groups.map((group) => (group.id === groupId ? { ...group, displayNameOverride: override } : group)),
  };
}

export function setGroupTags(doc: ProjectDocument, groupId: string, tags: string[]): ProjectDocument {
  return { ...doc, groups: doc.groups.map((group) => (group.id === groupId ? { ...group, tags: cleanTags(tags) } : group)) };
}

export function setPersonTags(doc: ProjectDocument, personId: string, tags: string[]): ProjectDocument {
  return { ...doc, people: doc.people.map((person) => (person.id === personId ? { ...person, tags: cleanTags(tags) } : person)) };
}

export function assignGroupTable(doc: ProjectDocument, groupId: string, tableId: string | null): ProjectDocument {
  if (tableId && !doc.tables.some((table) => table.id === tableId)) return doc;
  return syncSeating({
    ...doc,
    groups: doc.groups.map((group) => (group.id === groupId ? { ...group, tableId } : group)),
  });
}

export function deletePerson(doc: ProjectDocument, personId: string): ProjectDocument {
  const people = doc.people.filter((person) => person.id !== personId);
  const groups = doc.groups
    .map((group) => ({ ...group, memberIds: group.memberIds.filter((id) => id !== personId) }))
    .filter((group) => group.memberIds.length > 0);
  return syncSeating({ ...doc, people, groups });
}

export function deleteGroup(doc: ProjectDocument, groupId: string): ProjectDocument {
  const group = doc.groups.find((item) => item.id === groupId);
  if (!group) return doc;
  const memberIds = new Set(group.memberIds);
  return syncSeating({
    ...doc,
    people: doc.people.filter((person) => !memberIds.has(person.id)),
    groups: doc.groups.filter((item) => item.id !== groupId),
  });
}

/** Pull the selected people into a new unassigned group. */
export function splitPeople(doc: ProjectDocument, personIds: string[]): ProjectDocument {
  const moving = new Set(personIds);
  if (moving.size === 0) return doc;
  const people = doc.people.map((person) => (moving.has(person.id) ? { ...person, groupId: person.groupId } : person));
  const nextGroupId = createId("group");
  let moved = false;
  const groups = doc.groups
    .map((group) => {
      const stay = group.memberIds.filter((id) => !moving.has(id));
      const leave = group.memberIds.filter((id) => moving.has(id));
      if (leave.length === 0) return group;
      moved = true;
      return { ...group, memberIds: stay };
    })
    .filter((group) => group.memberIds.length > 0);
  if (!moved) return doc;
  for (const person of people) {
    if (moving.has(person.id)) person.groupId = nextGroupId;
  }
  groups.push(emptyGroup(nextGroupId, [...moving]));
  return syncSeating({ ...doc, people, groups });
}

export function movePerson(doc: ProjectDocument, personId: string, toGroupId: string): ProjectDocument {
  if (!doc.groups.some((group) => group.id === toGroupId)) return doc;
  const from = doc.groups.find((group) => group.memberIds.includes(personId));
  if (!from || from.id === toGroupId) return doc;
  const groups = doc.groups
    .map((group) => {
      if (group.id === from.id) return { ...group, memberIds: group.memberIds.filter((id) => id !== personId) };
      if (group.id === toGroupId) return { ...group, memberIds: [...group.memberIds, personId] };
      return group;
    })
    .filter((group) => group.memberIds.length > 0);
  const people = doc.people.map((person) => (person.id === personId ? { ...person, groupId: toGroupId } : person));
  return syncSeating({ ...doc, people, groups });
}

/** Merge into the first id. Its table and override stay. Tags are combined. */
export function mergeGroups(doc: ProjectDocument, groupIds: string[]): ProjectDocument {
  const ids = groupIds.filter((id, index) => groupIds.indexOf(id) === index);
  if (ids.length < 2) return doc;
  const [targetId, ...rest] = ids;
  const target = doc.groups.find((group) => group.id === targetId);
  if (!target) return doc;
  const restGroups = rest.map((id) => doc.groups.find((group) => group.id === id)).filter((group): group is GuestGroup => Boolean(group));
  const memberIds = [...target.memberIds];
  const tags = [...target.tags];
  for (const group of restGroups) {
    for (const id of group.memberIds) if (!memberIds.includes(id)) memberIds.push(id);
    for (const tag of group.tags) if (!tags.some((existing) => existing.toLocaleLowerCase() === tag.toLocaleLowerCase())) tags.push(tag);
  }
  const dropping = new Set(restGroups.map((group) => group.id));
  const groups = doc.groups
    .filter((group) => !dropping.has(group.id))
    .map((group) => (group.id === targetId ? { ...group, memberIds, tags } : group));
  const people = doc.people.map((person) => (memberIds.includes(person.id) ? { ...person, groupId: targetId } : person));
  return syncSeating({ ...doc, people, groups });
}

export function previewGuestCsv(doc: ProjectDocument, csv: string): CsvPreview {
  return parseGuestCsv(csv, doc.tables.map((table) => table.number).filter((number): number is number => number !== null));
}

export function applyGuestImport(doc: ProjectDocument, preview: CsvPreview, createMissing: boolean): ProjectDocument {
  let next = doc;
  const tableByNumber = new Map<number, string>();
  for (const table of next.tables) {
    if (table.number !== null) tableByNumber.set(table.number, table.id);
  }
  if (createMissing) {
    const missing = [...new Set(preview.groups.filter((group) => group.tableMissing && group.tableNumber !== null).map((group) => group.tableNumber as number))].sort(
      (a, b) => a - b,
    );
    for (const requested of missing) {
      const created = createNumberedTable(next, requested);
      next = created.doc;
      if (created.number !== null) tableByNumber.set(requested, created.id);
    }
  }
  const people = [...next.people];
  const groups = [...next.groups];
  for (const imported of preview.groups) {
    if (imported.members.length === 0) continue;
    const memberIds: string[] = [];
    for (const member of imported.members) {
      const person: Person = {
        id: createId("person"),
        first: member.first,
        last: member.last,
        full: member.full,
        groupId: null,
        tags: [],
      };
      memberIds.push(person.id);
      people.push(person);
    }
    const groupId = createId("group");
    for (const person of people) {
      if (memberIds.includes(person.id)) person.groupId = groupId;
    }
    const tableId = imported.tableNumber === null ? null : tableByNumber.get(imported.tableNumber) ?? null;
    groups.push({
      id: groupId,
      memberIds,
      tags: cleanTags(imported.tags),
      displayNameOverride: null,
      tableId,
    });
  }
  return syncSeating({ ...next, people, groups });
}

export function plannedNumbers(existing: number[], requests: number[]): { requested: number; number: number }[] {
  let tables = existing.map((number, index) => ({ id: `existing-${index}`, number: number as number | null }));
  const planned: { requested: number; number: number }[] = [];
  for (const requested of [...new Set(requests)].sort((a, b) => a - b)) {
    const id = `new-${requested}`;
    tables = [...tables, { id, number: null }];
    tables = assignTableNumber(tables, id, requested);
    planned.push({ requested, number: tables.find((table) => table.id === id)?.number ?? requested });
  }
  return planned;
}

function createNumberedTable(doc: ProjectDocument, requested: number): { doc: ProjectDocument; id: string; number: number | null } {
  const frame = boundaryFrame(doc.boundary);
  const extras = doc.tables.filter((table) => table.x > frame.maxX + 1).length;
  const id = createId("table");
  let next = addTable(doc, {
    id,
    x: frame.maxX + 6,
    y: frame.minY + 4 + extras * 8,
    shape: "round",
    minCapacity: 10,
    maxCapacity: 10,
  });
  next = setNumber(next, id, requested);
  return { doc: next, id, number: next.tables.find((table) => table.id === id)?.number ?? null };
}

function setNumber(doc: ProjectDocument, id: string, requested: number): ProjectDocument {
  const tables = assignTableNumber(doc.tables, id, requested) as TableItem[];
  if (tables === doc.tables) return doc;
  return { ...doc, tables };
}

export function syncSeating(doc: ProjectDocument): ProjectDocument {
  const wanted = new Map<string, string[]>();
  for (const group of doc.groups) {
    if (!group.tableId || !doc.tables.some((table) => table.id === group.tableId)) continue;
    const list = wanted.get(group.tableId) ?? [];
    for (const id of group.memberIds) if (!list.includes(id)) list.push(id);
    wanted.set(group.tableId, list);
  }
  let changed = false;
  const tables = doc.tables.map((table) => {
    const ids = wanted.get(table.id) ?? [];
    const kept = table.guestIds.filter((id) => ids.includes(id));
    const added = ids.filter((id) => !kept.includes(id));
    const guestIds = [...kept, ...added];
    if (guestIds.length !== table.guestIds.length || guestIds.some((id, index) => id !== table.guestIds[index])) changed = true;
    return guestIds === table.guestIds ? table : { ...table, guestIds };
  });
  const groups = doc.groups.map((group) => {
    if (group.tableId && !doc.tables.some((table) => table.id === group.tableId)) {
      changed = true;
      return { ...group, tableId: null };
    }
    return group;
  });
  if (!changed && groups.every((group, index) => group === doc.groups[index])) return doc;
  return { ...doc, tables, groups };
}

function emptyGroup(id: string, memberIds: string[]): GuestGroup {
  return { id, memberIds, tags: [], displayNameOverride: null, tableId: null };
}

function groupHasTag(doc: ProjectDocument, group: GuestGroup, wanted: Set<string>): boolean {
  if (group.tags.some((tag) => wanted.has(tag.toLocaleLowerCase()))) return true;
  return membersOf(doc, group).some((person) => person.tags.some((tag) => wanted.has(tag.toLocaleLowerCase())));
}

function tableIdForNumber(doc: ProjectDocument, number: number): string | null {
  return doc.tables.find((table) => table.number === number)?.id ?? null;
}

function cleanTags(tags: string[]): string[] {
  const cleaned: string[] = [];
  for (const tag of tags) {
    const value = tag.trim();
    if (!value) continue;
    if (cleaned.some((existing) => existing.toLocaleLowerCase() === value.toLocaleLowerCase())) continue;
    cleaned.push(value);
  }
  return cleaned;
}

export type { CsvPreview, ImportedGroup };
