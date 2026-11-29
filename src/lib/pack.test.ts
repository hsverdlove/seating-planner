import { describe, expect, it } from "vitest";
import { addGuest, assignGroupTable } from "../model/guests";
import { createVenueProject } from "../model/template";
import { packedSeatIds } from "./pack";

describe("packed seats", () => {
  it("keeps each group in one block, in assignment order", () => {
    let doc = addGuest(createVenueProject("pack"), { full: "Ann Abe" });
    const first = doc.groups[0].id;
    doc = addGuest(doc, { full: "Ben Abe", groupId: first });
    doc = addGuest(doc, { full: "Cara Chen" });
    const second = doc.groups[1].id;
    doc = addGuest(doc, { full: "Dan Chen", groupId: second });
    const table = doc.tables.find((item) => item.number === 4)!;
    doc = assignGroupTable(doc, first, table.id);
    doc = assignGroupTable(doc, second, table.id);
    const names = packedSeatIds(doc, table.id).map((id) => doc.people.find((person) => person.id === id)?.full);
    expect(names).toEqual(["Ann Abe", "Ben Abe", "Cara Chen", "Dan Chen"]);
    expect(doc.tables.find((item) => item.id === table.id)?.guestIds).toEqual(packedSeatIds(doc, table.id));
  });
});
