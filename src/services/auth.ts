import { httpsCallable } from 'firebase/functions';
import { doc, getDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword, type User as FirebaseUser } from 'firebase/auth';
import type { Role, User } from '@/types';
import { auth, db, functions } from '@/services/firebase';

type FirebaseRole = 'ADMIN' | 'SURVEYOR';
type Employee = { npp: string; name: string; role: FirebaseRole; isActive: boolean; activationStatus: string; uid: string };
const ADMIN_NPPS = new Set(['B827994', 'B827995', 'B827996']);

function requireFirebase() {
  if (!auth || !db || !functions) throw new Error('Firebase belum dikonfigurasi. Lengkapi environment variables terlebih dahulu.');
  return { auth, db, functions };
}

function toAppRole(role: FirebaseRole): Role {
  return role === 'ADMIN' ? 'admin' : 'surveyor';
}

async function signInFromCallable(
  firebaseAuth: NonNullable<typeof auth>,
  result: { email?: string },
  password: string,
) {
  if (!result.email) throw new Error('Layanan autentikasi tidak mengembalikan email akun.');
  return signInWithEmailAndPassword(firebaseAuth, result.email, password);
}

export async function loadAuthorizedUser(firebaseUser: FirebaseUser): Promise<User> {
  const { db: firestore } = requireFirebase();
  const token = await firebaseUser.getIdTokenResult();
  const npp = token.claims.npp;
  const tokenRole = token.claims.role;
  if (typeof npp !== 'string' || (tokenRole !== 'ADMIN' && tokenRole !== 'SURVEYOR')) {
    throw new Error('Akun tidak memiliki identitas atau role yang sah.');
  }
  if ((tokenRole === 'ADMIN') !== ADMIN_NPPS.has(npp)) {
    throw new Error('Role akun tidak sesuai dengan NPP yang ditetapkan.');
  }

  const employeeSnapshot = await getDoc(doc(firestore, 'employees', npp));
  const employee = employeeSnapshot.data() as Employee | undefined;
  if (
    !employeeSnapshot.exists() ||
    !employee ||
    employee.uid !== firebaseUser.uid ||
    employee.npp !== npp ||
    !employee.isActive ||
    employee.activationStatus !== 'active' ||
    employee.role !== tokenRole
  ) {
    throw new Error('Akun tidak aktif atau hak akses telah berubah. Silakan hubungi Admin.');
  }
  return { id: npp, uid: firebaseUser.uid, name: employee.name, role: toAppRole(employee.role) };
}

export async function signInWithNpp(
  npp: string,
  password: string,
  expectedRole: FirebaseRole,
): Promise<User> {
  const { auth: firebaseAuth, functions: cloudFunctions } = requireFirebase();
  const signIn = httpsCallable<
    { npp: string; password: string; expectedRole: FirebaseRole },
    { email: string }
  >(cloudFunctions, 'signInWithNpp');
  const result = await signIn({ npp: npp.trim().toUpperCase(), password, expectedRole });
  const credential = await signInFromCallable(firebaseAuth, result.data, password);
  return loadAuthorizedUser(credential.user);
}

export async function activateEmployee(npp: string, activationCode: string, password: string): Promise<User> {
  const { auth: firebaseAuth, functions: cloudFunctions } = requireFirebase();
  const activate = httpsCallable<
    { npp: string; activationCode: string; password: string },
    { email: string }
  >(cloudFunctions, 'activateEmployee');
  const result = await activate({ npp: npp.trim().toUpperCase(), activationCode: activationCode.trim(), password });
  const credential = await signInFromCallable(firebaseAuth, result.data, password);
  return loadAuthorizedUser(credential.user);
}

export async function registerSurveyor(input: {
  npp: string;
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const { auth: firebaseAuth, functions: cloudFunctions } = requireFirebase();
  const register = httpsCallable<typeof input, { email: string }>(cloudFunctions, 'registerSurveyor');
  const result = await register({
    ...input,
    npp: input.npp.trim().toUpperCase(),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
  });
  const credential = await signInFromCallable(firebaseAuth, result.data, input.password);
  return loadAuthorizedUser(credential.user);
}

export async function requestPasswordReset(npp: string): Promise<void> {
  const { functions: cloudFunctions } = requireFirebase();
  const reset = httpsCallable<{ npp: string }, { accepted: boolean }>(cloudFunctions, 'requestPasswordReset');
  await reset({ npp: npp.trim().toUpperCase() });
}

export type EmployeeRecord = {
  npp: string;
  name: string;
  email: string;
  role: FirebaseRole;
  isActive: boolean;
  activationStatus: 'pending' | 'active' | 'disabled';
};

export async function listEmployees(): Promise<EmployeeRecord[]> {
  const { functions: cloudFunctions } = requireFirebase();
  const list = httpsCallable<void, { employees: EmployeeRecord[] }>(cloudFunctions, 'listEmployees');
  return (await list()).data.employees;
}

export async function createEmployee(input: Omit<EmployeeRecord, 'isActive' | 'activationStatus'>): Promise<string> {
  const { functions: cloudFunctions } = requireFirebase();
  const create = httpsCallable<typeof input, { activationCode: string }>(cloudFunctions, 'createEmployee');
  return (await create(input)).data.activationCode;
}

export async function updateEmployee(
  npp: string,
  updates: { role?: FirebaseRole; isActive?: boolean },
): Promise<void> {
  const { functions: cloudFunctions } = requireFirebase();
  const update = httpsCallable<{ npp: string; updates: typeof updates }, { updated: boolean }>(
    cloudFunctions,
    'updateEmployee',
  );
  await update({ npp, updates });
}
