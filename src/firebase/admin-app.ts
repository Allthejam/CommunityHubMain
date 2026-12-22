
import 'dotenv/config'; // Ensure all environment variables are loaded
import { initializeApp, getApps, App, cert } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import 'server-only'; // Ensures this module is only used on the server

export const DEFAULT_STORAGE_BUCKET =
  process.env.GCLOUD_STORAGE_BUCKET ||
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
  'studio-293583498-5253a.appspot.com';

const DEFAULT_PROJECT_ID =
  process.env.GCLOUD_PROJECT ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'studio-293583498-5253a';

let adminApp: App;
const firestoreInstances = new Map<string, Firestore>();

/**
 * Initializes and returns the Firebase Admin App instance.
 *
 * This function handles server-side Firebase initialization. It's designed to be
 * idempotent, meaning it will only initialize the app once.
 */
function createAdminApp(): App {
  if (getApps().some((app) => app.name === 'firebase-admin-app')) {
    return getApps().find((app) => app.name === 'firebase-admin-app')!;
  }

  try {
    let credential;
    try {
      // Explicitly load the service account key for local development if present.
      const fs = require('fs');
      const path = require('path');
      const serviceAccountPath = path.resolve(process.cwd(), 'service-account.json');
      if (fs.existsSync(serviceAccountPath)) {
        const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
        credential = cert(serviceAccount);
      }
    } catch (err) {
      // In production (Firebase App Hosting), the file won't exist.
      // Firebase will automatically use Application Default Credentials.
      console.log('service-account.json not found, falling back to Application Default Credentials.');
    }

    return initializeApp(
      {
        ...(credential ? { credential } : {}),
        projectId: DEFAULT_PROJECT_ID,
        storageBucket: DEFAULT_STORAGE_BUCKET,
      },
      'firebase-admin-app'
    );
  } catch (e: any) {
    console.error('Firebase Admin initialization failed. ' + e.message);
    throw e;
  }
}

function getConfiguredFirestore(app: App, databaseId?: string): Firestore {
  const key = databaseId || '(default)';
  const cached = firestoreInstances.get(key);
  if (cached) return cached;

  const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Already configured on hot-reload in dev
  }
  firestoreInstances.set(key, db);
  return db;
}

/**
 * Provides initialized Firebase Admin SDK services.
 *
 * @param databaseId Optional named database ID (e.g. 'comfeed' for demo sandbox)
 * @returns An object containing the Firestore instance and the Admin App itself.
 */
export function initializeAdminApp(databaseId?: string) {
  if (!adminApp) {
    adminApp = createAdminApp();
  }
  return {
    firestore: getConfiguredFirestore(adminApp, databaseId),
    adminApp,
  };
}

export function getAdminDb(communityId?: string, isDemo?: boolean) {
  if (!adminApp) {
    adminApp = createAdminApp();
  }
  const isDemoDb = isDemo || communityId === '9ayHMyZf4SRw2gof1AM9';
  return getConfiguredFirestore(adminApp, isDemoDb ? 'comfeed' : undefined);
}

/**
 * Safely finds leader/president user IDs for a community using ONLY single-field
 * Firestore queries so it never fails due to missing composite indexes.
 */
export async function findCommunityLeaderIds(
  firestore: Firestore,
  communityId: string,
  maxCount: number = 5
): Promise<string[]> {
  if (!communityId) return [];
  const leaderRoles = new Set(['leader', 'president', 'owner', 'admin', 'administrator']);
  const foundIds = new Set<string>();

  try {
    const usersRef = firestore.collection('users');

    try {
      const roleSnap = await usersRef
        .where(`communityRoles.${communityId}.role`, 'in', ['leader', 'president', 'owner', 'admin'])
        .limit(maxCount)
        .get();
      roleSnap.forEach((d) => foundIds.add(d.id));
    } catch {
      // Single-field map index might not exist in all DBs; fall through to homeCommunityId lookup
    }

    if (foundIds.size === 0) {
      const [homeSnap, primarySnap, legacySnap] = await Promise.all([
        usersRef.where('homeCommunityId', '==', communityId).limit(25).get().catch(() => null),
        usersRef.where('primaryHomeCommunityId', '==', communityId).limit(25).get().catch(() => null),
        usersRef.where('communityId', '==', communityId).limit(25).get().catch(() => null),
      ]);

      for (const snap of [homeSnap, primarySnap, legacySnap]) {
        if (!snap) continue;
        snap.forEach((docSnap) => {
          if (foundIds.size >= maxCount) return;
          const d = docSnap.data() || {};
          const r = String(d.role || '').toLowerCase();
          const cr = String(d.communityRoles?.[communityId]?.role || '').toLowerCase();
          if (leaderRoles.has(r) || leaderRoles.has(cr) || d.isLeader === true) {
            foundIds.add(docSnap.id);
          }
        });
      }
    }
  } catch (err) {
    console.warn('Non-fatal warning looking up community leaders:', err);
  }

  return Array.from(foundIds).slice(0, maxCount);
}
