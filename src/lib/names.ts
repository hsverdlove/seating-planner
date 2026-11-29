/** A trailing suffix stays with the last name: "John Smith Jr." → John / Smith Jr. */
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;

export interface ParsedName {
  full: string;
  first: string;
  last: string;
}

export function splitName(input: string): ParsedName {
  const full = input.trim().replace(/\s+/g, " ");
  if (!full) return { full: "", first: "", last: "" };
  const tokens = full.split(" ");
  const suffixes: string[] = [];
  while (tokens.length > 1 && SUFFIX.test(tokens[tokens.length - 1])) {
    suffixes.unshift(tokens.pop() as string);
  }
  if (tokens.length <= 1) {
    const only = tokens[0] ?? "";
    const first = suffixes.length ? `${only} ${suffixes.join(" ")}` : only;
    return { full, first, last: "" };
  }
  const lastToken = tokens.pop() as string;
  const last = suffixes.length ? `${lastToken} ${suffixes.join(" ")}` : lastToken;
  return { full, first: tokens.join(" "), last };
}

export interface NamedPerson {
  first: string;
  last: string;
  full: string;
}

/**
 * Automatic group name, unless `override` is set (including an empty string).
 * While an override is set, membership changes do not affect the returned name.
 */
export function displayName(members: readonly NamedPerson[], override: string | null): string {
  if (override !== null) return override;
  if (members.length === 0) return "";
  if (members.length === 1) return labelOf(members[0]);
  if (members.length === 2) {
    const [a, b] = members;
    if (sharedLast(a, b)) return `${given(a)} and ${given(b)} ${a.last}`;
    return `${labelOf(a)} and ${labelOf(b)}`;
  }
  const last = members[0]?.last ?? "";
  if (last && members.every((person) => sameLast(person.last, last))) return `The ${last} Family`;
  return members
    .map((person) => labelOf(person))
    .reduce((text, name, index, all) => (index === all.length - 1 ? `${text} and ${name}` : index === 0 ? name : `${text}, ${name}`), "");
}

function labelOf(person: NamedPerson): string {
  const full = person.full.trim();
  if (full) return full;
  return `${person.first} ${person.last}`.trim();
}

function given(person: NamedPerson): string {
  return person.first.trim() || labelOf(person);
}

function sharedLast(a: NamedPerson, b: NamedPerson): boolean {
  return Boolean(a.last.trim()) && sameLast(a.last, b.last);
}

function sameLast(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}
