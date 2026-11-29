import { describe, expect, it } from "vitest";
import { addGuest, assignGroupTable } from "../model/guests";
import { createVenueProject } from "../model/template";
import { exportGroupsCsv, exportGuestsCsv } from "./export";

describe("csv export", () => {
  it("writes the group list and the per-guest list with seats", () => {
    let doc = addGuest(createVenueProject("export"), { full: "Ann Abe" });
    const group = doc.groups[0].id;
    doc = addGuest(doc, { full: "Ben Abe", groupId: group });
    const table = doc.tables.find((item) => item.number === 2)!;
    doc = assignGroupTable(doc, group, table.id);
    const groups = exportGroupsCsv(doc);
    expect(groups.split("\n")[0]).toBe("name,count,table");
    expect(groups).toContain("Ann and Ben Abe,2,2");
    const guests = exportGuestsCsv(doc);
    expect(guests.split("\n")[0]).toBe("name,group,table,seat");
    expect(guests).toContain("Ann Abe,Ann and Ben Abe,2,1");
    expect(guests).toContain("Ben Abe,Ann and Ben Abe,2,2");
  });
});
