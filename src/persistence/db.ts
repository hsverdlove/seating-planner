import { filenameFromPrompt, suggestedProjectFilename } from "../lib/files";
import type { ProjectDocument } from "../model/types";
import { parseProject } from "../model/parse";
import { markClean } from "../state/dirty";
import { isTrashed, planToOpenAfterTrash } from "./trash";

const DB_NAME = "seating-planner";
const STORE = "projects";
export const LAST_PROJECT_KEY = "seating-planner:last-id";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveProject(doc: ProjectDocument): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadProject(id: string): Promise<ProjectDocument | null> {
  const db = await openDb();
  const value = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return parseProject(value);
}

async function readStoredProjects(): Promise<ProjectDocument[]> {
  const db = await openDb();
  const values = await new Promise<unknown[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return values.map((value) => parseProject(value)).filter((doc): doc is ProjectDocument => doc !== null);
}

function byRecent(a: { updatedAt: string }, b: { updatedAt: string }): number {
  return a.updatedAt < b.updatedAt ? 1 : -1;
}

export async function listProjects(): Promise<Pick<ProjectDocument, "id" | "name" | "updatedAt">[]> {
  return (await readStoredProjects())
    .filter((doc) => !isTrashed(doc))
    .map((doc) => ({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt }))
    .sort(byRecent);
}

export async function listTrashedProjects(): Promise<Pick<ProjectDocument, "id" | "name" | "updatedAt" | "trashedAt">[]> {
  return (await readStoredProjects())
    .filter((doc) => isTrashed(doc))
    .map((doc) => ({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, trashedAt: doc.trashedAt }))
    .sort(byRecent);
}

/** Newest plan that is still live, other than the one that was just trashed. */
export async function projectToOpenAfterTrash(closedId: string): Promise<ProjectDocument | null> {
  const nextId = planToOpenAfterTrash(closedId, await listProjects());
  if (!nextId) return null;
  const next = await loadProject(nextId);
  return next && !isTrashed(next) ? next : null;
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function emptyLocalTrash(): Promise<void> {
  const trashed = (await readStoredProjects()).filter((doc) => isTrashed(doc));
  if (trashed.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const doc of trashed) store.delete(doc.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function downloadNamedFile(filename: string, contents: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

type SavePicker = (options: {
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }>;

export interface SaveKind {
  description: string;
  mime: string;
  extension: string;
}

/** Ask for a filename. Uses the system save dialog when the browser has one. */
export async function saveTextFile(
  contents: string,
  suggestedName: string,
  kind: SaveKind,
  askFilename: (suggested: string) => Promise<string | null> = async () => null,
): Promise<boolean> {
  const picker = (window as Window & { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({
        suggestedName,
        types: [{ description: kind.description, accept: { [kind.mime]: [kind.extension] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(contents);
      await writable.close();
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
    }
  }
  const filename = filenameFromPrompt(await askFilename(suggestedName), kind.extension);
  if (!filename) return false;
  downloadNamedFile(filename, contents, kind.mime);
  return true;
}

/** Ask for a filename. Uses the system save dialog when the browser has one. */
export async function saveProjectFile(
  doc: ProjectDocument,
  askFilename: (suggested: string) => Promise<string | null> = async () => null,
): Promise<void> {
  const saved = await saveTextFile(JSON.stringify(doc, null, 2), suggestedProjectFilename(doc.name), {
    description: "Seating plan",
    mime: "application/json",
    extension: ".json",
  }, askFilename);
  if (saved) markClean(doc);
}

export function readJsonFile(file: File): Promise<unknown> {
  return file.text().then((text) => JSON.parse(text) as unknown);
}

export function readImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const image = new Image();
      image.onload = () => resolve({ dataUrl, width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("Could not read that image."));
      image.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
