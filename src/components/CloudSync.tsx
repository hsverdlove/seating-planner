import { useEffect, useState } from "react";
import {
  pushProject,
  touchPresence,
  watchAuth,
  watchPresence,
  watchProject,
} from "../firebase/api";
import { isFirebaseConfigured } from "../firebase/config";
import { isCloudLinked } from "../firebase/links";
import { patchCloudSession, useCloudSession } from "../firebase/session";
import { useStore } from "../state/store";

/**
 * Last-write-wins on the plan fields (`name`, `updatedAt`, `project`).
 * Membership is a separate field update, so a share edit does not roll back a layout edit.
 * The undo stack stays in this browser. A newer remote snapshot replaces the open plan and clears that stack.
 */
export function CloudSync() {
  const doc = useStore((state) => state.doc);
  const cloud = useCloudSession();
  const [armedId, setArmedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    return watchAuth((user) => patchCloudSession({ user, status: "local", others: [] }));
  }, []);

  useEffect(() => {
    const linked = Boolean(cloud.user) && isCloudLinked(doc.id);
    if ((linked ? doc.id : null) !== cloud.linkedId) patchCloudSession({ linkedId: linked ? doc.id : null });
    if (!linked || !cloud.user) {
      setArmedId(null);
      return;
    }
    const user = cloud.user;
    setArmedId(null);
    const stopProject = watchProject(
      doc.id,
      (remote) => {
        const local = useStore.getState().doc;
        if (remote && remote.updatedAt > local.updatedAt) useStore.getState().applyRemote(remote);
        else if (remote && remote.updatedAt < local.updatedAt) void pushProject(local).catch(() => patchCloudSession({ status: "offline" }));
        setArmedId(doc.id);
        patchCloudSession({ status: "synced" });
      },
      () => patchCloudSession({ status: "offline" }),
    );
    const stopPresence = watchPresence(doc.id, (emails) => {
      patchCloudSession({ others: emails.filter((email) => email !== user.email) });
    });
    const beat = () => void touchPresence(doc.id, user).catch(() => undefined);
    beat();
    const timer = window.setInterval(beat, 20_000);
    return () => {
      stopProject();
      stopPresence();
      window.clearInterval(timer);
    };
  }, [doc.id, cloud.user, cloud.linkedId]);

  useEffect(() => {
    if (!cloud.user || armedId !== doc.id || !isCloudLinked(doc.id)) return;
    patchCloudSession({ status: "saving" });
    const timer = window.setTimeout(() => {
      void pushProject(useStore.getState().doc)
        .then(() => patchCloudSession({ status: "synced" }))
        .catch(() => patchCloudSession({ status: "offline" }));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [doc, cloud.user, armedId]);

  return null;
}
