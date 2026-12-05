import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const [rawNpp, rawEmail, rawName] = process.argv.slice(2);
const npp = rawNpp?.trim().toUpperCase();
const email = rawEmail?.trim().toLowerCase();
const name = rawName?.trim();
const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
const admins = [
  { uid: 'CwDMcx2guUQ5JCAYEYZe4u6Qba92', email: 'andi.p@sucofindo.co.id', name: 'ANDI PRASETIO', npp: 'JP07327' },
  { uid: 'RjGn19VyaYTHMx3kDXtGSbljM422', email: 'm.ashar@sucofindo.co.id', name: 'MUHAMMAD ASHAR', npp: 'JP10362' },
  { uid: 'Fz4o33KHiae9PuOmhG6uiokldwI3', email: 'siti.n@sucofindo.co.id', name: 'SITI NUR AISYAH', npp: '22228' },
];
const admin = admins.find((identity) =>
  identity.npp === npp && identity.email === email && identity.name === name,
);
const useEmulators = Boolean(
  process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST,
);

if (!admin || !projectId) {
  console.error('Set GOOGLE_CLOUD_PROJECT and use the exact NPP, email, and name of one of the three configured Admins.');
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
    if (account.uid !== admin.uid || account.email?.toLowerCase() !== admin.email) {
      throw new Error('UID atau email akun Firebase Authentication tidak sesuai dengan identitas Admin yang ditetapkan.');
    }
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
