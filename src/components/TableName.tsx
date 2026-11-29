import type { TableLabelLayout } from "../lib/tableLabels";

/** Straight horizontal name, one or two lines, kept upright by the caller's counter-rotation. */
export function TableName({ labels }: { labels: TableLabelLayout }) {
  if (labels.nameLines.length === 0) return null;
  return (
    <>
      {labels.nameLines.map((line, index) => (
        <text key={`${line}-${index}`} className="table-name" x={labels.nameX} y={labels.nameLineY[index]} fontSize={labels.nameSize}>
          {line}
        </text>
      ))}
    </>
  );
}
