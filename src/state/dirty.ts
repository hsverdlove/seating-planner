import type { ProjectDocument } from "../model/types";

let baseline = "";

function snapshot(doc: ProjectDocument): string {
  const { updatedAt: _updatedAt, ...rest } = doc;
  return JSON.stringify(rest);
}

/** Remember this document as saved. Later edits compare against it. */
export function markClean(doc: ProjectDocument) {
  baseline = snapshot(doc);
}

export function isDirty(doc: ProjectDocument): boolean {
  return snapshot(doc) !== baseline;
}
