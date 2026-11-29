import type { ProjectDocument } from "../model/types";
import { useStore } from "./store";

/** Load or cloud-open. Assign mode is the useful tool for a plan that already exists. */
export function openExistingProject(doc: ProjectDocument) {
  const store = useStore.getState();
  store.replace(doc);
  store.patchUi({ mode: "assign", tool: "select", placeKind: null, armedGroupId: null });
}
