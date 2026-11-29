import { describe, expect, it } from "vitest";
import { createVenueProject } from "./template";
import {
  addGuest,
  applyGuestImport,
  assignGroupTable,
  deleteGroup,
  deletePerson,
  filterGroups,
  groupDisplayName,
  mergeGroups,
  movePerson,
  previewGuestCsv,
  setGroupOverride,
  splitPeople,
} from "./guests";
import { parseGuestCsv } from "../lib/csv";

function venue() {
  return createVenueProject("venue-test");
}

describe("guest editing", () => {
  it("adds a person as a new group and can add another into that group", () => {
    let doc = addGuest(venue(), { full: "John Smith Jr.", tags: ["family"] });
    const group = doc.groups[0];
    expect(groupDisplayName(doc, group)).toBe("John Smith Jr.");
    expect(doc.people[0]).toMatchObject({ first: "John", last: "Smith Jr.", tags: ["family"] });
    doc = addGuest(doc, { full: "Jane Smith", groupId: group.id });
    expect(doc.groups).toHaveLength(1);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("John Smith Jr. and Jane Smith");
  });

  it("keeps a manual name until the override is cleared", () => {
    let doc = addGuest(venue(), { full: "John Smith" });
    doc = addGuest(doc, { full: "Mary Smith", groupId: doc.groups[0].id });
    doc = setGroupOverride(doc, doc.groups[0].id, "College friends");
    doc = addGuest(doc, { full: "Emma Smith", groupId: doc.groups[0].id });
    expect(groupDisplayName(doc, doc.groups[0])).toBe("College friends");
    doc = setGroupOverride(doc, doc.groups[0].id, null);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("The Smith Family");
  });

  it("splits a person into a new group and merges groups back", () => {
    let doc = addGuest(venue(), { full: "John Smith" });
    const groupId = doc.groups[0].id;
    doc = addGuest(doc, { full: "Mary Smith", groupId });
    doc = addGuest(doc, { full: "Emma Smith", groupId });
    const child = doc.people.find((person) => person.full === "Emma Smith")!;
    doc = splitPeople(doc, [child.id]);
    expect(doc.groups).toHaveLength(2);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("John and Mary Smith");
    expect(groupDisplayName(doc, doc.groups[1])).toBe("Emma Smith");
    doc = mergeGroups(doc, doc.groups.map((group) => group.id));
    expect(doc.groups).toHaveLength(1);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("The Smith Family");
  });

  it("moves a person and deletes a person or a whole group", () => {
    let doc = addGuest(venue(), { full: "Alice Chen" });
    const first = doc.groups[0].id;
    doc = addGuest(doc, { full: "Bob Patel" });
    const bob = doc.people.find((person) => person.full === "Bob Patel")!;
    doc = movePerson(doc, bob.id, first);
    expect(doc.groups).toHaveLength(1);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("Alice Chen and Bob Patel");
    doc = deletePerson(doc, bob.id);
    expect(doc.people.map((person) => person.full)).toEqual(["Alice Chen"]);
    doc = deleteGroup(doc, doc.groups[0].id);
    expect(doc.people).toHaveLength(0);
    expect(doc.groups).toHaveLength(0);
  });

  it("stores a table assignment on the group and on that table's guest list", () => {
    const start = venue();
    let doc = addGuest(start, { full: "John Smith" });
    doc = addGuest(doc, { full: "Mary Smith", groupId: doc.groups[0].id });
    const table = start.tables.find((item) => item.number === 5)!;
    doc = assignGroupTable(doc, doc.groups[0].id, table.id);
    expect(doc.groups[0].tableId).toBe(table.id);
    expect(doc.tables.find((item) => item.id === table.id)?.guestIds).toEqual(doc.groups[0].memberIds);
  });
});

