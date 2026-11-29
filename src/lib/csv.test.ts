import { describe, expect, it } from "vitest";
import { parseGuestCsv } from "./csv";

const tables = [0, 1, 2, 3, 4, 5, 8, 12, 14, 18];

describe("parseGuestCsv", () => {
  it("makes one group per row from a name column", () => {
    const preview = parseGuestCsv("name,tags,table\nRachael Sverdlove,bride,0\nBrooks Hale,,\n", tables);
    expect(preview.style).toBe("name");
    expect(preview.groups).toHaveLength(2);
    expect(preview.groups[0].members.map((member) => member.full)).toEqual(["Rachael Sverdlove"]);
    expect(preview.groups[0].tags).toEqual(["bride"]);
    expect(preview.groups[0].tableNumber).toBe(0);
    expect(preview.groups[0].tableMissing).toBe(false);
    expect(preview.groups[1].tableNumber).toBeNull();
  });

  it("groups name1 through name6 on one row and accepts a subset of those columns", () => {
    const preview = parseGuestCsv(
      "Name1,Name2,tags,Table\nJohn Smith,Mary Smith,\"bride cousins\",5\nAlice Chen,Bob Patel,french friends,8\n",
      tables,
    );
    expect(preview.style).toBe("nameN");
    expect(preview.groups[0].members.map((member) => member.full)).toEqual(["John Smith", "Mary Smith"]);
    expect(preview.groups[0].tags).toEqual(["bride cousins"]);
    expect(preview.groups[0].tableNumber).toBe(5);
    expect(preview.groups[1].members).toHaveLength(2);
    expect(preview.unknownColumns).toEqual([]);
  });

  it("keeps name3 through name6 with name1", () => {
    const preview = parseGuestCsv("name1,name2,name3,name4,name5,name6\nA,B,C,D,E,F\n", []);
    expect(preview.groups[0].members.map((member) => member.full)).toEqual(["A", "B", "C", "D", "E", "F"]);
  });

  it("keeps two guests who share a name, including twice in one household", () => {
    const preview = parseGuestCsv("name1,name2,table\nJohn Smith,Mary Smith,5\nJohn Smith,John Smith,9\n", tables);
    expect(preview.groups).toHaveLength(2);
    expect(preview.groups[0].members.map((member) => member.full)).toEqual(["John Smith", "Mary Smith"]);
    expect(preview.groups[0].tableNumber).toBe(5);
    expect(preview.groups[1].members.map((member) => member.full)).toEqual(["John Smith", "John Smith"]);
    expect(preview.groups[1].tableNumber).toBe(9);
    expect(preview.warnings).toEqual([]);
  });

  it("flags a table number that is not on the plan and reports unknown columns", () => {
    const preview = parseGuestCsv("name1,name2,tags,table,meal\nPriya Shah,Dev Shah,college,21,vegetarian\n", tables);
    expect(preview.groups[0].tableNumber).toBe(21);
    expect(preview.groups[0].tableMissing).toBe(true);
    expect(preview.unknownColumns).toEqual(["meal"]);
  });

  it("warns on a table value that is not a whole number and leaves it unassigned", () => {
    const preview = parseGuestCsv("name,table\nAda Lovelace,five\n", tables);
    expect(preview.groups[0].tableNumber).toBeNull();
    expect(preview.warnings.some((warning) => warning.includes("five"))).toBe(true);
  });

  it("splits a suffixed name inside a household", () => {
    const preview = parseGuestCsv("name1,name2\nJohn Smith Jr.,Jane Smith\n", []);
    expect(preview.groups[0].members[0]).toMatchObject({ first: "John", last: "Smith Jr." });
  });
});
