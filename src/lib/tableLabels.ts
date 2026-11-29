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

export interface TableLabelLayout {
  numberText: string;
  numberSize: number;
  numberX: number;
  numberY: number;
  /** Full name, never cut short. */
  nameText: string | null;
  /** One or two straight lines. A long single word stays on one line and may pass the table edge. */
  nameLines: string[];
  nameLineY: number[];
  nameSize: number;
  nameX: number;
  /** Y of the line closest to the number. */
  nameY: number;
  /** True when the name is parked outside the shape, on the side without chairs. */
  nameOutside: boolean;
  countText: string;
  countOver: boolean;
  countSize: number;
  countX: number;
  countY: number;
}

/** Number is a bit under the old 32px target. Name and the seated/total count are one pixel smaller. */
const NUMBER_PX = 26;
const MINOR_PX = 13;
const READABLE_NAME_PX = 11;

/**
 * Number at the table center, count always below it, name in one or two
 * straight lines above it. A short rect parks the name above the shape.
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
  const fitted = fitStack(zoom, innerW, innerH, hasName, hasName, numberText, input);

  const { numberSize, minorSize } = fitted;
  const gap = Math.max(0.1, numberSize * 0.2);
  const countY = numberSize / 2 + gap + minorSize / 2;
  let nameSize = minorSize;
  let nameOutside = false;
  let anchor = -(numberSize / 2 + gap + nameSize / 2);
  if (hasName && fitted.park) {
    nameSize = MINOR_PX / zoom;
    anchor = -(input.height / 2 + nameSize * 0.35 + nameSize / 2);
    nameOutside = true;
  }
  const nameLines = hasName ? wrapTableName(name, innerW, nameSize) : [];
  const lineGap = nameSize * 1.15;
  const nameLineY = nameLines.map((_, index) => anchor - (nameLines.length - 1 - index) * lineGap);
  const nameY = nameLineY[nameLineY.length - 1] ?? 0;

  return {
    numberText,
    numberSize,
    numberX: 0,
    numberY: 0,
    nameText: hasName ? name : null,
    nameLines,
    nameLineY,
    nameSize,
    nameX: 0,
    nameY,
    nameOutside,
    countText,
    countOver,
    countSize: minorSize,
    countX: 0,
    countY,
  };
}

/** At most two lines, broken on spaces. A word longer than the table stays whole. */
export function wrapTableName(name: string, maxWidth: number, fontSize: number): string[] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const widthOf = (text: string) => text.length * CHAR_EM * Math.max(fontSize, 0.01);
  if (words.length === 1 || widthOf(words.join(" ")) <= maxWidth + 1e-6) return [words.join(" ")];
  let count = 1;
  while (count < words.length && widthOf(words.slice(0, count + 1).join(" ")) <= maxWidth + 1e-6) count += 1;
  const second = words.slice(count).join(" ");
  return second ? [words.slice(0, count).join(" "), second] : [words.join(" ")];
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
