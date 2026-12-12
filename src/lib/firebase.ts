import { initializeApp, getApps } from "firebase/app";
import {
  clearIndexedDbPersistence,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { BASE_PATH } from "@/lib/basePath";

// ── Env var validation ────────────────────────────────────────────────────────
// Hardcoded fallback keys have been removed. All config MUST come from .env.local.
// See README for the required variable names.
if (typeof window !== "undefined") {
  const missing = [];
  if (!process.env.NEXT_PUBLIC_FIREBASE_API_KEY) missing.push("NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN) missing.push("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  if (!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) missing.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) missing.push("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET");
  if (!process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID) missing.push("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID");
  if (!process.env.NEXT_PUBLIC_FIREBASE_APP_ID) missing.push("NEXT_PUBLIC_FIREBASE_APP_ID");

  if (missing.length > 0) {
    console.error(
      `[Firebase] Missing required environment variables: ${missing.join(", ")}.\n` +
        "Copy .env.local.example to .env.local and fill in your Firebase project credentials."
    );
  }
}

const firebaseConfig = {
  apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId:     process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Prevent duplicate initialization in Next.js hot refresh
const firstInit = !getApps().length;
const app = firstInit ? initializeApp(firebaseConfig) : getApps()[0];

// Dashboard only: keep Firestore data in the browser (IndexedDB), so reopening a
// page within 30 minutes reads only the docs that changed. Never on invite pages:
// guests' devices must not store it. /sign-in counts too, because it moves on to
// the dashboard without reloading this module. Cleared by clearDashboardCache().
const isDashboard =
  typeof window !== "undefined" &&
  ["/dashboard", "/sign-in"].some((p) => window.location.pathname.startsWith(BASE_PATH + p));

export const db =
  firstInit && isDashboard
    ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
    : getFirestore(app);

/**
 * Remove the dashboard's stored data (guest names, phone numbers) from this
 * browser. `db` is unusable afterwards: load a new page right after calling it.
 */
export async function clearDashboardCache(): Promise<void> {
  await terminate(db);
  // Fails while another dashboard tab is open. That tab signs out too and clears it.
  await clearIndexedDbPersistence(db).catch((e) => console.warn("Dashboard cache not cleared yet:", e));
}
// getAuth() throws synchronously if apiKey is missing/invalid (e.g. during a
// build/prerender pass where env vars aren't configured for the environment).
// Guard it so an unrelated route's "collect page data" step can't crash the
// entire `next build`.
export const auth = (() => {
  try {
    return getAuth(app);
  } catch (err) {
    console.error("[Firebase] Failed to initialize auth:", err);
    return null as unknown as ReturnType<typeof getAuth>;
  }
})();
export default app;
