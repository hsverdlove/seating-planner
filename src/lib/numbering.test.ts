import { describe, expect, it } from "vitest";
import { assignTableNumber, numberingProblems, type Numbered } from "./numbering";

function tables(spec: string): Numbered[] {
  return spec.split(/\s+/).filter(Boolean).map((token) => {
    const id = token[0];
    const raw = token.slice(1);
    return { id, number: raw === "-" ? null : Number(raw) };
  });
}

function format(rows: readonly Numbered[]): string {
  return rows.map((row) => `${row.id}${row.number === null ? "-" : row.number}`).join(" ");
}

function expectNumbers(rows: readonly Numbered[], spec: string) {
  expect(format(rows)).toBe(spec);
  expect(numberingProblems(rows)).toEqual([]);
}

describe("assignTableNumber", () => {
  it("moves 5 to 2 and shifts 2, 3, and 4 up", () => {
    const next = assignTableNumber(tables("A1 B2 C3 D4 E5 F6"), "E", 2);
    expectNumbers(next, "A1 B3 C4 D5 E2 F6");
  });

  it("moves 2 to 5 and shifts 3, 4, and 5 down", () => {
    const next = assignTableNumber(tables("A1 B2 C3 D4 E5 F6"), "B", 5);
    expectNumbers(next, "A1 B5 C2 D3 E4 F6");
  });

  it("leaves table 0 alone when a positive number moves", () => {
    const next = assignTableNumber(tables("A0 B1 C2 D3 E4"), "D", 1);
    expectNumbers(next, "A0 B2 C3 D1 E4");
  });

  it("moves the first positive number to the end", () => {
    const next = assignTableNumber(tables("A1 B2 C3 D4"), "A", 4);
    expectNumbers(next, "A4 B1 C2 D3");
  });

  it("moves the last positive number to the front", () => {
    const next = assignTableNumber(tables("A1 B2 C3 D4"), "D", 1);
    expectNumbers(next, "A2 B3 C4 D1");
  });

  it("places a number past the end at the end instead of opening a hole", () => {
    const next = assignTableNumber(tables("A1 B2 C3"), "A", 99);
    expectNumbers(next, "A3 B1 C2");
  });

  it("appends an unnumbered table when the request is past the end", () => {
    const next = assignTableNumber(tables("A1 B2 C3 U-"), "U", 100);
    expectNumbers(next, "A1 B2 C3 U4");
  });

  it("inserts an unnumbered table into the middle and shifts the rest up", () => {
    const next = assignTableNumber(tables("A1 B2 C3 U-"), "U", 2);
    expectNumbers(next, "A1 B3 C4 U2");
  });

  it("clears a positive number and closes the gap", () => {
    const next = assignTableNumber(tables("A1 B2 C3 D4"), "B", null);
    expectNumbers(next, "A1 B- C2 D3");
  });

  it("clears table 0 without renumbering the positive run", () => {
    const next = assignTableNumber(tables("A0 B1 C2 D3"), "A", null);
    expectNumbers(next, "A- B1 C2 D3");
  });

  it("sets an unnumbered table to 0 when none exists", () => {
    const next = assignTableNumber(tables("A1 B2 U-"), "U", 0);
    expectNumbers(next, "A1 B2 U0");
  });

  it("moves a positive table to 0 and closes its old gap", () => {
    const next = assignTableNumber(tables("A1 B2 C3"), "B", 0);
    expectNumbers(next, "A1 B0 C2");
  });

  it("gives the previous table 0 the next positive number when another table takes 0", () => {
    const next = assignTableNumber(tables("A0 B1 C2"), "C", 0);
    expectNumbers(next, "A2 B1 C0");
  });

  it("brings table 0 into the positive run", () => {
    const next = assignTableNumber(tables("A0 B1 C2"), "A", 2);
    expectNumbers(next, "A2 B1 C3");
  });

  it("clamps a request for table 0 into a positive slot past the end", () => {
    const next = assignTableNumber(tables("A0 B1 C2"), "A", 9);
    expectNumbers(next, "A3 B1 C2");
  });

  it("treats a fractional request as the nearest integer", () => {
    const next = assignTableNumber(tables("A1 B2 C3"), "C", 1.6);
    expectNumbers(next, "A1 B3 C2");
  });

  it("treats a negative request as table 0", () => {
    const next = assignTableNumber(tables("A1 B2"), "B", -4);
    expectNumbers(next, "A1 B0");
  });

  it("is a no-op when the table already has that number", () => {
    const original = tables("A1 B2 C3");
    expect(assignTableNumber(original, "B", 2)).toBe(original);
    expect(assignTableNumber(original, "B", null)).not.toBe(original);
  });

  it("is a no-op for an unknown id", () => {
    const original = tables("A1 B2");
    expect(assignTableNumber(original, "Z", 1)).toBe(original);
  });

  it("keeps extra fields and does not mutate the input", () => {
    const original = [{ id: "A", number: 1, name: "Head" }, { id: "B", number: 2, name: "Kin" }];
    const snapshot = JSON.parse(JSON.stringify(original));
    const next = assignTableNumber(original, "B", 1);
    expect(original).toEqual(snapshot);
    expect(next.map((row) => row.name)).toEqual(["Head", "Kin"]);
    expect(next.map((row) => row.number)).toEqual([2, 1]);
  });

  it("stays gap-free across a sequence of edits", () => {
    let rows = tables("A- B- C- D- E- F-");
    rows = assignTableNumber(rows, "C", 0);
    rows = assignTableNumber(rows, "A", 1);
    rows = assignTableNumber(rows, "F", 2);
    rows = assignTableNumber(rows, "B", 2);
    rows = assignTableNumber(rows, "E", 50);
    rows = assignTableNumber(rows, "A", null);
    expect(numberingProblems(rows)).toEqual([]);
    const positives = rows
      .map((row) => row.number)
      .filter((n): n is number => n !== null && n > 0)
      .sort((a, b) => a - b);
    expect(positives).toEqual([1, 2, 3]);
    expect(rows.filter((row) => row.number === 0)).toHaveLength(1);
  });

  it("supports a single table moving between 0, 1, and unnumbered", () => {
    let rows = tables("A-");
    rows = assignTableNumber(rows, "A", 1);
    expectNumbers(rows, "A1");
    rows = assignTableNumber(rows, "A", 0);
    expectNumbers(rows, "A0");
    rows = assignTableNumber(rows, "A", null);
    expectNumbers(rows, "A-");
  });
});
