import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  updateDoc,
} from 'firebase/firestore';
import type { Role, User } from '@/types';
import { auth, db } from '@/services/firebase';

type FirebaseRole = 'ADMIN' | 'SURVEYOR';
type LegacyEmployee = {
  npp: string;
  name: string;
  email?: string;
  role: FirebaseRole;
  isActive: boolean;
  activationStatus: string;
  uid: string;
};
type SurveyorProfile = {
  npp: string;
  name: string;
  email: string;
  role: 'surveyor';
};
type ManualAdminProfile = {
  uid: string;
  npp: string;
  name: string;
  email: string;
  role: 'admin';
  isActive: boolean;
};
type SurveyorDirectoryEntry = {
  uid: string;
  npp: string;
  name: string;
  role: 'surveyor';
  isActive: boolean;
};
const ADMIN_IDENTITIES = [
  { uid: 'CwDMcx2guUQ5JCAYEYZe4u6Qba92', email: 'andi.p@sucofindo.co.id', name: 'ANDI PRASETIO', npp: 'JP07327' },
  { uid: 'RjGn19VyaYTHMx3kDXtGSbljM422', email: 'm.ashar@sucofindo.co.id', name: 'MUHAMMAD ASHAR', npp: 'JP10362' },
  { uid: 'Fz4o33KHiae9PuOmhG6uiokldwI3', email: 'siti.n@sucofindo.co.id', name: 'SITI NUR AISYAH', npp: '22228' },
] as const;
const ADMIN_NPPS = new Set<string>(ADMIN_IDENTITIES.map(({ npp }) => npp));
const NPP_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
let surveyorRegistrationPending = false;

export function isSurveyorRegistrationPending(): boolean {
  return surveyorRegistrationPending;
}

function requireFirebase() {
  if (!auth || !db) throw new Error('Firebase belum dikonfigurasi. Lengkapi environment variables terlebih dahulu.');
  return { auth, db };
}

function toAppRole(role: FirebaseRole): Role {
  return role === 'ADMIN' ? 'admin' : 'surveyor';
}

function normalizedEmail(email: string | null): string {
  return email?.trim().toLowerCase() ?? '';
}

function configuredAdminIdentity(firebaseUser: FirebaseUser) {
  return ADMIN_IDENTITIES.find((identity) =>
    identity.uid === firebaseUser.uid &&
    identity.email === normalizedEmail(firebaseUser.email),
  );
}

function isConfiguredAdminIdentity(firebaseUser: FirebaseUser): boolean {
  return configuredAdminIdentity(firebaseUser) !== undefined;
}

function hasConfiguredAdminUidOrEmail(firebaseUser: FirebaseUser): boolean {
  return ADMIN_IDENTITIES.some((identity) =>
    identity.uid === firebaseUser.uid ||
    identity.email === normalizedEmail(firebaseUser.email),
  );
}

export async function loadAuthorizedUser(firebaseUser: FirebaseUser): Promise<User> {
  const { db: firestore } = requireFirebase();
  const identity = configuredAdminIdentity(firebaseUser);
  if (hasConfiguredAdminUidOrEmail(firebaseUser) && !identity) {
    throw new Error('Identitas Admin tidak cocok: pastikan UID dan email Auth sesuai dengan akun Admin yang dikonfigurasi.');
  }
  const profileSnapshot = await getDoc(doc(firestore, 'users', firebaseUser.uid));

  if (profileSnapshot.exists()) {
    const profileData = profileSnapshot.data();
    if (profileData.role === 'admin') {
      const profile = profileData as ManualAdminProfile;
      if (
        !identity ||
        profile.uid !== firebaseUser.uid ||
        profile.npp !== identity.npp ||
        profile.name !== identity.name ||
        profile.email !== identity.email ||
        profile.isActive !== true
      ) {
        throw new Error('Profil Admin tidak valid. UID, email, nama, NPP, role=admin, dan isActive=true harus sesuai daftar Admin.');
      }
      return { id: identity.npp, uid: firebaseUser.uid, name: identity.name, role: 'admin' };
    }
    if (identity) {
      throw new Error('Profil Admin tidak valid. Akun Admin harus memiliki role=admin.');
    }
    if (profileData.role !== 'surveyor') {
      throw new Error('Role users/{UID} tidak valid. Gunakan role=admin (huruf kecil) untuk Admin atau role=surveyor.');
    }

    const profile = profileData as SurveyorProfile;
    const directorySnapshot = await getDoc(doc(firestore, 'userDirectory', firebaseUser.uid));
    const directory = directorySnapshot.data() as SurveyorDirectoryEntry | undefined;
    if (
      typeof profile.npp !== 'string' ||
      !NPP_PATTERN.test(profile.npp) ||
      typeof profile.name !== 'string' ||
      typeof profile.email !== 'string' ||
      profile.email !== firebaseUser.email ||
      !directorySnapshot.exists() ||
      !directory ||
      directory.uid !== firebaseUser.uid ||
      directory.npp !== profile.npp ||
      directory.name !== profile.name ||
      directory.role !== profile.role ||
      directory.isActive !== true
    ) {
      throw new Error('Profil Surveyor tidak valid atau akun tidak aktif. Silakan hubungi Admin.');
    }
    return { id: profile.npp, uid: firebaseUser.uid, name: profile.name, role: 'surveyor' };
  }

  const token = await firebaseUser.getIdTokenResult();
  const npp = token.claims.npp;
  const tokenRole = token.claims.role;
  if (typeof npp !== 'string' || (tokenRole !== 'ADMIN' && tokenRole !== 'SURVEYOR')) {
    throw new Error(
      'Akun belum memiliki identitas atau role Firebase yang sah. Untuk Admin berbasis employees/{NPP}, dokumen saja belum cukup: jalankan bootstrap:admin agar custom claims npp dan role=ADMIN ditetapkan.',
    );
  }
  if (tokenRole === 'ADMIN' && (!identity || identity.npp !== npp)) {
    throw new Error('Akun Admin tidak termasuk dalam daftar UID, email, dan NPP yang diizinkan.');
  }
  if (identity && tokenRole !== 'ADMIN') {
    throw new Error('Role akun tidak sesuai dengan identitas Admin yang ditetapkan.');
  }
  if ((tokenRole === 'ADMIN') !== ADMIN_NPPS.has(npp)) {
    throw new Error('Role akun tidak sesuai dengan NPP yang ditetapkan.');
  }

  const employeeSnapshot = await getDoc(doc(firestore, 'employees', npp));
  const employee = employeeSnapshot.data() as LegacyEmployee | undefined;
  if (
    !employeeSnapshot.exists() ||
    !employee ||
    employee.uid !== firebaseUser.uid ||
    employee.npp !== npp ||
    !employee.isActive ||
    employee.activationStatus !== 'active' ||
    employee.role !== tokenRole ||
    (tokenRole === 'ADMIN' && (
      employee.email !== identity?.email ||
      employee.name !== identity?.name
    ))
  ) {
    throw new Error('Akun tidak aktif atau hak akses tidak berlaku. Silakan hubungi Admin.');
  }
  return { id: npp, uid: firebaseUser.uid, name: employee.name, role: toAppRole(employee.role) };
}

