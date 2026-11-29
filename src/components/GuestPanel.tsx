import { useEffect, useRef, useState } from "react";
import { Filter, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import type { CsvPreview } from "../lib/csv";
import {
  addGuest,
  collectTags,
  filterGroups,
  groupDisplayName,
  membersOf,
  previewGuestCsv,
  sortGroups,
  type GuestSort,
} from "../model/guests";
import { useStore } from "../state/store";
import { GroupDialog } from "./GroupDialog";
import { ImportDialog } from "./ImportDialog";
import { Menu } from "./Menu";
import { Modal } from "./Modal";

export function GuestPanel() {
  const doc = useStore((state) => state.doc);
  const ui = useStore((state) => state.ui);
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [sort, setSort] = useState<GuestSort>("name");
  const [direction, setDirection] = useState<1 | -1>(1);
  const selected = ui.selectedGroupId;
  const dragged = useRef(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [hover, setHover] = useState<{ id: string; names: string } | null>(null);
  const allTags = collectTags(doc);
  const visible = sortGroups(doc, filterGroups(doc, { query, tags, table: "all" }), sort);
  if (direction < 0) visible.reverse();
  const editingGroup = doc.groups.find((group) => group.id === editing) ?? null;

  useEffect(() => {
    const onFile = (event: Event) => {
      const file = (event as CustomEvent<File>).detail;
      void file.text().then((csv) => setPreview(previewGuestCsv(useStore.getState().doc, csv)));
    };
    window.addEventListener("seating-import-csv", onFile);
    return () => window.removeEventListener("seating-import-csv", onFile);
  }, []);

  const chooseSort = (next: GuestSort) => {
    if (sort === next) setDirection((value) => (value === 1 ? -1 : 1));
    else {
      setSort(next);
      setDirection(1);
    }
  };

  return (
    <aside className={`guests${ui.guestsCollapsed ? " collapsed" : ""}${ui.guestSheetOpen ? " visible" : ""}`}>
      <button
        type="button"
        className="pane-toggle"
        title={ui.guestsCollapsed ? "Show guests" : "Hide guests"}
        aria-label={ui.guestsCollapsed ? "Show guests" : "Hide guests"}
        onClick={() => useStore.getState().patchUi({ guestsCollapsed: !ui.guestsCollapsed })}
      >
        {ui.guestsCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
      </button>
      <button type="button" className="sheet-handle" onClick={() => useStore.getState().patchUi({ guestSheetOpen: false })}>
        <span>Guests</span>
        <span aria-hidden="true">▾</span>
      </button>
      <div className="guests-body">
        <div className="guest-tools">
          <Menu label={tags.length ? `Filter, ${tags.length} selected` : "Filter"} icon={<Filter size={18} />} persist>
            {allTags.length === 0 && <p className="muted">No tags yet.</p>}
            {allTags.map((tag) => (
              <label key={tag} className="check" onClick={(event) => event.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={tags.includes(tag)}
                  onChange={() => setTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]))}
                />
                {tag}
              </label>
            ))}
            {tags.length > 0 && (
              <button type="button" onClick={() => setTags([])}>
                Clear filter
              </button>
            )}
          </Menu>
          <input aria-label="Search guests" placeholder="Search names" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button type="button" className="icon-button" title="Add guest" aria-label="Add guest" onClick={() => setAdding(true)}>
            <Plus size={18} />
          </button>
        </div>
        <div className="guest-table" role="table">
          <div className="guest-head" role="row">
            <button type="button" title="Sort by name" aria-label="Sort by name" onClick={() => chooseSort("name")}>
              Name {sort === "name" ? (direction > 0 ? "↑" : "↓") : ""}
            </button>
            <button type="button" title="Sort by table" aria-label="Sort by table" onClick={() => chooseSort("table")}>
              Table {sort === "table" ? (direction > 0 ? "↑" : "↓") : ""}
            </button>
          </div>
          {visible.map((group) => {
            const table = doc.tables.find((item) => item.id === group.tableId);
            const name = groupDisplayName(doc, group) || "Empty group";
            const dropping = ui.seatDrag?.kind === "group" && ui.seatDrag.overKind === "group" && ui.seatDrag.overId === group.id;
            return (
              <button
                type="button"
                key={group.id}
                role="row"
                data-group={group.id}
                draggable={false}
                className={["guest-row", selected === group.id ? "selected" : "", ui.armedGroupId === group.id ? "armed" : "", dropping ? "drop" : ""]
                  .filter(Boolean)
                  .join(" ")}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  const startX = event.clientX;
                  const startY = event.clientY;
                  const target = event.currentTarget;
                  target.setPointerCapture(event.pointerId);
                  const move = (pointer: PointerEvent) => {
                    if (pointer.pointerId !== event.pointerId) return;
                    if (Math.hypot(pointer.clientX - startX, pointer.clientY - startY) <= 6) return;
                    dragged.current = true;
                    target.removeEventListener("pointermove", move);
                    useStore.getState().patchUi({
                      seatDrag: { kind: "group", id: group.id, x: pointer.clientX, y: pointer.clientY, overId: null, overKind: null },
                      selectedGroupId: group.id,
                    });
                  };
                  target.addEventListener("pointermove", move);
                  const end = () => {
                    target.removeEventListener("pointermove", move);
                    target.removeEventListener("pointerup", end);
                    target.removeEventListener("pointercancel", end);
                  };
                  target.addEventListener("pointerup", end);
                  target.addEventListener("pointercancel", end);
                }}
                onClick={() => {
                  if (dragged.current) {
                    dragged.current = false;
                    return;
                  }
                  useStore.getState().patchUi({
                    selectedGroupId: group.id,
                    armedGroupId: ui.mode === "assign" ? group.id : null,
                  });
                }}
                onDoubleClick={() => setEditing(group.id)}
                onMouseEnter={() => setHover({ id: group.id, names: membersOf(doc, group).map((person) => person.full).join(", ") || "No guests yet" })}
                onMouseLeave={() => setHover((current) => (current?.id === group.id ? null : current))}
              >
                <span>{name}</span>
                <span>{table && table.number !== null ? table.number : "—"}</span>
              </button>
            );
          })}
          {visible.length === 0 && <p className="muted empty">No groups match.</p>}
        </div>
        {hover && <p className="hover-names">{hover.names}</p>}
        {selected && (
          <button type="button" className="text-action" title="Assign the selected group to a table" onClick={() => useStore.getState().patchUi({ assignPrompt: true })}>
            Assign to table…
          </button>
        )}
      </div>
      {adding && (
        <AddGuest
          onClose={() => setAdding(false)}
          onAdd={(full) => {
            useStore.getState().commit((current) => addGuest(current, { full }));
            setAdding(false);
          }}
        />
      )}
      {editingGroup && <GroupDialog group={editingGroup} onClose={() => setEditing(null)} />}
      {preview && <ImportDialog preview={preview} onClose={() => setPreview(null)} />}
    </aside>
  );
}

function AddGuest({ onClose, onAdd }: { onClose: () => void; onAdd: (full: string) => void }) {
  const [full, setFull] = useState("");
  return (
    <Modal label="New guest" onClose={onClose}>
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (full.trim()) onAdd(full);
        }}
      >
        <h2>New guest</h2>
        <label>
          Full name
          <input value={full} onChange={(event) => setFull(event.target.value)} required autoFocus placeholder="Mary Ann Smith" />
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Add
          </button>
        </div>
      </form>
    </Modal>
  );
}
