import { useRef, useState } from "react";
import {
  addGuest,
  assignGroupTable,
  collectTags,
  deleteGroup,
  deletePerson,
  filterGroups,
  groupDisplayName,
  membersOf,
  mergeGroups,
  movePerson,
  previewGuestCsv,
  setGroupOverride,
  setGroupTags,
  setPersonTags,
  sortGroups,
  splitPeople,
  type GuestSort,
  type TableFilter,
} from "../model/guests";
import type { CsvPreview } from "../lib/csv";
import type { GuestGroup } from "../model/types";
import { useStore } from "../state/store";
import { ImportDialog } from "./ImportDialog";

export function GuestPanel() {
  const doc = useStore((state) => state.doc);
  const openSheet = useStore((state) => state.ui.guestSheetOpen);
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [table, setTable] = useState<TableFilter>("all");
  const [sort, setSort] = useState<GuestSort>("name");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const allTags = collectTags(doc);
  const numbered = doc.tables.filter((item) => item.number !== null).sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const visible = sortGroups(doc, filterGroups(doc, { query, tags, table }), sort);
  const seated = doc.groups.filter((group) => group.tableId).reduce((sum, group) => sum + group.memberIds.length, 0);

  return (
    <aside className={`guests${openSheet ? " visible" : ""}`}>
      <button type="button" className="sheet-handle" onClick={() => useStore.getState().patchUi({ guestSheetOpen: false })}>
        <span>Guests</span>
        <span aria-hidden="true">▾</span>
      </button>
      <div className="guests-body">
        <div className="guests-head">
          <h2>Guests</h2>
          <p className="muted">
            {doc.groups.length} groups · {doc.people.length} people · {seated} seated
          </p>
        </div>
        <div className="button-row">
          <button type="button" className="primary" onClick={() => setAdding((value) => !value)}>
            Add guest
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            Import CSV
          </button>
          <button type="button" disabled={picked.length < 2} onClick={() => merge(picked, () => setPicked([]))}>
            Merge
          </button>
        </div>
        {adding && <AddGuestForm groups={doc.groups} onDone={() => setAdding(false)} />}
        <input
          aria-label="Search guests"
          placeholder="Search names"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="split">
          <label>
            Table
            <select
              aria-label="Filter by table"
              value={String(table)}
              onChange={(event) => {
                const value = event.target.value;
                setTable(value === "all" || value === "unassigned" ? value : Number(value));
              }}
            >
              <option value="all">All tables</option>
              <option value="unassigned">Unassigned</option>
              {numbered.map((item) => (
                <option key={item.id} value={item.number ?? ""}>
                  Table {item.number}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select aria-label="Sort guests" value={sort} onChange={(event) => setSort(event.target.value as GuestSort)}>
              <option value="name">Name</option>
              <option value="count">Size</option>
              <option value="table">Table</option>
            </select>
          </label>
        </div>
        {allTags.length > 0 && (
          <div className="tag-row" aria-label="Filter by tag">
            {allTags.map((tag) => (
              <button
                type="button"
                key={tag}
                className={tags.includes(tag) ? "active" : ""}
                onClick={() => setTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]))}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
        <ul className="guest-list">
          {visible.map((group) => (
            <GroupRow
              key={group.id}
              group={group}
              expanded={expanded === group.id}
              picked={picked.includes(group.id)}
              onToggle={() => setExpanded((current) => (current === group.id ? null : group.id))}
              onPick={(checked) => setPicked((current) => (checked ? [...current, group.id] : current.filter((id) => id !== group.id)))}
            />
          ))}
          {visible.length === 0 && <li className="muted empty">No groups match.</li>}
        </ul>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void file.text().then((csv) => setPreview(previewGuestCsv(useStore.getState().doc, csv)));
          }}
        />
        {preview && <ImportDialog preview={preview} onClose={() => setPreview(null)} />}
      </div>
    </aside>
  );
}

function AddGuestForm({ groups, onDone }: { groups: GuestGroup[]; onDone: () => void }) {
  const [full, setFull] = useState("");
  const [tagText, setTagText] = useState("");
  const [groupId, setGroupId] = useState("");
  return (
    <form
      className="add-guest"
      onSubmit={(event) => {
        event.preventDefault();
        useStore.getState().commit((doc) =>
          addGuest(doc, { full, tags: tagText.split(","), groupId: groupId || null }),
        );
        onDone();
      }}
    >
      <label>
        Full name
        <input value={full} onChange={(event) => setFull(event.target.value)} required placeholder="Mary Ann Smith" />
      </label>
      <label>
        Tags
        <input value={tagText} onChange={(event) => setTagText(event.target.value)} placeholder="bride cousins, family" />
      </label>
      <label>
        Group
        <select value={groupId} onChange={(event) => setGroupId(event.target.value)}>
          <option value="">New group</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {groupDisplayName(useStore.getState().doc, group) || "Empty group"}
            </option>
          ))}
        </select>
      </label>
      <div className="button-row">
        <button type="submit" className="primary">
          Add
        </button>
        <button type="button" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function GroupRow({
  group,
  expanded,
  picked,
  onToggle,
  onPick,
}: {
  group: GuestGroup;
  expanded: boolean;
  picked: boolean;
  onToggle: () => void;
  onPick: (checked: boolean) => void;
}) {
  const doc = useStore((state) => state.doc);
  const name = groupDisplayName(doc, group);
  const table = doc.tables.find((item) => item.id === group.tableId);
  const people = membersOf(doc, group);
  const numbered = doc.tables.filter((item) => item.number !== null).sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  return (
    <li className={expanded ? "open" : ""}>
      <div className="group-line">
        <input type="checkbox" aria-label={`Select ${name || "group"}`} checked={picked} onChange={(event) => onPick(event.target.checked)} />
        <button type="button" className="group-main" onClick={onToggle}>
          <strong>{name || "Empty group"}</strong>
          <span>
            {people.length} · {table ? `Table ${table.number}` : "Unassigned"}
            {group.displayNameOverride !== null ? " · custom name" : ""}
          </span>
        </button>
      </div>
      {group.tags.length > 0 && (
        <div className="tag-row readonly">
          {group.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}
      {expanded && (
        <div className="group-edit">
          <label className="check">
            <input
              type="checkbox"
              checked={group.displayNameOverride !== null}
              onChange={(event) =>
                useStore.getState().commit((current) => setGroupOverride(current, group.id, event.target.checked ? name : null))
              }
            />
            Custom name
          </label>
          {group.displayNameOverride !== null && (
            <input
              aria-label="Custom group name"
              value={group.displayNameOverride}
              onChange={(event) => useStore.getState().commit((current) => setGroupOverride(current, group.id, event.target.value))}
            />
          )}
          <label>
            Group tags
            <input
              aria-label="Group tags"
              value={group.tags.join(", ")}
              onChange={(event) => useStore.getState().commit((current) => setGroupTags(current, group.id, event.target.value.split(",")))}
            />
          </label>
          <label>
            Assigned table
            <select
              aria-label="Assigned table"
              value={group.tableId ?? ""}
              onChange={(event) => useStore.getState().commit((current) => assignGroupTable(current, group.id, event.target.value || null))}
            >
              <option value="">Unassigned</option>
              {numbered.map((item) => (
                <option key={item.id} value={item.id}>
                  Table {item.number}
                  {item.name ? ` · ${item.name}` : ""}
                </option>
              ))}
            </select>
          </label>
          <ul className="member-list">
            {people.map((person) => (
              <li key={person.id}>
                <div>
                  <strong>{person.full}</strong>
                  {person.tags.length > 0 && <span className="muted"> {person.tags.join(", ")}</span>}
                </div>
                <div className="button-row">
                  <button type="button" onClick={() => useStore.getState().commit((current) => splitPeople(current, [person.id]))}>
                    Split out
                  </button>
                  <select
                    aria-label={`Move ${person.full}`}
                    value=""
                    onChange={(event) => {
                      if (event.target.value) useStore.getState().commit((current) => movePerson(current, person.id, event.target.value));
                    }}
                  >
                    <option value="">Move to…</option>
                    {doc.groups
                      .filter((item) => item.id !== group.id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {groupDisplayName(doc, item) || "Empty group"}
                        </option>
                      ))}
                  </select>
                  <button type="button" onClick={() => useStore.getState().commit((current) => deletePerson(current, person.id))}>
                    Delete
                  </button>
                </div>
                <input
                  aria-label={`Tags for ${person.full}`}
                  placeholder="Person tags"
                  value={person.tags.join(", ")}
                  onChange={(event) => useStore.getState().commit((current) => setPersonTags(current, person.id, event.target.value.split(",")))}
                />
              </li>
            ))}
          </ul>
          <button type="button" className="danger" onClick={() => useStore.getState().commit((current) => deleteGroup(current, group.id))}>
            Delete group
          </button>
        </div>
      )}
    </li>
  );
}

function merge(ids: string[], clear: () => void) {
  useStore.getState().commit((doc) => mergeGroups(doc, ids));
  clear();
}
