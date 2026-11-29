import { useStore } from "../state/store";

/** Phone-only. Desktop layout does not show this bar. */
export function MobileBar() {
  const guestsOpen = useStore((state) => state.ui.guestSheetOpen);
  const showPlan = () => useStore.getState().patchUi({ guestSheetOpen: false, sheetOpen: false });
  const showGuests = () => useStore.getState().patchUi({ guestSheetOpen: true, sheetOpen: false });
  const more = () => window.dispatchEvent(new Event("seating-open-menu"));
  return (
    <nav className="mobile-tabs" aria-label="Sections">
      <button type="button" className={guestsOpen ? "" : "active"} onClick={showPlan}>
        Plan
      </button>
      <button type="button" className={guestsOpen ? "active" : ""} onClick={showGuests}>
        Guests
      </button>
      <button type="button" onClick={more}>
        More
      </button>
    </nav>
  );
}
