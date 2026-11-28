/**
 * Table numbers stay unique, sequential, and gap-free.
 *
 * - `null` is unnumbered and is not part of the sequence.
 * - `0` is optional and unique. It is not part of the 1..K run.
 * - If a table 0 exists, the numbered tables are 0, 1, 2, … with no gaps.
 *   If it does not, the run starts at 1.
 * - Typing a number past the end moves the table to the end instead of opening a hole.
 * - Moving 5 to 2 shifts the tables that were 2, 3, and 4 up by one. Table 0 is left alone.
 * - Moving 2 to 5 shifts 3, 4, and 5 down by one.
 * - Setting a different table to 0 moves the previous table 0 to the end of the
 *   positive run, so zero stays unique and that table stays numbered.
 */

export interface Numbered {
  id: string;
  number: number | null;
}

export function assignTableNumber<T extends Numbered>(
  tables: readonly T[],
  id: string,
  requested: number | null,
): T[] {
  const index = tables.findIndex((table) => table.id === id);
  if (index < 0) return tables as T[];

  const request = requested === null ? null : Math.round(requested);
  if (request !== null && !Number.isFinite(request)) return tables as T[];

  const current = tables[index].number;
  if (request === null && current === null) return tables as T[];
  if (request !== null && request <= 0 && current === 0) return tables as T[];

  const next = tables.map((table) => ({ ...table }));
  const item = next[index];

  const closePositiveGap = (removed: number) => {
    for (const table of next) {
      if (table.number !== null && table.number > removed) table.number -= 1;
    }
  };

  if (request === null) {
    if (item.number !== null && item.number >= 1) closePositiveGap(item.number);
    item.number = null;
    return unchanged(tables, next) ? (tables as T[]) : next;
  }

  if (request <= 0) {
    if (item.number !== null && item.number >= 1) closePositiveGap(item.number);
    const previousZero = next.find((table) => table !== item && table.number === 0);
    item.number = 0;
    if (previousZero) {
      const max = next.reduce(
        (hi, table) => (table.number !== null && table.number >= 1 ? Math.max(hi, table.number) : hi),
        0,
      );
      previousZero.number = max + 1;
    }
    return unchanged(tables, next) ? (tables as T[]) : next;
  }

  if (item.number !== null && item.number >= 1) closePositiveGap(item.number);
  item.number = null;

  const positiveCount = next.filter((table) => table.number !== null && table.number >= 1).length;
  const dest = Math.min(Math.max(1, request), positiveCount + 1);
  for (const table of next) {
    if (table.number !== null && table.number >= dest) table.number += 1;
  }
  item.number = dest;
  return unchanged(tables, next) ? (tables as T[]) : next;
}

function unchanged<T extends Numbered>(original: readonly T[], draft: readonly T[]): boolean {
  for (let i = 0; i < original.length; i += 1) {
    if (original[i].number !== draft[i].number) return false;
  }
  return true;
}

/** Positive numbers are exactly 1..K, and there is at most one zero. */
export function numberingProblems(tables: readonly Numbered[]): string[] {
  const problems: string[] = [];
  const zeros = tables.filter((table) => table.number === 0);
  if (zeros.length > 1) problems.push("more than one table 0");
  const positives = tables
    .map((table) => table.number)
    .filter((n): n is number => n !== null && n >= 1)
    .sort((a, b) => a - b);
  for (let i = 0; i < positives.length; i += 1) {
    if (positives[i] !== i + 1) {
      problems.push(`expected ${i + 1} but found ${positives[i]}`);
      break;
    }
  }
  const negatives = tables.filter((table) => table.number !== null && table.number < 0);
  if (negatives.length) problems.push("negative number");
  return problems;
}
