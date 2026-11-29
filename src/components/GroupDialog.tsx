import { useState } from "react";
import { Plus, Split, Trash2 } from "lucide-react";
import {
  addGuest,
  assignGroupTable,
  collectTags,
  deleteGroup,
  deletePerson,
  groupDisplayName,
  membersOf,
  mergeGroups,
  renamePerson,
  setGroupOverride,
  setGroupTags,
  setPersonTags,
  splitPeople,
} from "../model/guests";
import type { GuestGroup, Person } from "../model/types";
import { useStore } from "../state/store";

export function GroupDialog({ group, onClose }: { group: GuestGroup; onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const people = membersOf(doc, group);
  const automatic = groupDisplayName({ ...doc, groups: doc.groups.map((item) => (item.id === group.id ? { ...item, displayNameOverride: null } : item)) }, group);
  const custom = group.displayNameOverride !== null;
  const numbered = doc.tables.filter((table) => table.number !== null).sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const [merging, setMerging] = useState(false);
  const [adding, setAdding] = useState("");
  const alone = people.length < 2;

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal group-dialog" role="dialog" aria-label="Group" onMouseDown={(event) => event.stopPropagation()}>
        <div className="name-row">
          <input
            aria-label="Group name"
            readOnly={!custom}
            value={custom ? group.displayNameOverride ?? "" : automatic}
            onChange={(event) => useStore.getState().commit((current) => setGroupOverride(current, group.id, event.target.value))}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={custom}
              onChange={(event) =>
                useStore.getState().commit((current) => setGroupOverride(current, group.id, event.target.checked ? automatic : null))
              }
            />
            Custom
          </label>
        </div>
        <TagEditor
          label="Group tags"
          tags={group.tags}
          onChange={(tags) => useStore.getState().commit((current) => setGroupTags(current, group.id, tags))}
        />
        <label>
          Table
          <select
            aria-label="Assigned table"
            value={group.tableId ?? ""}
            onChange={(event) => useStore.getState().commit((current) => assignGroupTable(current, group.id, event.target.value || null))}
          >
            <option value="">Unassigned</option>
            {numbered.map((table) => (
              <option key={table.id} value={table.id}>
                Table {table.number}
                {table.name ? ` · ${table.name}` : ""}
              </option>
            ))}
          </select>
        </label>
        <ul className="member-list">
          {people.map((person) => (
            <MemberRow key={person.id} person={person} alone={alone} />
          ))}
        </ul>
        <form
          className="inline-add"
          onSubmit={(event) => {
            event.preventDefault();
            if (!adding.trim()) return;
            useStore.getState().commit((current) => addGuest(current, { full: adding, groupId: group.id }));
            setAdding("");
          }}
        >
          <input aria-label="New guest name" placeholder="Add a name" value={adding} onChange={(event) => setAdding(event.target.value)} />
          <button type="submit" className="icon-button" title="Add to group" aria-label="Add to group">
            <Plus size={18} />
          </button>
        </form>
        <div className="dialog-actions">
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (window.confirm(`Delete ${automatic || "this group"} and everyone in it?`)) {
                useStore.getState().commit((current) => deleteGroup(current, group.id));
                onClose();
              }
            }}
          >
            Delete
          </button>
          <button type="button" onClick={() => setMerging((value) => !value)}>
            Merge
          </button>
          <button type="button" className="primary" onClick={onClose}>
            Close
          </button>
        </div>
        {merging && (
          <label>
            Merge another group into this one
            <select
              aria-label="Group to merge"
              defaultValue=""
              onChange={(event) => {
                const other = event.target.value;
                if (!other) return;
                const otherGroup = doc.groups.find((item) => item.id === other);
                const otherName = otherGroup ? groupDisplayName(doc, otherGroup) : "that group";
                if (window.confirm(`Merge ${otherName} into this group?`)) {
                  useStore.getState().commit((current) => mergeGroups(current, [group.id, other]));
                  setMerging(false);
                }
              }}
            >
              <option value="">Choose a group…</option>
              {doc.groups
                .filter((item) => item.id !== group.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {groupDisplayName(doc, item) || "Empty group"}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

function MemberRow({ person, alone }: { person: Person; alone: boolean }) {
  return (
    <li>
      <div className="member-line">
        <input
          aria-label={`Name for ${person.full}`}
          defaultValue={person.full}
          key={person.full}
          onBlur={(event) => {
            if (event.target.value.trim() && event.target.value.trim() !== person.full) {
              useStore.getState().commit((current) => renamePerson(current, person.id, event.target.value));
            }
          }}
        />
        {!alone && (
          <>
            <button
              type="button"
              className="icon-button"
              title="Split into a new group"
              aria-label={`Split ${person.full} into a new group`}
              onClick={() => {
                if (window.confirm(`Split ${person.full} into a new group?`)) {
                  useStore.getState().commit((current) => splitPeople(current, [person.id]));
                }
              }}
            >
              <Split size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              title="Delete guest"
              aria-label={`Delete ${person.full}`}
              onClick={() => {
                if (window.confirm(`Delete ${person.full}?`)) {
                  useStore.getState().commit((current) => deletePerson(current, person.id));
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </>
        )}
      </div>
      <TagEditor
        label={`Tags for ${person.full}`}
        tags={person.tags}
        onChange={(tags) => useStore.getState().commit((current) => setPersonTags(current, person.id, tags))}
      />
    </li>
  );
}

export function TagEditor({ label, tags, onChange }: { label: string; tags: string[]; onChange: (tags: string[]) => void }) {
  const all = collectTags(useStore((state) => state.doc));
  const [draft, setDraft] = useState("");
  const available = all.filter((tag) => !tags.some((item) => item.toLocaleLowerCase() === tag.toLocaleLowerCase()));
  return (
    <div className="tag-editor">
      <span className="field-label">{label}</span>
      <div className="tag-row">
        {tags.map((tag) => (
          <span key={tag} className="tag-chip">
            {tag}
            <button type="button" title={`Remove ${tag}`} aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="tag-add">
        {available.length > 0 && (
          <select aria-label={`${label}: existing`} value="" onChange={(event) => event.target.value && onChange([...tags, event.target.value])}>
            <option value="">Add existing tag…</option>
            {available.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const next = draft.trim();
            if (!next) return;
            onChange([...tags, next]);
            setDraft("");
          }}
        >
          <input aria-label={`${label}: new`} placeholder="New tag" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="icon-button" title="Add tag" aria-label={`Add ${label}`}>
            <Plus size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
