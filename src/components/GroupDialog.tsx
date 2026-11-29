import { useState } from "react";
import { Plus, Split, Tag, Trash2 } from "lucide-react";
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
  sortGroups,
  setGroupTags,
  setPersonTags,
  splitPeople,
} from "../model/guests";
import type { GuestGroup, Person } from "../model/types";
import { useStore } from "../state/store";
import { askConfirm } from "./dialogs";
import { Modal } from "./Modal";

const SHOW_TAGS_KEY = "seating-planner:show-tags";

/** The tag toggle stays on for later group dialogs until it is turned off. */
export function tagsShownByDefault(): boolean {
  try {
    return localStorage.getItem(SHOW_TAGS_KEY) === "1";
  } catch {
    return false;
  }
}

export function setTagsShown(shown: boolean) {
  try {
    if (shown) localStorage.setItem(SHOW_TAGS_KEY, "1");
    else localStorage.removeItem(SHOW_TAGS_KEY);
  } catch {
    // Private browsing can block storage. The toggle still works for this dialog.
  }
}

export function GroupDialog({ group, onClose }: { group: GuestGroup; onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const people = membersOf(doc, group);
  const automatic = groupDisplayName(
    { ...doc, groups: doc.groups.map((item) => (item.id === group.id ? { ...item, displayNameOverride: null } : item)) },
    group,
  );
  const custom = group.displayNameOverride !== null;
  const currentName = groupDisplayName(doc, group) || "this group";
  const numbered = doc.tables.filter((table) => table.number !== null).sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const [merging, setMerging] = useState(false);
  const [mergeTarget, setMergeTarget] = useState("");
  const [adding, setAdding] = useState("");
  const [showTags, setShowTags] = useState(tagsShownByDefault);
  const alone = people.length < 2;
  const others = sortGroups(
    doc,
    doc.groups.filter((item) => item.id !== group.id),
    "name",
  );

  return (
    <Modal className="group-dialog" label="Group" onClose={onClose}>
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
        <button
          type="button"
          className={`icon-button${showTags ? " active" : ""}`}
          title={showTags ? "Hide group and guest tags" : "Show group and guest tags"}
          aria-label={showTags ? "Hide group and guest tags" : "Show group and guest tags"}
          aria-pressed={showTags}
          onClick={() =>
            setShowTags((value) => {
              const next = !value;
              setTagsShown(next);
              return next;
            })
          }
        >
          <Tag size={16} />
        </button>
      </div>
      {showTags && (
        <TagEditor label="Group tags" tags={group.tags} onChange={(tags) => useStore.getState().commit((current) => setGroupTags(current, group.id, tags))} />
      )}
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
      <div className="member-head">
        <span className="field-label">Guests</span>
      </div>
      <ul className="member-list">
        {people.map((person) => (
          <MemberRow key={person.id} person={person} alone={alone} showTags={showTags} />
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
            void askConfirm(`Delete ${currentName} and everyone in it?`, { title: "Delete group", confirmLabel: "Delete", danger: true }).then((ok) => {
              if (!ok) return;
              useStore.getState().commit((current) => deleteGroup(current, group.id));
              onClose();
            });
          }}
        >
          Delete
        </button>
        <button
          type="button"
          onClick={() => {
            setMergeTarget("");
            setMerging(true);
          }}
        >
          Merge...
        </button>
        <button type="button" className="primary" onClick={onClose}>
          Close
        </button>
      </div>
      {merging && (
        <Modal label="Merge group" onClose={() => setMerging(false)}>
          <form
            className="dialog-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!mergeTarget) return;
              useStore.getState().commit((current) => mergeGroups(current, [mergeTarget, group.id]));
              setMerging(false);
              onClose();
            }}
          >
            <h2>Merge</h2>
            <label>
              Select group to merge {currentName} into:
              <select aria-label="Group to merge into" value={mergeTarget} onChange={(event) => setMergeTarget(event.target.value)}>
                <option value="">Choose a group…</option>
                {others.map((item) => (
                  <option key={item.id} value={item.id}>
                    {groupDisplayName(doc, item) || "Empty group"}
                  </option>
                ))}
              </select>
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setMerging(false)}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={!mergeTarget}>
                OK
              </button>
            </div>
          </form>
        </Modal>
      )}
    </Modal>
  );
}

function MemberRow({ person, alone, showTags }: { person: Person; alone: boolean; showTags: boolean }) {
  return (
    <li>
      <div className="member-line">
        <input
          aria-label={`Name for ${person.full}`}
          defaultValue={person.full}
          key={person.id}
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
                void askConfirm(`Split ${person.full} into a new group?`, { title: "Split guest", confirmLabel: "Split" }).then((ok) => {
                  if (ok) useStore.getState().commit((current) => splitPeople(current, [person.id]));
                });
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
                void askConfirm(`Delete ${person.full}?`, { title: "Delete guest", confirmLabel: "Delete", danger: true }).then((ok) => {
                  if (ok) useStore.getState().commit((current) => deletePerson(current, person.id));
                });
              }}
            >
              <Trash2 size={16} />
            </button>
          </>
        )}
      </div>
      {showTags && (
        <TagEditor
          label={`Tags for ${person.full}`}
          tags={person.tags}
          onChange={(tags) => useStore.getState().commit((current) => setPersonTags(current, person.id, tags))}
        />
      )}
    </li>
  );
}

export function TagEditor({ label, tags, onChange }: { label: string; tags: string[]; onChange: (tags: string[]) => void }) {
  const all = collectTags(useStore((state) => state.doc));
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState("");
  const available = all.filter((tag) => !tags.some((item) => item.toLocaleLowerCase() === tag.toLocaleLowerCase()));
  const addPicked = () => {
    if (!picked) return;
    onChange([...tags, picked]);
    setPicked("");
  };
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
          <>
            <select aria-label={`${label}: existing`} value={picked} onChange={(event) => setPicked(event.target.value)}>
              <option value="">Existing tag…</option>
              {available.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
            <button type="button" className="icon-button" title="Add selected tag" aria-label={`Add selected ${label}`} disabled={!picked} onClick={addPicked}>
              <Plus size={16} />
            </button>
          </>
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
