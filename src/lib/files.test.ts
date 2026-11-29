import { describe, expect, it } from "vitest";
import { filenameFromPrompt, suggestedProjectFilename } from "./files";

describe("save file names", () => {
  it("suggests a json name without saving on its own", () => {
    expect(suggestedProjectFilename("Venue plan")).toBe("Venue-plan.json");
    expect(suggestedProjectFilename("  ")).toBe("seating.json");
    expect(suggestedProjectFilename("already.json")).toBe("already.json");
  });

  it("uses the name the user typed, and cancels on a blank prompt", () => {
    expect(filenameFromPrompt(null)).toBeNull();
    expect(filenameFromPrompt("   ")).toBeNull();
    expect(filenameFromPrompt("wedding")).toBe("wedding.json");
    expect(filenameFromPrompt("Wedding Plan.json")).toBe("Wedding Plan.json");
    expect(filenameFromPrompt("groups", ".csv")).toBe("groups.csv");
    expect(filenameFromPrompt("guests.csv", ".csv")).toBe("guests.csv");
  });
});
