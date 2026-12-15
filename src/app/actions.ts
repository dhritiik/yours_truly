"use server";

import { updateTag } from "next/cache";
import { getAuth } from "firebase-admin/auth";
import { adminDb } from "@/lib/firebaseAdmin";

/**
 * Called after Publish: drops the cached invites (getWeddingData), so the next
 * guest gets the new version instead of one up to 5 minutes old or older.
 * Admins only, or anyone could force a Firestore read per visit.
 */
export async function refreshInvites(idToken: string): Promise<void> {
  const db = adminDb(); // also starts the app getAuth() uses
  const { uid } = await getAuth().verifyIdToken(idToken);
  if ((await db.collection("users").doc(uid).get()).data()?.role !== "admin") throw new Error("Admins only");
  updateTag("wedding-data");
}
