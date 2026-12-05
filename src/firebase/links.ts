const KEY = "seating-planner:cloud-ids";

function read(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function isCloudLinked(id: string): boolean {
  return read().includes(id);
}

export function markCloudLinked(id: string): void {
  const ids = read();
  if (!ids.includes(id)) localStorage.setItem(KEY, JSON.stringify([...ids, id]));
}

export function forgetCloudLink(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(read().filter((item) => item !== id)));
}

const HIDDEN_KEY = "seating-planner:cloud-hidden";

function readHidden(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** A member hides a shared plan on this browser. The owner's copy stays. */
export function dismissCloudProject(id: string): void {
  const ids = readHidden();
  if (!ids.includes(id)) localStorage.setItem(HIDDEN_KEY, JSON.stringify([...ids, id]));
  forgetCloudLink(id);
}

export function isCloudDismissed(id: string): boolean {
  return readHidden().includes(id);
}
