import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { exportGuestsCsv } from "../lib/export";
import { addGuest, applyGuestImport, assignGroupTable, previewGuestCsv } from "./guests";
import { parseProject } from "./parse";
import { createVenueProject } from "./template";
import { SCHEMA_VERSION } from "./types";

const fixture = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/schema-v1-plan.json"), "utf8"));

describe("duplicate guest names", () => {
  it("imports the same name as separate guests, in one group and across groups", () => {
    const start = createVenueProject("dup");
    const singles = previewGuestCsv(start, "name,table\nAlex Kim,1\nAlex Kim,2\n");
    expect(singles.warnings).toEqual([]);
    expect(singles.groups).toHaveLength(2);
    let doc = applyGuestImport(start, singles, false);
    const household = previewGuestCsv(doc, "name1,name2,table\nAlex Kim,Alex Kim,4\n");
    expect(household.warnings).toEqual([]);
    doc = applyGuestImport(doc, household, false);
    const alex = doc.people.filter((person) => person.full === "Alex Kim");
    expect(alex).toHaveLength(4);
    expect(new Set(alex.map((person) => person.id)).size).toBe(4);
    const together = doc.groups.find((group) => group.memberIds.length === 2)!;
    expect(together.memberIds).toHaveLength(2);
    expect(doc.tables.find((table) => table.number === 4)?.guestIds).toEqual(together.memberIds);
  });

  it("assigns, exports, and reloads two guests who share a name", () => {
    let doc = addGuest(createVenueProject("assign"), { full: "Alex Kim" });
    const first = doc.groups[0].id;
    doc = addGuest(doc, { full: "Alex Kim", groupId: first });
    doc = addGuest(doc, { full: "Alex Kim" });
    const second = doc.groups.find((group) => group.id !== first)!.id;
    const table1 = doc.tables.find((table) => table.number === 1)!;
    const table2 = doc.tables.find((table) => table.number === 2)!;
    doc = assignGroupTable(doc, first, table1.id);
    doc = assignGroupTable(doc, second, table2.id);
    expect(doc.people.filter((person) => person.full === "Alex Kim")).toHaveLength(3);
    expect(tableSeats(doc, 1)).toHaveLength(2);
    expect(tableSeats(doc, 2)).toHaveLength(1);
    expect(new Set([...tableSeats(doc, 1), ...tableSeats(doc, 2)]).size).toBe(3);

    const exported = exportGuestsCsv(doc);
    expect(exported.split("\n").filter((row) => row.startsWith("Alex Kim,"))).toHaveLength(3);

    const reloaded = parseProject(JSON.parse(JSON.stringify(doc)));
    expect(reloaded?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(reloaded?.people.filter((person) => person.full === "Alex Kim").map((person) => person.id).sort()).toEqual(
      doc.people.filter((person) => person.full === "Alex Kim").map((person) => person.id).sort(),
    );
    expect(reloaded?.tables.find((table) => table.number === 1)?.guestIds).toEqual(tableSeats(doc, 1));
    expect(reloaded?.groups.find((group) => group.id === first)?.tableId).toBe(table1.id);
  });
});

describe("schema 1 plans", () => {
  it("keeps ids, groups, tags, and seats when a saved file is opened", () => {
    const doc = parseProject(fixture);
    expect(doc?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc?.updatedAt).toBe("2026-01-15T12:00:00.000Z");
    expect(doc?.people.map((person) => person.id)).toEqual(["person-a", "person-b", "person-c"]);
    expect(doc?.people.every((person) => person.full === "Alex Kim")).toBe(true);
    expect(doc?.people.find((person) => person.id === "person-a")?.tags).toEqual(["bride"]);
    expect(doc?.groups.find((group) => group.id === "group-1")).toMatchObject({
      memberIds: ["person-a", "person-b"],
      tags: ["family"],
      displayNameOverride: "The Kims",
      tableId: "table-5",
    });
    expect(doc?.groups.find((group) => group.id === "group-2")?.tags).toEqual(["friends"]);
    expect(doc?.tables.find((table) => table.id === "table-5")).toMatchObject({
      number: 5,
      name: "Family",
      guestIds: ["person-a", "person-b"],
    });
    expect(doc?.tables.find((table) => table.id === "table-8")?.guestIds).toEqual(["person-c"]);
  });
});

function tableSeats(doc: { tables: { number: number | null; guestIds: string[] }[] }, number: number) {
  return doc.tables.find((table) => table.number === number)?.guestIds ?? [];
}