export async function signInWithEmail(
  email: string,
  password: string,
  expectedRole: FirebaseRole,
): Promise<User> {
  const { auth: firebaseAuth } = requireFirebase();
  const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password);
  const user = await loadAuthorizedUser(credential.user);
  if (user.role !== toAppRole(expectedRole) && !isConfiguredAdminIdentity(credential.user)) {
    await signOut(firebaseAuth);
    throw new Error(`Akun ini bukan akun ${expectedRole === 'ADMIN' ? 'Admin' : 'Surveyor'}.`);
  }
  return user;
}

export async function registerSurveyor(input: {
  npp: string;
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const { auth: firebaseAuth, db: firestore } = requireFirebase();
  const npp = input.npp.trim().toUpperCase();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!NPP_PATTERN.test(npp)) throw new Error('Format NPP tidak valid.');
  if (ADMIN_NPPS.has(npp)) throw new Error('NPP tersebut hanya dapat digunakan oleh akun Admin.');
  if (!name || name.length > 120) throw new Error('Nama wajib diisi dan maksimal 120 karakter.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Email tidak valid.');
  if (input.password.length < 10 || input.password.length > 128) {
    throw new Error('Password harus terdiri dari 10 sampai 128 karakter.');
  }

  surveyorRegistrationPending = true;
  try {
    const credential = await createUserWithEmailAndPassword(firebaseAuth, email, input.password);
    try {
      await updateProfile(credential.user, { displayName: name });
      await runTransaction(firestore, async (transaction) => {
        const nppIndexRef = doc(firestore, 'nppIndex', npp);
        const existingIndex = await transaction.get(nppIndexRef);
        if (existingIndex.exists()) throw new Error('NPP sudah terdaftar. Silakan masuk atau hubungi Admin.');

        transaction.set(doc(firestore, 'users', credential.user.uid), {
          name,
          email,
          npp,
          role: 'surveyor',
        });
        transaction.set(doc(firestore, 'userDirectory', credential.user.uid), {
          uid: credential.user.uid,
          name,
          npp,
          role: 'surveyor',
          isActive: true,
        });
        transaction.set(nppIndexRef, { uid: credential.user.uid });
      });
    } catch (error) {
      try {
        await deleteUser(credential.user);
      } catch (cleanupError) {
        throw new Error(
          `Profil gagal disimpan dan akun autentikasi tidak dapat dibersihkan. Hubungi Admin sebelum mencoba kembali. ${cleanupError instanceof Error ? cleanupError.message : ''}`,
        );
      }
      throw error;
    }

    return loadAuthorizedUser(credential.user);
  } finally {
    surveyorRegistrationPending = false;
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { auth: firebaseAuth } = requireFirebase();
  await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
}

export type SurveyorRecord = SurveyorDirectoryEntry;

export async function listSurveyors(): Promise<SurveyorRecord[]> {
  const { db: firestore } = requireFirebase();
  const snapshot = await getDocs(collection(firestore, 'userDirectory'));
  return snapshot.docs.map((userDoc) => ({
    ...(userDoc.data() as SurveyorDirectoryEntry),
    uid: userDoc.id,
  }));
}

export async function setSurveyorActive(uid: string, isActive: boolean): Promise<void> {
  const { db: firestore } = requireFirebase();
  await updateDoc(doc(firestore, 'userDirectory', uid), { isActive });
}
