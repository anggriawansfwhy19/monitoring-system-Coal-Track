import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const [rawNpp, rawEmail, rawName] = process.argv.slice(2);
const npp = rawNpp?.trim().toUpperCase();
const email = rawEmail?.trim().toLowerCase();
const name = rawName?.trim();
const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
const adminNpps = new Set(['B827994', 'B827995', 'B827996', 'ADM002']);
const useEmulators = Boolean(
  process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST,
);

if (!npp || !adminNpps.has(npp) || !email || !name || !projectId) {
  console.error('Set GOOGLE_CLOUD_PROJECT and use one of B827994, B827995, B827996, or ADM002: npm run bootstrap:admin -- <NPP> <email> <name>');
  process.exitCode = 1;
} else {
  const app = initializeApp({
    ...(useEmulators ? {} : { credential: applicationDefault() }),
    projectId,
  });
  const auth = getAuth(app);
  const db = getFirestore(app);

  try {
    const account = await auth.getUserByEmail(email);
    const employeeRef = db.collection('employees').doc(npp);
    const existing = await employeeRef.get();
    if (existing.exists && existing.data()?.uid && existing.data()?.uid !== account.uid) {
      throw new Error('NPP tersebut sudah terhubung ke akun Firebase yang berbeda.');
    }

    await auth.setCustomUserClaims(account.uid, { npp, role: 'ADMIN' });
    await employeeRef.set({
      npp,
      name,
      email,
      role: 'ADMIN',
      isActive: true,
      activationStatus: 'active',
      uid: account.uid,
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log(`Akun Admin ${npp} berhasil disiapkan.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Bootstrap Admin gagal.');
    process.exitCode = 1;
  }
}
