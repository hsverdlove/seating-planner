import { useState } from "react";
import { askChoice, askConfirm } from "./dialogs";
import { assignGroupTable, groupDisplayName, mergeGroups } from "../model/guests";
import type { ProjectDocument } from "../model/types";
import { guestsAt, moveImpact, moveTableGuests, seatDragLines, swapTableGuests, tableLabel } from "../model/seating";
import type { SeatDrag } from "../state/store";
import { useStore } from "../state/store";
import { Modal } from "./Modal";

export function hitSeatTarget(x: number, y: number, drag: SeatDrag): { id: string | null; kind: "group" | "table" | null } {
  const stack = document.elementsFromPoint(x, y);
  for (const node of stack) {
    if (!(node instanceof Element) || node.closest(".drag-ghost")) continue;
    if (drag.kind === "group") {
      const row = node.closest("[data-group]");
      const groupId = row?.getAttribute("data-group");
      if (groupId && groupId !== drag.id) return { id: groupId, kind: "group" };
    }
    const host = node.closest("[data-id]");
    const id = host?.getAttribute("data-id");
    const tables = useStore.getState().doc.tables;
    if (!id || !tables.some((table) => table.id === id)) continue;
    if (drag.kind === "table" && id === drag.id) continue;
    if (drag.kind === "seated-group" && id === drag.sourceTableId) continue;
    if (drag.kind === "group" || drag.kind === "table" || drag.kind === "seated-group") return { id, kind: "table" };
  }
  return { id: null, kind: null };
}

export async function resolveSeatDrop(drag: SeatDrag, hit: { id: string | null; kind: "group" | "table" | null }) {
  if (!hit.id || !hit.kind) return;
  const state = useStore.getState();
  if (drag.kind === "group" && hit.kind === "table") {
    state.commit((doc) => assignGroupTable(doc, drag.id, hit.id));
    state.patchUi({ selectedGroupId: drag.id, armedGroupId: null });
    return;
  }
  if (drag.kind === "group" && hit.kind === "group") {
    const doc = state.doc;
    const dragged = doc.groups.find((group) => group.id === drag.id);
    const target = doc.groups.find((group) => group.id === hit.id);
    if (!dragged || !target) return;
    const draggedName = groupDisplayName(doc, dragged) || "this group";
    const targetName = groupDisplayName(doc, target) || "that group";
    const ok = await askConfirm(`Merge ${draggedName} into ${targetName}?`, { title: "Merge groups", confirmLabel: "Merge" });
    if (!ok) return;
    useStore.getState().commit((current) => mergeGroups(current, [hit.id!, drag.id]));
    useStore.getState().patchUi({ selectedGroupId: hit.id, armedGroupId: null });
    return;
  }
  if (drag.kind === "seated-group" && hit.kind === "table" && hit.id !== drag.sourceTableId) {
    await moveSeatedGroup(drag.id, hit.id);
    return;
  }
  if (drag.kind === "table" && hit.kind === "table") await decideTableMove(drag.id, hit.id);
}

/** Move one seated group. Ask before leaving the target over its max. */
export async function moveSeatedGroup(groupId: string, toId: string) {
  const doc = useStore.getState().doc;
  const group = doc.groups.find((item) => item.id === groupId);
  const target = doc.tables.find((table) => table.id === toId);
  if (!group || !target || group.tableId === toId) return;
  const combined = guestsAt(doc, toId) + group.memberIds.length;
  if (combined > target.maxCapacity) {
    const choice = await askChoice(`${tableLabel(target)} would have ${combined} guests, over its max of ${target.maxCapacity}.`, {
      title: "Over capacity",
      choices: [{ id: "merge", label: "Merge anyway" }],
    });
    if (choice !== "merge") return;
  }
  useStore.getState().commit((current) => assignGroupTable(current, groupId, toId));
  useStore.getState().patchUi({ selectedGroupId: groupId, armedGroupId: null });
}

/** Move guests, or ask when the target is already occupied. */
export async function decideTableMove(fromId: string, toId: string) {
  const doc = useStore.getState().doc;
  const impact = moveImpact(doc, fromId, toId);
  if (fromId === toId || impact.sourceGuests === 0) return;
  const from = doc.tables.find((table) => table.id === fromId);
  const to = doc.tables.find((table) => table.id === toId);
  if (!from || !to) return;
  if (!impact.targetOccupied) {
    useStore.getState().commit((current) => moveTableGuests(current, fromId, toId));
    return;
  }
  const choice = await askChoice(
    impact.over
      ? `${tableLabel(to)} would have ${impact.combined} guests, over its max of ${impact.targetMax}.`
      : `${tableLabel(to)} already has ${impact.targetGuests} guests. Move everyone there, or swap the two tables?`,
    {
      title: impact.over ? "Over capacity" : "Move guests",
      choices: impact.over
        ? [
            { id: "merge", label: "Merge anyway" },
            { id: "swap", label: "Swap" },
          ]
        : [
            { id: "move", label: "Move" },
            { id: "swap", label: "Swap" },
          ],
    },
  );
  if (choice === "merge" || choice === "move") useStore.getState().commit((current) => moveTableGuests(current, fromId, toId));
  if (choice === "swap") useStore.getState().commit((current) => swapTableGuests(current, fromId, toId));
}

