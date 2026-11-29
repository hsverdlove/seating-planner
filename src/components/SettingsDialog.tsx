import { useStore } from "../state/store";
import { Modal } from "./Modal";

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useStore((state) => state.doc.settings);
  const commit = (patch: Partial<typeof settings>) =>
    useStore.getState().commit((doc) => ({ ...doc, settings: { ...doc.settings, ...patch } }));
  return (
    <Modal labelledBy="settings-title" onClose={onClose}>
      <h2 id="settings-title">Settings</h2>
      <label className="check">
        <input type="checkbox" checked={settings.showGrid} onChange={(event) => commit({ showGrid: event.target.checked })} />
        Show grid
      </label>
      <fieldset>
        <legend>Grid size</legend>
        <div className="seg">
          <button type="button" className={settings.gridSize === 1 ? "active" : ""} onClick={() => commit({ gridSize: 1 })}>
            1 ft
          </button>
          <button type="button" className={settings.gridSize === 0.5 ? "active" : ""} onClick={() => commit({ gridSize: 0.5 })}>
            6 in
          </button>
        </div>
      </fieldset>
      <label className="check">
        <input type="checkbox" checked={settings.snap} onChange={(event) => commit({ snap: event.target.checked })} />
        Snap to grid and guides
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.layoutLocked}
          onChange={(event) => {
            const locked = event.target.checked;
            commit({ layoutLocked: locked });
            if (locked) useStore.getState().patchUi({ mode: "assign", tool: "select", placeKind: null, wallStart: null, calibratePoints: [] });
          }}
        />
        Lock layout
      </label>
      <p className="muted">Locking stops dragging and nudging, and switches to Assign. You can still add objects and rotate. Sizes, names, numbers, and guests stay editable.</p>
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
