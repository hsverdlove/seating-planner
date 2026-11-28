import type { TableShape } from "../model/types";

export const INCHES_PER_FOOT = 12;

export function inchesToFeet(inches: number): number {
  return inches / INCHES_PER_FOOT;
}

export function feetToInches(feet: number): number {
  return feet * INCHES_PER_FOOT;
}

export function feetToPx(feet: number, pxPerFoot: number): number {
  return feet * pxPerFoot;
}

export function pxToFeet(px: number, pxPerFoot: number): number {
  if (pxPerFoot === 0) return 0;
  return px / pxPerFoot;
}

/**
 * Default real-world size for a table of this capacity.
 * Rounds: 48 in up to 4 seats, 60 in for 5–8, 72 in for 9–12 (a 10-top is 72 in),
 * then 96 in. Rectangles are banquet tables 30 in deep; length is 4, 6, or 8 ft
 * and grows by 2 ft after 8 seats. Ovals are a stretched round.
 */
export function defaultTableSize(
  shape: TableShape,
  capacity: number,
): { width: number; height: number } {
  const seats = Math.max(1, whole(capacity));
  if (shape === "round") {
    const diameterIn = seats <= 4 ? 48 : seats <= 8 ? 60 : seats <= 12 ? 72 : 96;
    const feet = inchesToFeet(diameterIn);
    return { width: feet, height: feet };
  }
  if (shape === "oval") {
    const round = defaultTableSize("round", seats);
    return { width: round.width * 1.25, height: round.height * 0.8 };
  }
  const length =
    seats <= 4 ? 4 : seats <= 6 ? 6 : seats <= 8 ? 8 : 8 + 2 * Math.ceil((seats - 8) / 2);
  return { width: length, height: inchesToFeet(30) };
}

export function whole(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function formatFeet(feet: number): string {
  const inches = Math.round(feetToInches(feet));
  const rounded = Math.round(feet * 100) / 100;
  return `${rounded} ft (${inches} in)`;
}

/** A scale-bar length in feet whose on-screen size sits near `targetPx`. */
export function niceScaleFeet(pxPerFoot: number, targetPx = 120): number {
  const steps = [1, 2, 5, 10, 15, 20, 25, 50, 100];
  let best = steps[0];
  let bestScore = Infinity;
  for (const feet of steps) {
    const px = feet * pxPerFoot;
    const outside = px < 48 || px > 220 ? 1000 : 0;
    const score = Math.abs(px - targetPx) + outside;
    if (score < bestScore) {
      best = feet;
      bestScore = score;
    }
  }
  return best;
}
