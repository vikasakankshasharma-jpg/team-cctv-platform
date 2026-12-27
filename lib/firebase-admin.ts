/**
 * @file lib/firebase-admin.ts
 * @description Firebase Admin SDK initialization for server-side use ONLY.
 *
 * IMPORTANT:
 *  - This file must NEVER be imported from any client-side component or hook.
 *  - It is only safe to import in:
 *      • Next.js API Routes (/app/api/**)
 *      • Server Components that run exclusively on the server
 *      • Firebase Cloud Functions (/functions/src/**)
 *
 * The Admin SDK is initialized once using environment variables.
 * Credentials are sourced from FIREBASE_* env vars — never from a committed JSON file.
 *
 * Required environment variables (set in .env.local):
 *   FIREBASE_PROJECT_ID
 *   FIREBASE_CLIENT_EMAIL
 *   FIREBASE_PRIVATE_KEY      ← include literal \n characters in the .env value
 *   FIREBASE_STORAGE_BUCKET
 */

import { createRequire } from "node:module";
import admin from "firebase-admin";
import type { App } from "firebase-admin/app";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";

// ─────────────────────────────────────────────
// Singleton initialization — only initialize once across hot reloads
// ─────────────────────────────────────────────

function getAdminApp(): App {
  // Check if an admin app is already initialized
  const existingApps = getApps();
  if (existingApps.length > 0) {
    return existingApps[0];
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || (projectId ? `${projectId}.firebasestorage.app` : undefined);
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      return initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId,
        storageBucket: storageBucket || (serviceAccount.project_id ? `${serviceAccount.project_id}.firebasestorage.app` : undefined),
      });
    } catch (e) {
      console.warn("Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:", e);
    }
  }
  
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.log("Using GOOGLE_APPLICATION_CREDENTIALS for Firebase Admin");
    const credPath = require("path").resolve(process.cwd(), process.env.GOOGLE_APPLICATION_CREDENTIALS);
    const serviceAccount = JSON.parse(require("fs").readFileSync(credPath, "utf8"));
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    });
  }

  const isPlaceholder = !privateKey || privateKey.includes("YOUR_PRIVATE_KEY_HERE");
  console.log("Firebase Admin Debug:", { isPlaceholder, pid: !!projectId, email: !!clientEmail, bucket: !!storageBucket, envFileLoaded: process.env.FIREBASE_PROJECT_ID === "team-cctv-prod" });

  if (isPlaceholder || !projectId || !clientEmail || !storageBucket) {
    // On Cloud Run/GCP, we can skip explicit credentials and use ADC (Application Default Credentials)
    const isProduction = process.env.NODE_ENV === "production";
    const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

    if (isProduction && projectId && !isBuildPhase) {
      console.log("🚀 Production detected. Initializing Firebase Admin with Application Default Credentials (ADC).");
      return initializeApp({
        projectId,
        storageBucket: storageBucket || `${projectId}.appspot.com`,
      });
    }

    console.warn("⚠️ Firebase Admin credentials missing. Initializing mock app for build compatibility.");
    
    // Return a safe app instance that won't throw during build or development
    return initializeApp({
      projectId: projectId || "mock-project",
    }, "build-safe-admin-app");
  }

  // Fix private key formatting robustly
  let formattedKey = privateKey;
  
  // Vercel sometimes injects literal double-quotes if the variable was pasted with quotes
  if (formattedKey.startsWith('"') && formattedKey.endsWith('"')) {
    formattedKey = formattedKey.substring(1, formattedKey.length - 1);
  }
  if (formattedKey.startsWith("'") && formattedKey.endsWith("'")) {
    formattedKey = formattedKey.substring(1, formattedKey.length - 1);
  }

  // Replace escaped newlines
  formattedKey = formattedKey.replace(/\\n/g, "\n");
  
  // If spaces were accidentally used instead of newlines
  if (!formattedKey.includes("\n") && formattedKey.includes("-----BEGIN PRIVATE KEY-----")) {
    formattedKey = formattedKey.replace("-----BEGIN PRIVATE KEY-----", "-----BEGIN PRIVATE KEY-----\n");
    formattedKey = formattedKey.replace("-----END PRIVATE KEY-----", "\n-----END PRIVATE KEY-----");
    const parts = formattedKey.split("\n");
    if (parts.length >= 3) {
      parts[1] = parts[1].replace(/\s+/g, "\n");
      formattedKey = parts.join("\n");
    }
  }

  try {
    if (process.env.FIRESTORE_EMULATOR_HOST) {
        return initializeApp({ projectId: "demo-secure-easy" });
    }
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: formattedKey,
      }),
      storageBucket,
    });
  } catch (error) {
    const err = error as Error;
    if (process.env.NODE_ENV === "production" && projectId) {
       console.log("🚀 Cert failed. Falling back to ADC in production.");
       return initializeApp({ projectId, storageBucket });
    }
    console.warn("⚠️ Firebase Admin Key Invalid. Initializing unauthenticated mock app.", err.message);
    return initializeApp({ projectId }, "mock-app");
  }
}

// ─────────────────────────────────────────────
// Exported service instances
// ─────────────────────────────────────────────

/** Firebase Admin App instance */
export const adminApp = getAdminApp();

/** Firestore Admin instance — use for all server-side DB operations */
export const adminDb = getFirestore(adminApp);
try {
  adminDb.settings({ ignoreUndefinedProperties: true });
} catch {
  // Settings already initialized or frozen
}

/** Firebase Auth Admin instance — use to verify ID tokens and set custom claims */
export const adminAuth = getAuth(adminApp);

/** Firebase Storage Admin instance — use to generate signed URLs / upload PDFs */
export const adminStorage = getStorage(adminApp);

// ─────────────────────────────────────────────
// Server-side Auth Helpers
// ─────────────────────────────────────────────

/**
 * Extracts and verifies a Firebase ID token from the Authorization header.
 * Returns the decoded token with custom claims, or throws if invalid.
 *
 * Usage in API route:
 *   const token = await verifyBearerToken(request);
 *   if (token.role !== "super_admin") return forbidden();
 */
export async function verifyBearerToken(request: Request) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Missing or malformed Authorization header");
  }

  const idToken = authHeader.split("Bearer ")[1];
  const decodedToken = await adminAuth.verifyIdToken(idToken);
  return decodedToken;
}

/**
 * Sets custom role claims on a Firebase user.
 * Must be called server-side by a super_admin only.
 *
 * @param uid    - Firebase UID of the user
 * @param role   - "super_admin" | "sales_staff"
 */
export async function setUserRole(uid: string, role: "super_admin" | "sales_staff") {
  await adminAuth.setCustomUserClaims(uid, { role });
}

/**
 * Firestore server timestamp helper.
 * Use this instead of new Date() for consistent server timestamps.
 */
export const serverTimestamp = () => admin.firestore.FieldValue.serverTimestamp();

/**
 * Firestore array union helper for append-only arrays (e.g., follow_up_notes).
 */
export const arrayUnion = (...items: unknown[]) =>
  admin.firestore.FieldValue.arrayUnion(...items);

/**
 * Firestore increment helper for counters (e.g., total_leads_referred).
 */
export const increment = (n: number) => admin.firestore.FieldValue.increment(n);

/**
 * Firestore field-delete sentinel helper.
 */
export const deleteField = () => {
  const fn = admin?.firestore?.FieldValue?.delete;
  if (typeof fn === "function") {
    return fn();
  }
  const req = createRequire(import.meta.url);
  return req("firebase-admin/firestore").FieldValue.delete();
};
