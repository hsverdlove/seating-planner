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
  nameText: string | null;
  nameSize: number;
  nameX: number;
  nameY: number;
  /** True when the name is parked outside the shape, on the side without chairs. */
  nameOutside: boolean;
  countText: string | null;
  countSize: number;
  countX: number;
  countY: number;
}

/** Number is a bit under the old 32px target. Name and the seated/max count are smaller. */
const NUMBER_PX = 26;
const MINOR_PX = 14;
const READABLE_NAME_PX = 11;

/**
 * Number at the table center. The name sits above it and the over-capacity
 * count sits below it, inside the shape. A short table parks a long name
 * above the shape, opposite the one-sided chairs.
 */
export function tableLabelLayout(input: TableLabelInput): TableLabelLayout {
  const zoom = Math.max(input.zoom, 0.25);
  const pad = 0.4;
  const innerW = Math.max(0.8, input.width - pad * 2);
  const innerH = Math.max(0.8, input.height - pad * 2);
  const hasName = input.name.trim().length > 0;
  const showCount = input.seated > input.maxCapacity;
  const numberText = input.number === null ? "" : String(input.number);

  const gapFor = (numberSize: number) => Math.max(0.1, numberSize * 0.2);
  const stackHeight = (numberSize: number, minorSize: number, nameInside: boolean) =>
    numberSize +
    (nameInside && hasName ? gapFor(numberSize) + minorSize : 0) +
    (showCount ? gapFor(numberSize) + minorSize : 0);

  let numberSize = NUMBER_PX / zoom;
  let minorSize = MINOR_PX / zoom;
  const fitScale = (nameInside: boolean) => {
    const heightScale = innerH / stackHeight(numberSize, minorSize, nameInside);
    const widthScale = innerW / (numberSize * CHAR_EM * Math.max(1, numberText.length));
    return Math.min(1, heightScale, widthScale);
  };

  let nameInside = hasName;
  let scale = fitScale(true);
  numberSize *= scale;
  minorSize *= scale;
  if (hasName && minorSize * zoom < READABLE_NAME_PX && (input.oneSided || input.height <= input.width * 0.55)) {
    nameInside = false;
    numberSize = NUMBER_PX / zoom;
    minorSize = MINOR_PX / zoom;
    scale = fitScale(false);
    numberSize *= scale;
    minorSize *= scale;
  }

  const gap = gapFor(numberSize);
  const countY = showCount ? numberSize / 2 + gap + minorSize / 2 : 0;
  let nameSize = minorSize;
  let nameY = -(numberSize / 2 + gap + nameSize / 2);
  if (hasName && !nameInside) {
    // Keep a readable size and let a long name run past the shape on one line.
    nameSize = MINOR_PX / zoom;
    nameY = -(input.height / 2 + nameSize * 0.8);
  }

  return {
    numberText,
    numberSize,
    numberX: 0,
    numberY: 0,
    nameText: hasName ? input.name.trim() : null,
    nameSize,
    nameX: 0,
    nameY,
    nameOutside: hasName && !nameInside,
    countText: showCount ? `${input.seated}/${input.maxCapacity}` : null,
    countSize: minorSize,
    countX: 0,
    countY,
  };
}
