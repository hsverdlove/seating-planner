import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const projectId = "demo-seating";
let env: RulesTestEnvironment;

const plan = { id: "plan-1", name: "Venue plan", schemaVersion: 1 };

function record(owner: string, members: string[], name = "Venue plan") {
  return {
    ownerEmail: owner,
    memberEmails: members,
    name,
    updatedAt: "2026-01-01T00:00:00.000Z",
    schemaVersion: 1,
    project: { ...plan, name },
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe("firestore project rules", () => {
  it("rejects signed-out reads and writes", async () => {
    const stranger = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(stranger, "projects/plan-1")));
    await assertFails(setDoc(doc(stranger, "projects/plan-1"), record("owner@example.com", ["owner@example.com"])));
  });

  it("lets an owner create a project and a verified member read it", async () => {
    const owner = env.authenticatedContext("owner", { email: "owner@example.com", email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(owner, "projects/plan-1"), record("owner@example.com", ["owner@example.com", "guest@example.com"])));
    const guest = env.authenticatedContext("guest", { email: "guest@example.com", email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(guest, "projects/plan-1")));
  });

  it("hides the project from someone who is not on the list, and from an unverified email", async () => {
    const owner = env.authenticatedContext("owner", { email: "owner@example.com", email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(owner, "projects/plan-1"), record("owner@example.com", ["owner@example.com"])));
    const outsider = env.authenticatedContext("outsider", { email: "outsider@example.com", email_verified: true }).firestore();
    await assertFails(getDoc(doc(outsider, "projects/plan-1")));
    const unverified = env.authenticatedContext("owner-unverified", { email: "owner@example.com", email_verified: false }).firestore();
    await assertFails(getDoc(doc(unverified, "projects/plan-1")));
  });

  it("lets a member edit the plan but not the allowlist or the owner", async () => {
    const owner = env.authenticatedContext("owner", { email: "owner@example.com", email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(owner, "projects/plan-1"), record("owner@example.com", ["owner@example.com", "guest@example.com"])));
    const guest = env.authenticatedContext("guest", { email: "guest@example.com", email_verified: true }).firestore();
    await assertSucceeds(updateDoc(doc(guest, "projects/plan-1"), { name: "Renamed", project: { ...plan, name: "Renamed" } }));
    await assertFails(updateDoc(doc(guest, "projects/plan-1"), { memberEmails: ["owner@example.com", "guest@example.com", "extra@example.com"] }));
    await assertFails(updateDoc(doc(guest, "projects/plan-1"), { ownerEmail: "guest@example.com" }));
    await assertFails(updateDoc(doc(owner, "projects/plan-1"), { ownerEmail: "guest@example.com", memberEmails: ["guest@example.com"] }));
  });

  it("lets the owner change the allowlist and delete the project", async () => {
    const ownerDb = env.authenticatedContext("owner", { email: "owner@example.com", email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(ownerDb, "projects/plan-1"), record("owner@example.com", ["owner@example.com"])));
    await assertSucceeds(updateDoc(doc(ownerDb, "projects/plan-1"), { memberEmails: ["owner@example.com", "guest@example.com"] }));
    const guest = env.authenticatedContext("guest", { email: "guest@example.com", email_verified: true }).firestore();
    await assertFails(deleteDoc(doc(guest, "projects/plan-1")));
    await assertSucceeds(deleteDoc(doc(ownerDb, "projects/plan-1")));
  });

  it("rejects a project created for someone else", async () => {
    const owner = env.authenticatedContext("owner", { email: "owner@example.com", email_verified: true }).firestore();
    await assertFails(setDoc(doc(owner, "projects/stolen"), record("other@example.com", ["other@example.com", "owner@example.com"])));
  });
});
