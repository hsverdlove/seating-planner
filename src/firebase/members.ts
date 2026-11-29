/** Store both the typed address and its lowercase form so a Google token matches either. */
export function memberEmails(ownerEmail: string, extras: string[]): string[] {
  const found = new Set<string>();
  for (const raw of [ownerEmail, ...extras]) {
    const email = raw.trim();
    if (!email || !email.includes("@")) continue;
    found.add(email);
    found.add(email.toLowerCase());
  }
  return [...found];
}

export function emailKey(email: string): string {
  return email.trim().toLowerCase();
}
