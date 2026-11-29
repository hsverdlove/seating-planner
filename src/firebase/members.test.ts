import { describe, expect, it } from "vitest";
import { emailKey, memberEmails } from "./members";

describe("member emails", () => {
  it("keeps the owner and a lowercase copy of every address", () => {
    expect(memberEmails("Owner@Example.com", ["Guest@Example.com", "owner@example.com"])).toEqual([
      "Owner@Example.com",
      "owner@example.com",
      "Guest@Example.com",
      "guest@example.com",
    ]);
    expect(emailKey(" A@B.C ")).toBe("a@b.c");
  });
});
