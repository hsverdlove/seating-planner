import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { readMembers, saveMembers, uploadProject } from "../firebase/api";
import { emailKey } from "../firebase/members";
import { markCloudLinked } from "../firebase/links";
import { patchCloudSession } from "../firebase/session";
import { useCloudSession } from "../firebase/session";
import { useStore } from "../state/store";
import { askAlert } from "./dialogs";
import { Modal } from "./Modal";

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((state) => state.doc);
  const cloud = useCloudSession();
  const [ownerEmail, setOwnerEmail] = useState("");
  const [emails, setEmails] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const linked = cloud.linkedId === doc.id;
  const owner = Boolean(cloud.user && ownerEmail && emailKey(cloud.user.email) === emailKey(ownerEmail));

  useEffect(() => {
    if (!linked) return;
    void readMembers(doc.id).then((members) => {
      if (!members) return;
      setOwnerEmail(members.ownerEmail);
      setEmails(members.memberEmails.filter((email) => emailKey(email) !== emailKey(members.ownerEmail) && email === emailKey(email)));
    });
  }, [doc.id, linked]);

  const upload = () => {
    if (!cloud.user) return;
    void uploadProject(doc, cloud.user)
      .then(() => {
        markCloudLinked(doc.id);
        patchCloudSession({ linkedId: doc.id });
        setOwnerEmail(cloud.user!.email);
        setEmails([]);
      })
      .catch(() => void askAlert("That project could not be uploaded. If it already exists, ask the owner to share it.", "Upload failed"));
  };

  const add = () => {
    const email = emailKey(draft);
    if (!email.includes("@") || !cloud.user || emails.some((item) => emailKey(item) === email) || emailKey(cloud.user.email) === email) return;
    const next = [...emails, email];
    setEmails(next);
    setDraft("");
    void saveMembers(doc.id, ownerEmail, next).catch(() => void askAlert("The member list could not be saved.", "Share failed"));
  };

  const remove = (email: string) => {
    const next = emails.filter((item) => item !== email);
    setEmails(next);
    void saveMembers(doc.id, ownerEmail, next).catch(() => void askAlert("The member list could not be saved.", "Share failed"));
  };

  return (
    <Modal label="Share" onClose={onClose}>
      <div className="dialog-form">
        <h2>Share</h2>
        {!cloud.user && <p className="muted">Sign in with Google before sharing this project.</p>}
        {cloud.user && !linked && (
          <>
            <p className="muted">This plan is only on this device. Upload it to share and sync it.</p>
            <button type="button" className="primary" onClick={upload}>
              Upload this local project to cloud
            </button>
          </>
        )}
        {cloud.user && linked && (
          <>
            <p className="muted">Only these signed-in Google accounts can open this project.</p>
            <ul className="share-list">
              <li className="share-row">
                <strong className="share-email">{ownerEmail}</strong>
                <span className="share-badge">Owner</span>
              </li>
              {emails.map((email) => (
                <li key={email} className="share-row">
                  <span className="share-email">{email}</span>
                  {owner && (
                    <button type="button" className="icon-button" title="Remove access" aria-label={`Remove access for ${email}`} onClick={() => remove(email)}>
                      <X size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {owner && (
              <form
                className="inline-add"
                onSubmit={(event) => {
                  event.preventDefault();
                  add();
                }}
              >
                <input
                  aria-label="Member email"
                  placeholder="name@example.com"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <button type="submit" className="primary" title="Add member">
                  Add
                </button>
              </form>
            )}
            {!owner && <p className="muted">Only the owner can add or remove people.</p>}
          </>
        )}
        <div className="dialog-actions">
          <button type="button" className="primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
