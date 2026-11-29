import type { TableLabelLayout } from "../lib/tableLabels";

/** Straight name, or a left-to-right arc for a round or oval table. The caller keeps this group upright. */
export function TableName({ labels, pathId }: { labels: TableLabelLayout; pathId: string }) {
  if (!labels.nameText) return null;
  if (!labels.nameCurve) {
    return (
      <text className="table-name" x={labels.nameX} y={labels.nameY} fontSize={labels.nameSize}>
        {labels.nameText}
      </text>
    );
  }
  return (
    <>
      <defs>
        <path id={pathId} d={labels.nameCurve.d} fill="none" />
      </defs>
      <text className="table-name table-name-curve" fontSize={labels.nameSize}>
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          {labels.nameText}
        </textPath>
      </text>
    </>
  );
}
