import { describe, expect, it } from "vitest";
import { packedSeatIds } from "../lib/pack";
import { setTableCapacity } from "./ops";
import { addGuest, assignGroupTable } from "./guests";
import { createVenueProject } from "./template";
import { hoverTableTitle, moveImpact, moveTableGuests, seatDragLines, seatingSummary, swapTableGuests } from "./seating";
import { initialUi, useStore } from "../state/store";

function seatedPair() {
  let doc = createVenueProject("seat-test");
  const source = doc.tables.find((table) => table.number === 1)!;
  const target = doc.tables.find((table) => table.number === 2)!;
  doc = addGuest(doc, { full: "Ann Smith" });
  const smiths = doc.groups[0].id;
  doc = addGuest(doc, { full: "Bob Smith", groupId: smiths });
  doc = assignGroupTable(doc, smiths, source.id);
  doc = addGuest(doc, { full: "Cara Lee" });
  const cara = doc.groups.find((group) => group.id !== smiths)!.id;
  doc = assignGroupTable(doc, cara, target.id);
  return { doc, source, target, smiths, cara };
}

describe("table hover title", () => {
  it("appends the name for every table, including table 0, and omits a blank name", () => {
    const doc = createVenueProject("hover");
    const plain = doc.tables.find((table) => table.number === 5)!;
    const sweetheart = doc.tables.find((table) => table.number === 0)!;
    expect(hoverTableTitle(plain)).toBe("Table 5");
    expect(hoverTableTitle({ ...plain, name: "Family" })).toBe("Table 5 - Family");
    expect(hoverTableTitle(sweetheart)).toBe("Table 0 - Sweetheart");
    expect(hoverTableTitle({ number: plain.number, name: "Oval" })).toBe("Table 5 - Oval");
    expect(hoverTableTitle({ ...plain, number: null, name: "Head" })).toBe("Table - Head");
    expect(hoverTableTitle({ ...plain, name: "   " })).toBe("Table 5");
  });
});

describe("chair and table drags", () => {
  it("labels a table drag with the guest count and a chair drag with the group", () => {
    expect(seatDragLines(1, 5)).toEqual(["1 guest from table 5"]);
    expect(seatDragLines(3, 8)).toEqual(["3 guests from table 8"]);
    expect(seatDragLines(3, 5, "The Smith Family")).toEqual(["3 guests from table 5", "The Smith Family"]);
    expect(seatDragLines(2, 0).join("\n")).not.toContain("|");
  });

  it("moves only the grabbed group, while dragging the table moves every group", () => {
    const { doc, source, target, smiths, cara } = seatedPair();
    const together = assignGroupTable(doc, cara, source.id);
    const chair = assignGroupTable(together, smiths, target.id);
    expect(chair.groups.find((group) => group.id === smiths)?.tableId).toBe(target.id);
    expect(chair.groups.find((group) => group.id === cara)?.tableId).toBe(source.id);
    expect(chair.tables.find((table) => table.id === source.id)?.guestIds).toHaveLength(1);
    const table = moveTableGuests(together, source.id, target.id);
    expect(table.groups.find((group) => group.id === smiths)?.tableId).toBe(target.id);
    expect(table.groups.find((group) => group.id === cara)?.tableId).toBe(target.id);
    expect(table.tables.find((item) => item.id === source.id)?.guestIds).toEqual([]);
  });
});

describe("whole-table guest moves", () => {
  it("moves every group onto the target and leaves the source empty", () => {
    const { doc, source, target, smiths, cara } = seatedPair();
    const moved = moveTableGuests(doc, source.id, target.id);
    expect(moved.groups.find((group) => group.id === smiths)?.tableId).toBe(target.id);
    expect(moved.groups.find((group) => group.id === cara)?.tableId).toBe(target.id);
    expect(moved.tables.find((table) => table.id === source.id)?.guestIds).toEqual([]);
    const seats = moved.tables.find((table) => table.id === target.id)?.guestIds ?? [];
    expect(seats).toEqual(packedSeatIds(moved, target.id));
    const smithIds = moved.groups.find((group) => group.id === smiths)!.memberIds;
    const start = seats.indexOf(smithIds[0]);
    expect(seats.slice(start, start + smithIds.length)).toEqual(smithIds);
  });

  it("swaps the guests and the table names, and leaves the numbers in place", () => {
    const { doc, source, target, smiths, cara } = seatedPair();
    const named = {
      ...doc,
      tables: doc.tables.map((table) => {
        if (table.id === source.id) return { ...table, name: "Family" };
        if (table.id === target.id) return { ...table, name: "Friends" };
        return table;
      }),
    };
    const swapped = swapTableGuests(named, source.id, target.id);
    expect(swapped.groups.find((group) => group.id === smiths)?.tableId).toBe(target.id);
    expect(swapped.groups.find((group) => group.id === cara)?.tableId).toBe(source.id);
    const swappedSource = swapped.tables.find((table) => table.id === source.id)!;
    const swappedTarget = swapped.tables.find((table) => table.id === target.id)!;
    expect(swappedSource.name).toBe("Friends");
    expect(swappedTarget.name).toBe("Family");
    expect(swappedSource.number).toBe(source.number);
    expect(swappedTarget.number).toBe(target.number);
    expect(swappedSource.maxCapacity).toBe(source.maxCapacity);
    expect(swappedSource.x).toBe(source.x);
    useStore.setState({ doc: named, past: [], future: [], ui: initialUi() });
    useStore.getState().commit((current) => swapTableGuests(current, source.id, target.id));
    useStore.getState().undo();
    expect(useStore.getState().doc.groups.find((group) => group.id === smiths)?.tableId).toBe(source.id);
    expect(useStore.getState().doc.tables.find((table) => table.id === source.id)?.name).toBe("Family");
  });

  it("still seats a group past the max and reports the summary", () => {
    let doc = createVenueProject("over-test");
    const source = doc.tables.find((item) => item.number === 3)!;
    const target = doc.tables.find((item) => item.number === 4)!;
    doc = setTableCapacity(doc, target.id, { minCapacity: 1, maxCapacity: 1 });
    doc = addGuest(doc, { full: "Ann Smith" });
    const smiths = doc.groups[0].id;
    doc = addGuest(doc, { full: "Bob Smith", groupId: smiths });
    doc = assignGroupTable(doc, smiths, source.id);
    doc = addGuest(doc, { full: "Dee Ng" });
    const dee = doc.groups.find((group) => group.memberIds.length === 1)!.id;
    doc = assignGroupTable(doc, dee, target.id);
    doc = addGuest(doc, { full: "Evan Cho" });
    expect(moveImpact(doc, source.id, target.id)).toMatchObject({
      sourceGuests: 2,
      targetGuests: 1,
      targetMax: 1,
      combined: 3,
      over: true,
      targetOccupied: true,
    });
    const moved = moveTableGuests(doc, source.id, target.id);
    expect(moved.tables.find((item) => item.id === target.id)?.guestIds).toHaveLength(3);
    expect(moved.tables.find((item) => item.id === source.id)?.guestIds).toEqual([]);
    expect(seatingSummary(moved)).toMatchObject({ guests: 4, seated: 3, unassigned: 1, overCapacity: 1 });
  });
});
