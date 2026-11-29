import { stageSize } from "../model/measure";
import type { ProjectDocument, TableItem, VenueElement } from "../model/types";
import { useStore } from "../state/store";
import { escortList, planFontFt, planNameLines, planViewBox, rosterByTable } from "../lib/print";
import { tableLabelLayout } from "../lib/tableLabels";
import { TableName } from "./TableName";

/** Hidden on screen. The browser print dialog (Save as PDF) shows these pages. */
export function PrintView() {
  const doc = useStore((state) => state.doc);
  const roster = rosterByTable(doc);
  const escort = escortList(doc);
  return (
    <div className="print-root">
      <section className="print-plan">
        <h1>{doc.name}</h1>
        <PlanSheet doc={doc} />
      </section>
      <section className="print-lists">
        <h1>Guests by table</h1>
        {roster.length === 0 && <p>No guests yet.</p>}
        {roster.map((table) => (
          <div className="print-table" key={table.heading}>
            <h2>{table.heading}</h2>
            <ul>
              {table.people.map((name, index) => (
                <li key={`${table.heading}-${index}`}>{name}</li>
              ))}
            </ul>
          </div>
        ))}
        <h1>Alphabetical</h1>
        <ul className="escort">
          {escort.map((card, index) => (
            <li key={`${index}-${card.table}`}>
              <span>{card.name}</span>
              <span>{card.table}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PlanSheet({ doc }: { doc: ProjectDocument }) {
  const box = planViewBox(doc).split(" ").map(Number);
  const font = planFontFt(box[2] ?? 80);
  const points = doc.boundary.map((point) => `${point.x},${point.y}`).join(" ");
  return (
    <svg viewBox={planViewBox(doc)} role="img" aria-label="Floor plan">
      <polygon points={points} fill="#f7f1e8" stroke="#241c18" strokeWidth={0.35} />
      {doc.elements.map((element) => (
        <PrintElement key={element.id} element={element} />
      ))}
      {doc.tables.map((table) => (
        <PrintTable key={table.id} doc={doc} table={table} font={font} />
      ))}
    </svg>
  );
}

function PrintTable({ doc, table, font }: { doc: ProjectDocument; table: TableItem; font: number }) {
  const labels = tableLabelLayout({
    shape: table.shape,
    width: table.width,
    height: table.height,
    name: table.name,
    number: table.number,
    oneSided: table.oneSided,
    seated: table.guestIds.length,
    maxCapacity: table.maxCapacity,
    zoom: 16,
  });
  const guestNames = table.guestIds
    .map((id) => doc.people.find((person) => person.id === id)?.full)
    .filter((name): name is string => Boolean(name));
  const guestSize = Math.min(font * 0.62, labels.countSize);
  const usedBelow = labels.countY + labels.countSize / 2;
  const room = table.height / 2 - 0.35 - usedBelow;
  const guestLines = room > guestSize ? planNameLines(guestNames, Math.max(1, Math.floor(room / (guestSize * 1.15)))) : [];
  return (
    <g transform={`translate(${table.x} ${table.y}) rotate(${table.rotation})`}>
      {table.shape === "round" && <circle r={table.width / 2} fill="white" stroke="#241c18" strokeWidth={0.18} />}
      {table.shape === "oval" && <ellipse rx={table.width / 2} ry={table.height / 2} fill="white" stroke="#241c18" strokeWidth={0.18} />}
      {table.shape === "rect" && (
        <rect x={-table.width / 2} y={-table.height / 2} width={table.width} height={table.height} rx={0.15} fill="white" stroke="#241c18" strokeWidth={0.18} />
      )}
      <g transform={`rotate(${-table.rotation})`}>
        <TableName labels={labels} pathId={`print-table-name-${table.id}`} />
        {labels.numberText && (
          <text className="table-number" x={labels.numberX} y={labels.numberY} fontSize={labels.numberSize}>
            {labels.numberText}
          </text>
        )}
        <text className={labels.countOver ? "table-count over" : "table-count"} x={labels.countX} y={labels.countY} fontSize={labels.countSize}>
          {labels.countText}
        </text>
        {guestLines.map((line, index) => (
          <text
            key={`${line}-${index}`}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={guestSize}
            y={usedBelow + guestSize * 0.7 + index * guestSize * 1.15}
          >
            {fitLabel(line, table.width * 0.85, guestSize)}
          </text>
        ))}
      </g>
    </g>
  );
}

function fitLabel(name: string, widthFt: number, fontFt: number): string {
  const maxChars = Math.max(8, Math.floor(widthFt / (fontFt * 0.55)));
  return name.length <= maxChars ? name : `${name.slice(0, maxChars - 1)}…`;
}

function PrintElement({ element }: { element: VenueElement }) {
  if (element.kind === "wall") {
    return <line x1={element.x1} y1={element.y1} x2={element.x2} y2={element.y2} stroke="#241c18" strokeWidth={0.25} />;
  }
  if (element.kind === "danceFloor") {
    return element.shape === "circle" ? (
      <circle cx={element.x} cy={element.y} r={element.width / 2} fill="#e7f0e4" stroke="#8aa884" strokeWidth={0.15} />
    ) : (
      <rect x={element.x - element.width / 2} y={element.y - element.height / 2} width={element.width} height={element.height} fill="#e7f0e4" stroke="#8aa884" strokeWidth={0.15} />
    );
  }
  if (element.kind === "stage") {
    const size = stageSize(element);
    return (
      <g>
        <rect x={element.x - size.width / 2} y={element.y - size.height / 2} width={size.width} height={size.height} fill="#241c18" />
        <text x={element.x} y={element.y} textAnchor="middle" fill="white" fontSize={1.2}>
          Stage
        </text>
      </g>
    );
  }
  if (element.kind === "bar") {
    return (
      <g>
        <rect x={element.x - element.width / 2} y={element.y - element.height / 2} width={element.width} height={element.height} fill="#c4a574" stroke="#241c18" strokeWidth={0.12} />
        <text x={element.x} y={element.y} textAnchor="middle" fontSize={0.9}>
          {element.label}
        </text>
      </g>
    );
  }
  if (element.kind === "pillar") {
    return element.shape === "round" ? (
      <circle cx={element.x} cy={element.y} r={element.size / 2} fill="#d9d3cb" stroke="#241c18" strokeWidth={0.08} />
    ) : (
      <rect x={element.x - element.size / 2} y={element.y - element.size / 2} width={element.size} height={element.size} fill="#d9d3cb" stroke="#241c18" strokeWidth={0.08} />
    );
  }
  if (element.kind === "label") {
    return (
      <text x={element.x} y={element.y} textAnchor="middle" fontSize={element.fontSize}>
        {element.text}
      </text>
    );
  }
  return null;
}
