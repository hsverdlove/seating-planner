/** Suggested download name. The user still confirms it in the save dialog. */
export function suggestedProjectFilename(name: string): string {
  const safe = name.trim().replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "seating";
  return safe.toLowerCase().endsWith(".json") ? safe : `${safe}.json`;
}

/** Blank input cancels. Anything else is a .json file name. */
export function filenameFromPrompt(input: string | null): string | null {
  if (input === null) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  return trimmed.toLowerCase().endsWith(".json") ? trimmed : `${trimmed}.json`;
}
