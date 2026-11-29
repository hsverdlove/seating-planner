import { LogOut } from "lucide-react";
import { signInWithGoogle, signOutCloud } from "../firebase/api";
import { useCloudSession, type SyncStatus as SyncState } from "../firebase/session";
import { askAlert } from "./dialogs";
import { Menu } from "./Menu";

/** Every string the toolbar status can show. The slot is sized for the longest of these. */
export function syncStatusLabel(input: { signedIn: boolean; linked: boolean; status: SyncState; editors: number }): string {
  if (!input.signedIn || !input.linked) return "On this device";
  if (input.status === "saving") return "Saving";
  if (input.status === "offline") return "Offline";
  if (input.editors > 0) return `Synced · ${input.editors} editing`;
  return "Synced";
}

/** Width of the status slot, in `ch`. Covers every fixed label and a two-digit editor count. */
export const SYNC_STATUS_CH = 22;

export function AccountButton() {
  const cloud = useCloudSession();
  if (!cloud.configured) return null;
  if (!cloud.user) {
    return (
      <button
        type="button"
        className="sign-in"
        title="Sign in with Google"
        onClick={() => void signInWithGoogle().catch(() => void askAlert("Google sign-in did not finish.", "Sign in"))}
      >
        Sign in with Google
      </button>
    );
  }
  const initial = cloud.user.name.slice(0, 1).toUpperCase();
  return (
    <Menu
      label="Account"
      icon={
        cloud.user.photoURL ? (
          <img className="avatar" src={cloud.user.photoURL} alt="" />
        ) : (
          <span className="avatar avatar-fallback">{initial}</span>
        )
      }
    >
      <p className="menu-label">{cloud.user.email}</p>
      <button type="button" onClick={() => void signOutCloud()}>
        <LogOut size={16} />
        Sign out
      </button>
    </Menu>
  );
}

export function SyncStatus() {
  const cloud = useCloudSession();
  if (!cloud.configured) return null;
  const label = syncStatusLabel({
    signedIn: Boolean(cloud.user),
    linked: Boolean(cloud.linkedId),
    status: cloud.status,
    editors: cloud.others.length,
  });
  const title =
    !cloud.user || !cloud.linkedId
      ? "This plan is saved in this browser"
      : cloud.status === "offline"
        ? "Cloud sync is paused. Edits stay on this device until the connection returns."
        : cloud.others.length > 0
          ? `Also editing: ${cloud.others.join(", ")}`
          : "This plan is synced to the cloud. The latest save wins.";
  return (
    <span className={`sync-status ${cloud.status}`} title={title}>
      {label}
    </span>
  );
}
