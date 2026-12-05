import { describe, expect, it } from "vitest";
import { createBlankProject } from "../model/template";
import { isTrashed, planMenuAction, planToOpenAfterTrash, withTrashed, withoutTrash } from "./trash";

describe("trash", () => {
  it("opens the newest plan that is not the one just trashed", () => {
    const plans = [
      { id: "old", updatedAt: "2020-01-01T00:00:00.000Z" },
      { id: "open", updatedAt: "2024-01-01T00:00:00.000Z" },
      { id: "newer", updatedAt: "2024-06-01T00:00:00.000Z" },
      { id: "gone", updatedAt: "2025-01-01T00:00:00.000Z", trashedAt: "2025-02-01T00:00:00.000Z" },
    ];
    expect(planToOpenAfterTrash("open", plans)).toBe("newer");
    expect(planToOpenAfterTrash("newer", plans)).toBe("open");
    expect(planToOpenAfterTrash("only", [{ id: "only", updatedAt: "2024-01-01T00:00:00.000Z" }])).toBeNull();
  });

  it("marks and clears a plan without dropping its id", () => {
    const doc = createBlankProject("keep");
    const trashed = withTrashed(doc, "2024-01-01T00:00:00.000Z");
    expect(isTrashed(trashed)).toBe(true);
    expect(trashed.id).toBe("keep");
    expect(trashed.updatedAt).toBe("2024-01-01T00:00:00.000Z");
    const restored = withoutTrash(trashed, "2024-02-01T00:00:00.000Z");
    expect(isTrashed(restored)).toBe(false);
    expect(restored.trashedAt).toBeUndefined();
    expect(restored.id).toBe("keep");
  });

  it("lets only the owner trash a shared plan", () => {
    expect(planMenuAction({ cloudLinked: false, ownerEmail: "a@b.com", userEmail: "c@d.com" })).toBe("trash");
    expect(planMenuAction({ cloudLinked: true, ownerEmail: "Owner@B.com", userEmail: "owner@b.com" })).toBe("trash");
    expect(planMenuAction({ cloudLinked: true, ownerEmail: "owner@b.com", userEmail: "guest@b.com" })).toBe("remove");
    expect(planMenuAction({ cloudLinked: true, ownerEmail: null, userEmail: "guest@b.com" })).toBe("remove");
  });
});
