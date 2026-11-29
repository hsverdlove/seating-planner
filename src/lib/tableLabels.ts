import type { TableShape } from "../model/types";

/** Average advance of a character in this UI font, as a fraction of the font size. */
const CHAR_EM = 0.56;

export interface TableLabelInput {
  shape: TableShape;
  width: number;
  height: number;
  name: string;
  number: number | null;
  /** Chairs sit on local +y, so a label can sit above the shape. */
  oneSided: boolean;
  seated: number;
  maxCapacity: number;
  /** Screen pixels per foot. Print passes a stand-in so type stays a similar fraction of the table. */
  zoom: number;
}

/** Left-to-right arc over the top of a round or oval table, in table-center feet. */
export interface NameCurve {
  d: string;
  apexY: number;
  startX: number;
  endX: number;
  startY: number;
}

export interface TableLabelLayout {
  numberText: string;
  numberSize: number;
  numberX: number;
  numberY: number;
  nameText: string | null;
  nameSize: number;
  nameX: number;
  nameY: number;
  /** True when the name is parked outside the shape, on the side without chairs. */
  nameOutside: boolean;
  /** Set for round and oval names that fit an arc. Otherwise the name is a straight line. */
  nameCurve: NameCurve | null;
  countText: string;
  countOver: boolean;
  countSize: number;
  countX: number;
  countY: number;
}

/** Number is a bit under the old 32px target. Name and the seated/total count are smaller. */
const NUMBER_PX = 26;
const MINOR_PX = 14;
const READABLE_NAME_PX = 11;
/** Almost the whole circle. Only a name that still will not fit falls back to a straight line. */
const MAX_SPAN = (300 * Math.PI) / 180;
const MIN_SPAN = 1.05;

/**
 * Number at the table center. The count is always below it. A round or oval
 * name follows an arc above the center; a rect name stays straight, and a
 * short rect parks that line above the shape.
 */
export function tableLabelLayout(input: TableLabelInput): TableLabelLayout {
  const zoom = Math.max(input.zoom, 0.25);
  const pad = 0.4;
  const innerW = Math.max(0.8, input.width - pad * 2);
  const innerH = Math.max(0.8, input.height - pad * 2);
  const name = input.name.trim();
  const hasName = name.length > 0;
  const numberText = input.number === null ? "" : String(input.number);
  const total = Math.max(input.maxCapacity, input.seated);
  const countText = `${input.seated}/${total}`;
  const countOver = input.seated > input.maxCapacity;
  const curvedShape = hasName && (input.shape === "round" || input.shape === "oval");

  let fitted = fitStack(zoom, innerW, innerH, hasName, hasName && !curvedShape, numberText, input);
  let nameCurve: NameCurve | null = null;
  let curvedSize = fitted.minorSize;
  if (curvedShape) {
    const preferred = fitted.minorSize;
    const smaller = Math.max(READABLE_NAME_PX / zoom, preferred * 0.82);
    for (const size of smaller < preferred - 0.01 ? [preferred, smaller] : [preferred]) {
      const curve = buildNameCurve(input.width, input.height, name, size);
      if (curve) {
        nameCurve = curve;
        curvedSize = size;
        break;
      }
    }
    if (!nameCurve) fitted = fitStack(zoom, innerW, innerH, hasName, true, numberText, input);
  }

  const { numberSize, minorSize } = fitted;
  const gap = Math.max(0.1, numberSize * 0.2);
  const countY = numberSize / 2 + gap + minorSize / 2;
  let nameSize = nameCurve ? curvedSize : minorSize;
  let nameY = -(numberSize / 2 + gap + nameSize / 2);
  let nameOutside = false;
  if (hasName && fitted.park) {
    nameSize = MINOR_PX / zoom;
    nameY = -(input.height / 2 + nameSize * 0.8);
    nameOutside = true;
    nameCurve = null;
  } else if (nameCurve) {
    nameY = nameCurve.apexY;
  }

  return {
    numberText,
    numberSize,
    numberX: 0,
    numberY: 0,
    nameText: hasName ? name : null,
    nameSize,
    nameX: 0,
    nameY,
    nameOutside,
    nameCurve: nameOutside ? null : nameCurve,
    countText,
    countOver,
    countSize: minorSize,
    countX: 0,
    countY,
  };
}