function onSeatPointerMove(event: PointerEvent) {
  const current = useStore.getState().ui.seatDrag;
  if (!current) return;
  const hit = hitSeatTarget(event.clientX, event.clientY, current);
  useStore.getState().patchUi({
    seatDrag: { ...current, x: event.clientX, y: event.clientY, overId: hit.id, overKind: hit.kind },
  });
}

function onSeatPointerUp(event: PointerEvent) {
  const current = useStore.getState().ui.seatDrag;
  if (!current) return;
  useStore.getState().patchUi({ seatDrag: null });
  const hit = hitSeatTarget(event.clientX, event.clientY, current);
  void resolveSeatDrop(current, hit);
}

if (typeof window !== "undefined") {
  window.addEventListener("pointermove", onSeatPointerMove);
  window.addEventListener("pointerup", onSeatPointerUp);
  window.addEventListener("pointercancel", onSeatPointerUp);
}

export function SeatAssign() {
  const drag = useStore((state) => state.ui.seatDrag);

  if (!drag) return null;
  const doc = useStore.getState().doc;
  const lines = dragLines(doc, drag);
  return (
    <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  );
}

function dragLines(doc: ProjectDocument, drag: SeatDrag): string[] {
  if (drag.kind === "table") {
    const table = doc.tables.find((item) => item.id === drag.id);
    return seatDragLines(table ? guestsAt(doc, table.id) : 0, table?.number ?? null);
  }
  const group = doc.groups.find((item) => item.id === drag.id);
  const table = doc.tables.find((item) => item.id === (drag.sourceTableId ?? group?.tableId ?? ""));
  const name = group ? groupDisplayName(doc, group) || "Group" : "Group";
  if (drag.kind === "seated-group") return seatDragLines(group?.memberIds.length ?? 0, table?.number ?? null, name);
  return [name];
}

export function AssignDialogs() {
  const ui = useStore((state) => state.ui);
  const doc = useStore((state) => state.doc);
  const group = doc.groups.find((item) => item.id === ui.selectedGroupId) ?? null;
  const table = doc.tables.find((item) => item.id === ui.selection[0] && ui.selection.length === 1) ?? null;

  return (
    <>
      {ui.assignPrompt && group && <AssignToTable groupId={group.id} onClose={() => useStore.getState().patchUi({ assignPrompt: false })} />}
      {ui.movePrompt && table && <MoveGuests tableId={table.id} onClose={() => useStore.getState().patchUi({ movePrompt: false })} />}
    </>
  );
}

function AssignToTable({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const group = doc.groups.find((item) => item.id === groupId);
  const [tableId, setTableId] = useState(group?.tableId ?? "");
  if (!group) return null;
  const name = groupDisplayName(doc, group) || "this group";
  const tables = doc.tables.filter((table) => table.number !== null).sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  return (
    <Modal label="Assign to table" onClose={onClose}>
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          useStore.getState().commit((current) => assignGroupTable(current, groupId, tableId || null));
          onClose();
        }}
      >
        <h2>Assign to table</h2>
        <label>
          Assign {name} to:
          <select aria-label="Table to assign" value={tableId} onChange={(event) => setTableId(event.target.value)}>
            <option value="">Unassigned</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {tableLabel(table)}
              </option>
            ))}
          </select>
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            OK
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MoveGuests({ tableId, onClose }: { tableId: string; onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const table = doc.tables.find((item) => item.id === tableId);
  const [target, setTarget] = useState("");
  if (!table) return null;
  const tables = doc.tables
    .filter((item) => item.id !== tableId && item.number !== null)
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  return (
    <Modal label="Move guests" onClose={onClose}>
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!target) return;
          onClose();
          void decideTableMove(tableId, target);
        }}
      >
        <h2>Move guests</h2>
        <label>
          Move guests from {tableLabel(table)} to:
          <select aria-label="Table to move guests to" value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Choose a table…</option>
            {tables.map((item) => (
              <option key={item.id} value={item.id}>
                {tableLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!target}>
            OK
          </button>
        </div>
      </form>
    </Modal>
  );
}
