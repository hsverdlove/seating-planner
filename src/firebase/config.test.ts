import { describe, expect, it } from "vitest";
import { firebaseConfig, isFirebaseConfigured } from "./config";

describe("firebase config", () => {
  it("stays unconfigured when the Vite variables are absent", () => {
    expect(firebaseConfig()).toBeNull();
    expect(isFirebaseConfigured()).toBe(false);
  });
});