describe("csv import into a plan", () => {
  const csv = [
    "name1,name2,name3,tags,table,meal",
    "John Smith,Mary Smith,,bride cousins,5,",
    "John Smith,Emma Smith,,bride cousins,9,",
    "Alice Chen,Bob Patel,Cara Nguyen,french friends,8,",
    "Priya Shah,Dev Shah,,college,21,vegetarian",
    "Solo Guest,,,,,",
  ].join("\n");

  it("previews missing tables, unknown columns, and keeps repeated names apart", () => {
    const preview = previewGuestCsv(venue(), csv);
    expect(preview.unknownColumns).toEqual(["meal"]);
    const smiths = preview.groups.filter((group) => group.members[0]?.full === "John Smith");
    expect(smiths).toHaveLength(2);
    expect(smiths[0].members.map((member) => member.full)).toEqual(["John Smith", "Mary Smith"]);
    expect(smiths[0].tableNumber).toBe(5);
    expect(smiths[1].members.map((member) => member.full)).toEqual(["John Smith", "Emma Smith"]);
    expect(smiths[1].tableNumber).toBe(9);
    expect(smiths[0].tableMissing).toBe(false);
    expect(preview.groups.find((group) => group.tableNumber === 21)?.tableMissing).toBe(true);
  });

  it("seats imported groups at the existing table and can leave a missing table unassigned", () => {
    const start = venue();
    const preview = parseGuestCsv(csv, start.tables.map((table) => table.number).filter((number): number is number => number !== null));
    const doc = applyGuestImport(start, preview, false);
    const table5 = doc.tables.find((table) => table.number === 5)!;
    const table9 = doc.tables.find((table) => table.number === 9)!;
    const at5 = doc.groups.find((group) => group.tableId === table5.id)!;
    const at9 = doc.groups.find((group) => group.tableId === table9.id)!;
    expect(at5.memberIds).toHaveLength(2);
    expect(at9.memberIds).toHaveLength(2);
    expect(table5.guestIds).toEqual(at5.memberIds);
    expect(table9.guestIds).toEqual(at9.memberIds);
    const johns = doc.people.filter((person) => person.full === "John Smith");
    expect(johns).toHaveLength(2);
    expect(new Set(johns.map((person) => person.id)).size).toBe(2);
    const missing = doc.groups.find((group) => group.tags.includes("college"))!;
    expect(missing.tableId).toBeNull();
    expect(doc.tables.some((table) => table.number === 21)).toBe(false);
  });

  it("creates a missing table at the end of the sequence and assigns the group to it", () => {
    const start = venue();
    const preview = previewGuestCsv(start, "name,table\nPriya Shah,21\n");
    const doc = applyGuestImport(start, preview, true);
    const created = doc.tables.find((table) => !start.tables.some((existing) => existing.id === table.id))!;
    expect(created.number).toBe(19);
    expect(created.y).toBeGreaterThan(Math.max(...start.boundary.map((point) => point.y)));
    expect(doc.groups[0].tableId).toBe(created.id);
    expect(created.guestIds).toEqual(doc.groups[0].memberIds);
    expect(groupDisplayName(doc, doc.groups[0])).toBe("Priya Shah");
  });
});

describe("guest list filters", () => {
  it("filters by name, tag, table, and unassigned", () => {
    const start = venue();
    let doc = addGuest(start, { full: "John Smith", tags: ["bride cousins"] });
    const cousins = doc.groups[0].id;
    doc = addGuest(doc, { full: "Mary Smith", groupId: cousins });
    doc = assignGroupTable(doc, cousins, start.tables.find((table) => table.number === 0)!.id);
    doc = addGuest(doc, { full: "Alice Chen", tags: ["french friends"] });
    expect(filterGroups(doc, { query: "mary", tags: [], table: "all" }).map((group) => group.id)).toEqual([cousins]);
    expect(filterGroups(doc, { query: "", tags: ["french friends"], table: "all" })).toHaveLength(1);
    expect(filterGroups(doc, { query: "", tags: [], table: 0 })).toHaveLength(1);
    expect(filterGroups(doc, { query: "", tags: [], table: "unassigned" })).toHaveLength(1);
    expect(filterGroups(doc, { query: "smith", tags: ["bride cousins"], table: 0 })).toHaveLength(1);
  });
});
