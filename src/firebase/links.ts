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
