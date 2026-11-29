import { useStore } from "../state/store";

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useStore((state) => state.doc.settings);
  const commit = (patch: Partial<typeof settings>) =>
    useStore.getState().commit((doc) => ({ ...doc, settings: { ...doc.settings, ...patch } }));
  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-labelledby="settings-title">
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
          <input type="checkbox" checked={settings.layoutLocked} onChange={(event) => commit({ layoutLocked: event.target.checked })} />
          Lock layout
        </label>
        <p className="muted">Locking stops dragging and nudging. Sizes, names, numbers, and guests stay editable.</p>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
