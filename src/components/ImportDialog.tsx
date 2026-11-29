import { useState } from "react";
import { displayName } from "../lib/names";
import type { CsvPreview } from "../lib/csv";
import { applyGuestImport, plannedNumbers } from "../model/guests";
import { useStore } from "../state/store";

export function ImportDialog({ preview, onClose }: { preview: CsvPreview; onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const [createMissing, setCreateMissing] = useState(true);
  const missing = [...new Set(preview.groups.filter((group) => group.tableMissing && group.tableNumber !== null).map((group) => group.tableNumber as number))];
  const existing = doc.tables.map((table) => table.number).filter((number): number is number => number !== null);
  const planned = plannedNumbers(existing, missing);
  const people = preview.groups.reduce((sum, group) => sum + group.members.length, 0);

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <form
        className="modal import-modal"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          useStore.getState().commit((current) => applyGuestImport(current, preview, createMissing && missing.length > 0));
          onClose();
        }}
      >
        <h2>Import guests</h2>
        <p className="muted">
          {preview.groups.length} groups · {people} people
          {preview.style === "name" ? " · one person per row" : " · households from name1"}
        </p>
        {preview.unknownColumns.length > 0 && <p className="muted">Ignored columns: {preview.unknownColumns.join(", ")}</p>}
        {preview.warnings.length > 0 && (
          <ul className="warnings">
            {preview.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
        {missing.length > 0 && (
          <fieldset>
            <legend>Tables not on the plan</legend>
            <ul className="missing-tables">
              {planned.map((item) => (
                <li key={item.requested}>
                  {item.requested === item.number
                    ? `Table ${item.requested} will be added.`
                    : `Table ${item.requested} will be added as table ${item.number}, so the numbers stay sequential.`}
                </li>
              ))}
            </ul>
            <label className="check">
              <input type="radio" name="missing" checked={createMissing} onChange={() => setCreateMissing(true)} />
              Create these tables
            </label>
            <label className="check">
              <input type="radio" name="missing" checked={!createMissing} onChange={() => setCreateMissing(false)} />
              Leave those guests unassigned
            </label>
          </fieldset>
        )}
        <ul className="import-list">
          {preview.groups.map((group, index) => (
            <li key={index}>
              <strong>{displayName(group.members, null) || "Empty group"}</strong>
              <span>
                {group.members.length} · {group.tableNumber === null ? "Unassigned" : `Table ${group.tableNumber}`}
                {group.tableMissing ? " · not on the plan" : ""}
              </span>
              {group.tags.length > 0 && <span className="muted">{group.tags.join(", ")}</span>}
            </li>
          ))}
        </ul>
        <div className="button-row">
          <button type="submit" className="primary" disabled={preview.groups.length === 0}>
            Import
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
