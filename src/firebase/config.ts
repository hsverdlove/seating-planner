export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const KEYS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

function read(name: (typeof KEYS)[number]): string {
  const value = import.meta.env[name];
  return typeof value === "string" ? value.trim() : "";
}

/** Null when any of the six public web-config values is missing. Cloud UI stays hidden. */
export function firebaseConfig(): FirebaseWebConfig | null {
  const apiKey = read("VITE_FIREBASE_API_KEY");
  const authDomain = read("VITE_FIREBASE_AUTH_DOMAIN");
  const projectId = read("VITE_FIREBASE_PROJECT_ID");
  const storageBucket = read("VITE_FIREBASE_STORAGE_BUCKET");
  const messagingSenderId = read("VITE_FIREBASE_MESSAGING_SENDER_ID");
  const appId = read("VITE_FIREBASE_APP_ID");
  if (!apiKey || !authDomain || !projectId || !storageBucket || !messagingSenderId || !appId) return null;
  return { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
}

export function firebaseEmulatorEnabled(): boolean {
  return import.meta.env.VITE_FIREBASE_USE_EMULATOR === "true";
}

export function isFirebaseConfigured(): boolean {
  return firebaseConfig() !== null;
}
