import { LogOut } from "lucide-react";
import { signInWithGoogle, signOutCloud } from "../firebase/api";
import { useCloudSession } from "../firebase/session";
import { askAlert } from "./dialogs";
import { Menu } from "./Menu";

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
  const label =
    !cloud.user || !cloud.linkedId
      ? "On this device"
      : cloud.status === "saving"
        ? "Saving"
        : cloud.status === "offline"
          ? "Offline"
          : cloud.others.length > 0
            ? `Synced · ${cloud.others.length} editing`
            : "Synced";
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
