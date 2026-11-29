import { describe, expect, it } from "vitest";
import { displayName, splitName, type NamedPerson } from "./names";

function person(full: string): NamedPerson {
  return splitName(full);
}

describe("splitName", () => {
  it("keeps Jr., Sr., and roman suffixes with the last name", () => {
    expect(splitName("John Smith Jr.")).toEqual({ full: "John Smith Jr.", first: "John", last: "Smith Jr." });
    expect(splitName("John Smith Jr")).toEqual({ full: "John Smith Jr", first: "John", last: "Smith Jr" });
    expect(splitName("Ann Lee Sr.")).toEqual({ full: "Ann Lee Sr.", first: "Ann", last: "Lee Sr." });
    expect(splitName("Bob Patel III")).toEqual({ full: "Bob Patel III", first: "Bob", last: "Patel III" });
    expect(splitName("Cara Nguyen IV")).toEqual({ full: "Cara Nguyen IV", first: "Cara", last: "Nguyen IV" });
    expect(splitName("John Smith Jr. III")).toEqual({ full: "John Smith Jr. III", first: "John", last: "Smith Jr. III" });
  });

  it("treats a single word as a first name", () => {
    expect(splitName("Madonna")).toEqual({ full: "Madonna", first: "Madonna", last: "" });
  });

  it("uses the last token as the last name when there is no suffix", () => {
    expect(splitName("Mary Ann Smith")).toEqual({ full: "Mary Ann Smith", first: "Mary Ann", last: "Smith" });
    expect(splitName("  Alice   Chen ")).toEqual({ full: "Alice Chen", first: "Alice", last: "Chen" });
  });
});

describe("displayName", () => {
  it("uses the full name for one person", () => {
    expect(displayName([person("Rachael Sverdlove")], null)).toBe("Rachael Sverdlove");
  });

  it("joins two people who share a last name by their first names", () => {
    expect(displayName([person("John Smith"), person("Mary Smith")], null)).toBe("John and Mary Smith");
  });

  it("joins two people with different last names by their full names", () => {
    expect(displayName([person("Alice Chen"), person("Bob Patel")], null)).toBe("Alice Chen and Bob Patel");
  });

  it("uses The Family form when three or more share a last name", () => {
    expect(displayName([person("John Smith"), person("Mary Smith"), person("Emma Smith")], null)).toBe("The Smith Family");
  });

  it("lists mixed last names with commas and a final and, with no comma before and", () => {
    expect(displayName([person("Alice Chen"), person("Bob Patel"), person("Cara Nguyen")], null)).toBe(
      "Alice Chen, Bob Patel and Cara Nguyen",
    );
  });

  it("keeps a manual override when the members change", () => {
    const members = [person("John Smith"), person("Mary Smith")];
    expect(displayName(members, "Head table")).toBe("Head table");
    expect(displayName([...members, person("Emma Smith")], "Head table")).toBe("Head table");
    expect(displayName([...members, person("Emma Smith")], null)).toBe("The Smith Family");
  });

  it("returns an empty override instead of the automatic name", () => {
    expect(displayName([person("Ada Lovelace")], "")).toBe("");
  });

  it("does not treat a blank last name as a shared family name", () => {
    expect(displayName([person("Madonna"), person("Cher")], null)).toBe("Madonna and Cher");
  });
});
