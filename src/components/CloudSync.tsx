import { useEffect, useState } from "react";
import {
  pushProject,
  touchPresence,
  watchAuth,
  watchPresence,
  watchProject,
} from "../firebase/api";
import { isFirebaseConfigured } from "../firebase/config";
import { forgetCloudLink, isCloudLinked } from "../firebase/links";
import { patchCloudSession, useCloudSession } from "../firebase/session";
import { createBlankProject } from "../model/template";
import { projectToOpenAfterTrash, saveProject } from "../persistence/db";
import { openExistingProject } from "../state/open";
import { useStore } from "../state/store";

let cloudPushesHeld = 0;

/** Skip the debounced cloud write while a plan is being moved to Trash. */
export function holdCloudPushes(): () => void {
  cloudPushesHeld += 1;
  return () => {
    cloudPushesHeld = Math.max(0, cloudPushesHeld - 1);
  };
}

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
        if (remote?.trashedAt) {
          forgetCloudLink(doc.id);
          patchCloudSession({ linkedId: null, status: "local" });
          const local = useStore.getState().doc;
          if (local.id === doc.id) {
            const trashed = local.trashedAt
              ? local
              : { ...local, trashedAt: remote.trashedAt, updatedAt: remote.updatedAt || local.updatedAt };
            useStore.getState().replace(trashed);
            void (async () => {
              await saveProject(trashed);
              const next = await projectToOpenAfterTrash(doc.id);
              if (useStore.getState().doc.id !== doc.id) return;
              if (next) openExistingProject(next);
              else useStore.getState().replace(createBlankProject());
            })();
          }
          return;
        }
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
      if (cloudPushesHeld > 0) return;
      const current = useStore.getState().doc;
      if (current.trashedAt || !isCloudLinked(current.id)) return;
      void pushProject(current)
        .then(() => patchCloudSession({ status: "synced" }))
        .catch(() => patchCloudSession({ status: "offline" }));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [doc, cloud.user, armedId]);

  return null;
}
