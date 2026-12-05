import { emailKey } from "../firebase/members";
import type { ProjectDocument } from "../model/types";

export function isTrashed(doc: { trashedAt?: string | null }): boolean {
  return typeof doc.trashedAt === "string" && doc.trashedAt.length > 0;
}

export function withTrashed(doc: ProjectDocument, at = new Date().toISOString()): ProjectDocument {
  return { ...doc, trashedAt: at, updatedAt: at };
}

export function withoutTrash(doc: ProjectDocument, at = new Date().toISOString()): ProjectDocument {
  const next: ProjectDocument = { ...doc, updatedAt: at };
  delete next.trashedAt;
  return next;
}

/** The plan to show after the open one moves to Trash. Null means start a blank room. */
export function planToOpenAfterTrash(
  closedId: string,
  plans: { id: string; updatedAt: string; trashedAt?: string | null }[],
): string | null {
  const open = plans
    .filter((plan) => plan.id !== closedId && !isTrashed(plan))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return open[0]?.id ?? null;
}

/**
 * A shared plan can be trashed only by its owner. A member takes it off their own list.
 * A plan that is not in the cloud is always a local trash.
 */
export function planMenuAction(input: {
  cloudLinked: boolean;
  ownerEmail: string | null;
  userEmail: string | null;
}): "trash" | "remove" {
  if (!input.cloudLinked || !input.userEmail) return "trash";
  if (!input.ownerEmail) return "remove";
  return emailKey(input.ownerEmail) === emailKey(input.userEmail) ? "trash" : "remove";
}