function fitStack(
  zoom: number,
  innerW: number,
  innerH: number,
  hasName: boolean,
  nameInStack: boolean,
  numberText: string,
  input: TableLabelInput,
) {
  const gapFor = (numberSize: number) => Math.max(0.1, numberSize * 0.2);
  const stackHeight = (numberSize: number, minorSize: number, nameInside: boolean) =>
    numberSize + (nameInside && hasName ? gapFor(numberSize) + minorSize : 0) + gapFor(numberSize) + minorSize;

  let numberSize = NUMBER_PX / zoom;
  let minorSize = MINOR_PX / zoom;
  const fitScale = (nameInside: boolean) => {
    const heightScale = innerH / stackHeight(numberSize, minorSize, nameInside);
    const widthScale = innerW / (numberSize * CHAR_EM * Math.max(1, numberText.length));
    return Math.min(1, heightScale, widthScale);
  };

  let nameInside = nameInStack && hasName;
  let scale = fitScale(nameInside);
  numberSize *= scale;
  minorSize *= scale;
  let park = false;
  if (hasName && nameInside && minorSize * zoom < READABLE_NAME_PX && (input.oneSided || input.height <= input.width * 0.55)) {
    park = true;
    nameInside = false;
    numberSize = NUMBER_PX / zoom;
    minorSize = MINOR_PX / zoom;
    scale = fitScale(false);
    numberSize *= scale;
    minorSize *= scale;
  }
  return { numberSize, minorSize, park };
}

function buildNameCurve(width: number, height: number, name: string, nameSize: number): NameCurve | null {
  // Sit just outside the rim. A true circle (equal radii) is drawn with cubics:
  // Chrome lays textPath on an SVG arc with rx == ry along the straight chord.
  const rx = width / 2 + 0.1;
  const ry = height / 2 + 0.1;
  if (rx < nameSize * 0.45 || ry < nameSize * 0.45) return null;
  const textW = Math.max(1, name.length) * CHAR_EM * nameSize;
  const minHalf = MIN_SPAN / 2;
  const maxHalf = MAX_SPAN / 2;
  if (arcLength(rx, ry, maxHalf) < textW) return null;
  let half = minHalf;
  if (arcLength(rx, ry, minHalf) < textW * 1.08) {
    let lo = minHalf;
    let hi = maxHalf;
    for (let step = 0; step < 18; step += 1) {
      const mid = (lo + hi) / 2;
      if (arcLength(rx, ry, mid) < textW * 1.08) lo = mid;
      else hi = mid;
    }
    half = hi;
  }
  const start = arcPoint(rx, ry, -half);
  const end = arcPoint(rx, ry, half);
  return { d: curvePath(rx, ry, half), apexY: -ry, startX: start.x, endX: end.x, startY: start.y };
}

/** Cubic approximation so a circular arc is a real curve, not an `A` command Chrome flattens. */
function curvePath(rx: number, ry: number, half: number): string {
  const segments = Math.max(2, Math.ceil((2 * half) / (Math.PI / 2)));
  const delta = (2 * half) / segments;
  let d = "";
  for (let i = 0; i < segments; i += 1) {
    const a0 = -half + i * delta;
    const a1 = a0 + delta;
    const p0 = arcPoint(rx, ry, a0);
    const p1 = arcPoint(rx, ry, a1);
    const k = (4 / 3) * Math.tan(delta / 4);
    const c1x = p0.x + k * rx * Math.cos(a0);
    const c1y = p0.y + k * ry * Math.sin(a0);
    const c2x = p1.x - k * rx * Math.cos(a1);
    const c2y = p1.y - k * ry * Math.sin(a1);
    if (i === 0) d += `M ${n(p0.x)} ${n(p0.y)}`;
    d += ` C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p1.x)} ${n(p1.y)}`;
  }
  return d;
}

function arcPoint(rx: number, ry: number, phi: number) {
  return { x: rx * Math.sin(phi), y: -ry * Math.cos(phi) };
}

function arcLength(rx: number, ry: number, half: number): number {
  const steps = 24;
  let length = 0;
  let prev = arcPoint(rx, ry, -half);
  for (let i = 1; i <= steps; i += 1) {
    const next = arcPoint(rx, ry, -half + (2 * half * i) / steps);
    length += Math.hypot(next.x - prev.x, next.y - prev.y);
    prev = next;
  }
  return length;
}

function n(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}
