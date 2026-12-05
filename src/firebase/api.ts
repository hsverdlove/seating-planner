import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { parseProject } from "../model/parse";
import type { ProjectDocument } from "../model/types";
import { firebaseConfig, firebaseEmulatorEnabled } from "./config";
import { memberEmails } from "./members";

export interface CloudUser {
  uid: string;
  email: string;
  name: string;
  photoURL: string | null;
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let emulatorsConnected = false;

export function cloudServices(): { auth: Auth; db: Firestore } | null {
  const config = firebaseConfig();
  if (!config) return null;
  if (!app) app = getApps()[0] ?? initializeApp(config);
  auth = auth ?? getAuth(app);
  db = db ?? getFirestore(app);
  if (firebaseEmulatorEnabled() && !emulatorsConnected) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    emulatorsConnected = true;
  }
  return { auth, db };
}

function userFrom(user: User | null): CloudUser | null {
  if (!user?.email) return null;
  return { uid: user.uid, email: user.email, name: user.displayName || user.email, photoURL: user.photoURL };
}

export function watchAuth(onChange: (user: CloudUser | null) => void): () => void {
  const services = cloudServices();
  if (!services) {
    onChange(null);
    return () => undefined;
  }
  return onAuthStateChanged(services.auth, (user) => onChange(userFrom(user)));
}

export async function signInWithGoogle(): Promise<void> {
  const services = cloudServices();
  if (!services) return;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(services.auth, provider);
}

export async function signOutCloud(): Promise<void> {
  const services = cloudServices();
  if (!services) return;
  await signOut(services.auth);
}

function projectRef(id: string) {
  const services = cloudServices();
  if (!services) throw new Error("Firebase is not configured");
  return doc(services.db, "projects", id);
}

export async function uploadProject(document: ProjectDocument, owner: CloudUser): Promise<void> {
  const emails = memberEmails(owner.email, []);
  await setDoc(projectRef(document.id), {
    ownerEmail: owner.email,
    memberEmails: emails,
    name: document.name,
    updatedAt: document.updatedAt,
    schemaVersion: document.schemaVersion,
    trashedAt: document.trashedAt ?? null,
    project: document,
  });
}

export async function pushProject(document: ProjectDocument): Promise<void> {
  await updateDoc(projectRef(document.id), {
    name: document.name,
    updatedAt: document.updatedAt,
    schemaVersion: document.schemaVersion,
    trashedAt: document.trashedAt ?? null,
    project: document,
  });
}

export function watchProject(id: string, onProject: (doc: ProjectDocument | null) => void, onError: () => void): () => void {
  return onSnapshot(
    projectRef(id),
    (snapshot) => {
      if (!snapshot.exists()) {
        onProject(null);
        return;
      }
      const data = snapshot.data();
      const parsed = parseProject(data.project);
      onProject(parsed);
    },
    () => onError(),
  );
}

export interface CloudProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  ownerEmail: string;
  trashedAt: string | null;
}

function trashedAtOf(data: Record<string, unknown>): string | null {
  if (typeof data.trashedAt === "string" && data.trashedAt) return data.trashedAt;
  const project = data.project;
  if (project && typeof project === "object" && "trashedAt" in project) {
    const value = (project as { trashedAt?: unknown }).trashedAt;
    if (typeof value === "string" && value) return value;
  }
  return null;
}

export async function listCloudProjects(email: string): Promise<CloudProjectSummary[]> {
  const services = cloudServices();
  if (!services) return [];
  const listed = query(collection(services.db, "projects"), where("memberEmails", "array-contains", email));
  const snapshot = await getDocs(listed);
  return snapshot.docs
    .map((item) => {
      const data = item.data() as Record<string, unknown>;
      return {
        id: item.id,
        name: typeof data.name === "string" ? data.name : "Untitled event",
        updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
        ownerEmail: typeof data.ownerEmail === "string" ? data.ownerEmail : "",
        trashedAt: trashedAtOf(data),
      };
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function loadCloudProject(id: string): Promise<ProjectDocument | null> {
  const snapshot = await getDoc(projectRef(id));
  if (!snapshot.exists()) return null;
  return parseProject(snapshot.data().project);
}

export async function readMembers(id: string): Promise<{ ownerEmail: string; memberEmails: string[] } | null> {
  const snapshot = await getDoc(projectRef(id));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return {
    ownerEmail: typeof data.ownerEmail === "string" ? data.ownerEmail : "",
    memberEmails: Array.isArray(data.memberEmails) ? data.memberEmails.filter((item): item is string => typeof item === "string") : [],
  };
}

export async function saveMembers(id: string, ownerEmail: string, extras: string[]): Promise<void> {
  await updateDoc(projectRef(id), { memberEmails: memberEmails(ownerEmail, extras) });
}

export async function deleteCloudProject(id: string): Promise<void> {
  await deleteDoc(projectRef(id));
}

export function watchPresence(projectId: string, onEmails: (emails: string[]) => void): () => void {
  const services = cloudServices();
  if (!services) return () => undefined;
  return onSnapshot(collection(services.db, "projects", projectId, "presence"), (snapshot) => {
    const fresh = Date.now() - 45_000;
    const emails = snapshot.docs
      .map((item) => item.data())
      .filter((data) => typeof data.updatedAt === "string" && Date.parse(data.updatedAt) > fresh)
      .map((data) => (typeof data.email === "string" ? data.email : ""))
      .filter(Boolean);
    onEmails(emails);
  });
}

export async function touchPresence(projectId: string, user: CloudUser): Promise<void> {
  const services = cloudServices();
  if (!services) return;
  await setDoc(doc(services.db, "projects", projectId, "presence", user.uid), {
    email: user.email,
    updatedAt: new Date().toISOString(),
    touched: serverTimestamp(),
  });
}
