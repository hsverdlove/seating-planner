import { useSyncExternalStore } from "react";
import { isFirebaseConfigured } from "./config";
import type { CloudUser } from "./api";

export type SyncStatus = "local" | "saving" | "synced" | "offline";

export interface CloudSession {
  configured: boolean;
  user: CloudUser | null;
  status: SyncStatus;
  others: string[];
  linkedId: string | null;
}

const empty: CloudSession = {
  configured: isFirebaseConfigured(),
  user: null,
  status: "local",
  others: [],
  linkedId: null,
};

let session: CloudSession = empty;
const listeners = new Set<() => void>();

function emit(patch: Partial<CloudSession>) {
  session = { ...session, ...patch };
  for (const listener of listeners) listener();
}

export function getCloudSession(): CloudSession {
  return session;
}

export function patchCloudSession(patch: Partial<CloudSession>) {
  emit(patch);
}

export function useCloudSession(): CloudSession {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getCloudSession,
    getCloudSession,
  );
}
