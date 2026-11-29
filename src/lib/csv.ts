import Papa from "papaparse";
import { splitName } from "./names";

export interface ImportedPerson {
  full: string;
  first: string;
  last: string;
}

export interface ImportedGroup {
  members: ImportedPerson[];
  tags: string[];
  /** Table number from the file, or null when the cell was blank. */
  tableNumber: number | null;
  tableMissing: boolean;
}

export interface CsvPreview {
  style: "name" | "nameN";
  groups: ImportedGroup[];
  unknownColumns: string[];
  warnings: string[];
}

const NAME_N = /^name([1-6])$/;
const KNOWN = new Set(["name", "tags", "table", "name1", "name2", "name3", "name4", "name5", "name6"]);

/**
 * Parse a guest CSV.
 * `name` makes one single-person group per row.
 * `name1`..`name6` make one group per household. Rows that share the same
 * name1 are one group; if their table numbers disagree, the first name1 row wins.
 */
export function parseGuestCsv(csv: string, existingTableNumbers: readonly number[]): CsvPreview {
  const parsed = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });
  const fields = (parsed.meta.fields ?? []).filter((field) => field);
  const style: CsvPreview["style"] = fields.some((field) => NAME_N.test(field)) ? "nameN" : "name";
  const unknownColumns = [...new Set(fields.filter((field) => !KNOWN.has(field)))].sort();
  const warnings = parsed.errors.map((error) => error.message);
  const existing = new Set(existingTableNumbers);
  const rows = parsed.data.filter((row) => Object.values(row).some((value) => String(value ?? "").trim()));

  const groups = style === "nameN" ? groupsFromNameN(rows, existing, warnings) : groupsFromName(rows, existing, warnings);
  return { style, groups, unknownColumns, warnings };
}

function groupsFromName(rows: Record<string, string>[], existing: Set<number>, warnings: string[]): ImportedGroup[] {
  const groups: ImportedGroup[] = [];
  rows.forEach((row, index) => {
    const full = cell(row, "name");
    if (!full) {
      if (cell(row, "table") || cell(row, "tags")) warnings.push(`Row ${index + 2} has no name.`);
      return;
    }
    const table = readTable(row, index, warnings);
    groups.push({
      members: [toPerson(full)],
      tags: readTags(row),
      tableNumber: table,
      tableMissing: table !== null && !existing.has(table),
    });
  });
  return groups;
}

function groupsFromNameN(rows: Record<string, string>[], existing: Set<number>, warnings: string[]): ImportedGroup[] {
  const order: Draft[] = [];
  const byKey = new Map<string, Draft>();
  rows.forEach((row, index) => {
    const names = [1, 2, 3, 4, 5, 6].map((n) => cell(row, `name${n}`)).filter(Boolean);
    if (names.length === 0) {
      if (cell(row, "table") || cell(row, "tags")) warnings.push(`Row ${index + 2} has no name.`);
      return;
    }
    const primary = cell(row, "name1");
    const key = primary ? normalize(primary) : `row-${index}`;
    let draft = primary ? byKey.get(key) : undefined;
    const table = readTable(row, index, warnings);
    if (!draft) {
      draft = { members: [], tags: [], tableNumber: null, tableLocked: false };
      byKey.set(key, draft);
      order.push(draft);
    }
    for (const name of names) addMember(draft, name);
    for (const tag of readTags(row)) {
      if (!draft.tags.some((existing) => existing.toLocaleLowerCase() === tag.toLocaleLowerCase())) draft.tags.push(tag);
    }
    if (!draft.tableLocked && table !== null) {
      draft.tableNumber = table;
      draft.tableLocked = true;
    }
  });
  return order.map((draft) => ({
    members: draft.members,
    tags: draft.tags,
    tableNumber: draft.tableNumber,
    tableMissing: draft.tableNumber !== null && !existing.has(draft.tableNumber),
  }));
}

interface Draft {
  members: ImportedPerson[];
  tags: string[];
  tableNumber: number | null;
  /** True once name1's first row provided a table number. Later rows cannot replace it. */
  tableLocked: boolean;
}

function addMember(draft: Draft, full: string) {
  const person = toPerson(full);
  const key = normalize(person.full);
  if (draft.members.some((member) => normalize(member.full) === key)) return;
  draft.members.push(person);
}

function toPerson(full: string): ImportedPerson {
  const parsed = splitName(full);
  return { full: parsed.full, first: parsed.first, last: parsed.last };
}

function readTags(row: Record<string, string>): string[] {
  return cell(row, "tags")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function readTable(row: Record<string, string>, index: number, warnings: string[]): number | null {
  const raw = cell(row, "table");
  if (!raw) return null;
  if (!/^-?\d+$/.test(raw)) {
    warnings.push(`Row ${index + 2} has a table value “${raw}” that is not a whole number.`);
    return null;
  }
  const number = Number(raw);
  if (number < 0) {
    warnings.push(`Row ${index + 2} has a negative table number.`);
    return null;
  }
  return number;
}

function cell(row: Record<string, string>, key: string): string {
  return String(row[key] ?? "").trim().replace(/\s+/g, " ");
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
