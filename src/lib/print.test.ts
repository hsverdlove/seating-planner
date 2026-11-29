import { describe, expect, it } from "vitest";
import { addGuest, assignGroupTable } from "../model/guests";
import { createVenueProject } from "../model/template";
import { escortList, planNameLines, rosterByTable } from "./print";

describe("print lists", () => {
  it("groups people by table and sorts escort cards by last name", () => {
    let doc = addGuest(createVenueProject("print"), { full: "Zoe Adams" });
    const zoe = doc.groups[0].id;
    doc = addGuest(doc, { full: "Ann Baker" });
    const table = doc.tables.find((item) => item.number === 4)!;
    doc = assignGroupTable(doc, zoe, table.id);
    const roster = rosterByTable(doc);
    expect(roster[0].heading).toBe("Table 4");
    expect(roster[0].people).toEqual(["Zoe Adams"]);
    expect(roster.some((row) => row.heading === "Unassigned" && row.people.includes("Ann Baker"))).toBe(true);
    const cards = escortList(doc);
    expect(cards.map((card) => card.name)).toEqual(["Zoe Adams", "Ann Baker"]);
    expect(cards[0].table).toBe("4");
    expect(cards[1].table).toBe("—");
  });

  it("keeps plan names readable and counts the rest", () => {
    const lines = planNameLines(["A", "B", "C", "D", "E"], 4);
    expect(lines).toEqual(["A", "B", "C", "+2 more"]);
    expect(planNameLines(["Ada"])).toEqual(["Ada"]);
  });
});
