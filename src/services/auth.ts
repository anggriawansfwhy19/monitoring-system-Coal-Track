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
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { Role, User } from '@/types';
import { auth, db } from '@/services/firebase';

type FirebaseRole = 'ADMIN' | 'SURVEYOR';
type LegacyEmployee = {
  npp: string;
  name: string;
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
const ADMIN_NPPS = new Set(['B827994', 'B827995', 'B827996']);
const AUTO_ADMIN_UID = 'GsVQEw4WejTZlR40J31Uyl5qlE72';
const AUTO_ADMIN_EMAIL = 'awannnnnnnn19@gmail.com';
const AUTO_ADMIN_NAME = 'Anggriawan Sifa Wahyusesa';
const AUTO_ADMIN_NPP = 'B827994';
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

function isConfiguredAdminIdentity(firebaseUser: FirebaseUser): boolean {
  return firebaseUser.uid === AUTO_ADMIN_UID &&
    normalizedEmail(firebaseUser.email) === AUTO_ADMIN_EMAIL;
}

export async function loadAuthorizedUser(firebaseUser: FirebaseUser): Promise<User> {
  const { db: firestore } = requireFirebase();
  if (firebaseUser.uid === AUTO_ADMIN_UID || normalizedEmail(firebaseUser.email) === AUTO_ADMIN_EMAIL) {
    if (!isConfiguredAdminIdentity(firebaseUser)) {
      throw new Error('Identitas Admin tidak cocok: pastikan UID dan email Auth sesuai dengan akun Admin yang dikonfigurasi.');
    }
    await setDoc(doc(firestore, 'users', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email: AUTO_ADMIN_EMAIL,
      name: AUTO_ADMIN_NAME,
      npp: AUTO_ADMIN_NPP,
      role: 'admin',
      isActive: true,
    });
    return { id: AUTO_ADMIN_NPP, uid: firebaseUser.uid, name: AUTO_ADMIN_NAME, role: 'admin' };
  }

  const profileSnapshot = await getDoc(doc(firestore, 'users', firebaseUser.uid));
  if (profileSnapshot.exists()) {
    const profileData = profileSnapshot.data();
    if (profileData.role === 'admin') {
      const profile = profileData as ManualAdminProfile;
      if (
        profile.uid !== firebaseUser.uid ||
        typeof profile.npp !== 'string' ||
        !ADMIN_NPPS.has(profile.npp) ||
        typeof profile.name !== 'string' ||
        profile.name.trim().length === 0 ||
        profile.name.length > 120 ||
        typeof profile.email !== 'string' ||
        profile.email !== firebaseUser.email ||
        profile.isActive !== true
      ) {
        throw new Error('Profil Admin tidak valid. Periksa users/{UID}: uid, npp yang diizinkan, name, email yang sama dengan Auth, role=admin, dan isActive=true.');
      }
      return { id: profile.npp, uid: firebaseUser.uid, name: profile.name, role: 'admin' };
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
    employee.role !== tokenRole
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
