import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { applicationDefault, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

const runtimeProjectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || '';
const runningInEmulator = process.env.FUNCTIONS_EMULATOR === 'true'
  || runtimeProjectId.startsWith('demo-')
  || Boolean(process.env.IDENTITY_AUTH_EMULATOR_HOST);
const app = getApps().length
  ? getApp()
  : initializeApp(
    runningInEmulator
      ? { projectId: process.env.GCLOUD_PROJECT }
      : { credential: applicationDefault() },
  );
const auth = getAuth(app);
const db = getFirestore(app);
const REGION = 'asia-southeast2';
const NPP_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
const ADMIN_IDENTITIES = [
  { uid: 'CwDMcx2guUQ5JCAYEYZe4u6Qba92', email: 'andi.p@sucofindo.co.id', name: 'ANDI PRASETIO', npp: 'JP07327' },
  { uid: 'RjGn19VyaYTHMx3kDXtGSbljM422', email: 'm.ashar@sucofindo.co.id', name: 'MUHAMMAD ASHAR', npp: 'JP10362' },
  { uid: 'Fz4o33KHiae9PuOmhG6uiokldwI3', email: 'siti.n@sucofindo.co.id', name: 'SITI NUR AISYAH', npp: '22228' },
] as const;
const ADMIN_NPPS = new Set<string>(ADMIN_IDENTITIES.map(({ npp }) => npp));
type EmployeeRole = 'ADMIN' | 'SURVEYOR';
type EmployeeData = {
  npp: string;
  name: string;
  email: string;
  role: EmployeeRole;
  isActive: boolean;
  activationStatus: 'pending' | 'activating' | 'active' | 'disabled';
  activationCodeHash?: string;
  uid?: string;
};

function configuredAdminForNpp(npp: string) {
  return ADMIN_IDENTITIES.find((identity) => identity.npp === npp);
}

function isConfiguredAdminRecord(employee: EmployeeData, npp: string): boolean {
  const identity = configuredAdminForNpp(npp);
  return Boolean(identity)
    && employee.uid === identity?.uid
    && employee.npp === identity?.npp
    && employee.email === identity?.email
    && employee.name === identity?.name
    && employee.role === 'ADMIN';
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Data yang dikirim tidak valid.');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, maximum = 160): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maximum) {
    throw new HttpsError('invalid-argument', `${label} wajib diisi.`);
  }
  return value.trim();
}

function passwordValue(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 128) {
    throw new HttpsError('invalid-argument', 'Password tidak valid.');
  }
  return value;
}

function nppValue(value: unknown): string {
  const npp = text(value, 'NPP', 20).toUpperCase();
  if (!NPP_PATTERN.test(npp)) throw new HttpsError('invalid-argument', 'Format NPP tidak valid.');
  return npp;
}

function roleValue(value: unknown): EmployeeRole {
  if (value !== 'ADMIN' && value !== 'SURVEYOR') {
    throw new HttpsError('invalid-argument', 'Role tidak valid.');
  }
  return value;
}

function apiKey(): string {
  const key = process.env.IDENTITY_TOOLKIT_API_KEY;
  if (!key || key.startsWith('your-')) {
    throw new HttpsError('failed-precondition', 'IDENTITY_TOOLKIT_API_KEY belum dikonfigurasi pada Cloud Functions.');
  }
  return key;
}

function codeHash(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function validCode(storedHash: string | undefined, providedCode: string): boolean {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(codeHash(providedCode), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function requireAdmin(request: CallableRequest<unknown>): Promise<EmployeeData> {
  const identity = request.auth;
  const configuredIdentity = typeof identity?.token.npp === 'string'
    ? configuredAdminForNpp(identity.token.npp)
    : undefined;
  if (
    !identity ||
    identity.token.role !== 'ADMIN' ||
    typeof identity.token.npp !== 'string' ||
    !configuredIdentity ||
    configuredIdentity.uid !== identity.uid ||
    configuredIdentity.email !== identity.token.email
  ) {
    throw new HttpsError('permission-denied', 'Tindakan ini hanya dapat dilakukan Admin.');
  }
  const snapshot = await db.collection('employees').doc(identity.token.npp).get();
  const employee = snapshot.data() as EmployeeData | undefined;
  if (
    !employee ||
    employee.uid !== configuredIdentity.uid ||
    employee.npp !== configuredIdentity.npp ||
    employee.email !== configuredIdentity.email ||
    employee.name !== configuredIdentity.name ||
    !employee.isActive ||
    employee.activationStatus !== 'active' ||
    employee.role !== 'ADMIN'
  ) {
    throw new HttpsError('permission-denied', 'Akun Admin tidak aktif atau hak akses tidak berlaku.');
  }
  return employee;
}

async function authPasswordRequest(body: {
  email: string;
  password?: string;
  returnSecureToken?: boolean;
  requestType?: 'PASSWORD_RESET';
}): Promise<Response> {
  const emulatorHost = process.env.IDENTITY_AUTH_EMULATOR_HOST
    || process.env.FIREBASE_AUTH_EMULATOR_HOST
    || (runningInEmulator ? '127.0.0.1:9099' : null);
  const authApi = emulatorHost
    ? `${emulatorHost.startsWith('http') ? emulatorHost : `http://${emulatorHost}`}/identitytoolkit.googleapis.com/v1`
    : 'https://identitytoolkit.googleapis.com/v1';
  return fetch(
    `${authApi}/accounts:${body.requestType === 'PASSWORD_RESET' ? 'sendOobCode' : 'signInWithPassword'}?key=${encodeURIComponent(apiKey())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    },
  );
}

export const signInWithNpp = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const data = record(request.data);
  const npp = nppValue(data.npp);
  const password = passwordValue(data.password);
  const expectedRole = roleValue(data.expectedRole);
  const employeeSnapshot = await db.collection('employees').doc(npp).get();
  const employee = employeeSnapshot.data() as EmployeeData | undefined;
  if (!employee || !employee.isActive || employee.activationStatus !== 'active' || !employee.uid) {
    throw new HttpsError('unauthenticated', 'NPP atau password tidak valid, atau akun tidak aktif.');
  }
  if (
    (ADMIN_NPPS.has(npp) && !isConfiguredAdminRecord(employee, npp)) ||
    (!ADMIN_NPPS.has(npp) && employee.role === 'ADMIN')
  ) {
    throw new HttpsError('permission-denied', 'Identitas Admin tidak sesuai daftar UID, email, nama, dan NPP yang diizinkan.');
  }

  let response: Response;
  try {
    response = await authPasswordRequest({ email: employee.email, password, returnSecureToken: true });
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    const emulatorHost = process.env.IDENTITY_AUTH_EMULATOR_HOST
      || process.env.FIREBASE_AUTH_EMULATOR_HOST
      || (runningInEmulator ? '127.0.0.1:9099' : 'production Identity Toolkit');
    logger.error('NPP login failed while contacting Firebase Authentication', { npp, emulatorHost, error });
    const detail = runningInEmulator && error instanceof Error ? ` (${error.message})` : '';
    throw new HttpsError('unavailable', `Layanan autentikasi sedang tidak dapat dihubungi${detail}.`);
  }
  const result = await response.json() as { localId?: string };
  if (!response.ok || result.localId !== employee.uid) {
    throw new HttpsError('unauthenticated', 'NPP atau password tidak valid, atau akun tidak aktif.');
  }

  if ((ADMIN_NPPS.has(npp) && employee.role !== 'ADMIN') || (!ADMIN_NPPS.has(npp) && employee.role === 'ADMIN')) {
    throw new HttpsError('permission-denied', 'Role akun tidak sesuai dengan NPP yang ditetapkan.');
  }
  if (employee.role !== expectedRole) {
    throw new HttpsError('failed-precondition', 'Jenis login tidak sesuai dengan role akun ini.');
  }

  const account = await auth.getUser(employee.uid);
  if (account.disabled) throw new HttpsError('unauthenticated', 'NPP atau password tidak valid, atau akun tidak aktif.');
  await auth.setCustomUserClaims(employee.uid, { npp, role: employee.role });
  return { email: employee.email };
});

export const activateEmployee = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const data = record(request.data);
  const npp = nppValue(data.npp);
  const activationCode = text(data.activationCode, 'Kode aktivasi', 128);
  const password = passwordValue(data.password);
  if (password.length < 10) throw new HttpsError('invalid-argument', 'Password minimal 10 karakter.');

  const employeeRef = db.collection('employees').doc(npp);
  const activationAttempt = randomBytes(16).toString('hex');
  const employee = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(employeeRef);
    const current = snapshot.data() as EmployeeData | undefined;
    if (
      !current ||
      !current.isActive ||
      current.activationStatus !== 'pending' ||
      !current.uid ||
      (ADMIN_NPPS.has(npp) && current.role !== 'ADMIN') ||
      (!ADMIN_NPPS.has(npp) && current.role === 'ADMIN') ||
      (ADMIN_NPPS.has(npp) && !isConfiguredAdminRecord(current, npp)) ||
      !validCode(current.activationCodeHash, activationCode)
    ) {
      throw new HttpsError('failed-precondition', 'NPP atau kode aktivasi tidak valid.');
    }
    transaction.update(employeeRef, {
      activationStatus: 'activating',
      activationAttempt,
      activationStartedAt: FieldValue.serverTimestamp(),
    });
    return current;
  });
  const employeeUid = employee.uid;
  if (!employeeUid) throw new HttpsError('failed-precondition', 'Akun Auth pegawai belum disiapkan Admin.');

  let activationStep = 'update-auth-user';
  try {
    await auth.updateUser(employeeUid, { password, disabled: false });
    activationStep = 'set-role-claims';
    await auth.setCustomUserClaims(employeeUid, { npp, role: employee.role });
    activationStep = 'save-employee-profile';
    await employeeRef.update({
      activationStatus: 'active',
      activatedAt: FieldValue.serverTimestamp(),
      activationCodeHash: FieldValue.delete(),
      activationAttempt: FieldValue.delete(),
      activationStartedAt: FieldValue.delete(),
    });
    return { email: employee.email };
  } catch (error) {
    logger.error('Employee activation failed', { npp, step: activationStep, error });
    try {
      await auth.updateUser(employeeUid, { disabled: true });
      await employeeRef.update({
        activationStatus: 'pending',
        activationAttempt: FieldValue.delete(),
        activationStartedAt: FieldValue.delete(),
      });
    } catch (rollbackError) {
      logger.error('Employee activation rollback failed', { npp, error: rollbackError });
    }
    throw new HttpsError(
      'internal',
      `Aktivasi gagal pada tahap ${activationStep}. Periksa log Cloud Functions atau coba kembali.`,
    );
  }
});

export const registerSurveyor = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const data = record(request.data);
  const npp = nppValue(data.npp);
  if (ADMIN_NPPS.has(npp)) {
    throw new HttpsError('permission-denied', 'NPP tersebut hanya dapat disiapkan sebagai akun Admin oleh operator tepercaya.');
  }
  const name = text(data.name, 'Nama', 120);
  const email = text(data.email, 'Email', 254).toLowerCase();
  const password = passwordValue(data.password);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Email tidak valid.');
  }
  if (password.length < 10) {
    throw new HttpsError('invalid-argument', 'Password minimal 10 karakter.');
  }

  const employeeRef = db.collection('employees').doc(npp);
  if ((await employeeRef.get()).exists) {
    throw new HttpsError('already-exists', 'NPP sudah terdaftar. Silakan masuk atau hubungi Admin.');
  }

  let authUser: Awaited<ReturnType<typeof auth.createUser>>;
  try {
    authUser = await auth.createUser({ email, password, displayName: name, disabled: false });
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
    }
    throw error;
  }

  let profileCreated = false;
  try {
    await employeeRef.create({
      npp,
      name,
      email,
      role: 'SURVEYOR',
      isActive: true,
      activationStatus: 'active',
      uid: authUser.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    profileCreated = true;
    await auth.setCustomUserClaims(authUser.uid, { npp, role: 'SURVEYOR' });
  } catch (error) {
    if (profileCreated) {
      try {
        await employeeRef.delete();
      } catch (cleanupError) {
        logger.error('Failed to remove incomplete Surveyor profile', { npp, error: cleanupError });
      }
    }
    try {
      await auth.deleteUser(authUser.uid);
    } catch (cleanupError) {
      logger.error('Failed to remove incomplete Surveyor Auth account', { npp, error: cleanupError });
    }
    if ((error as { code?: number | string }).code === 6 || (error as { code?: string }).code === 'already-exists') {
      throw new HttpsError('already-exists', 'NPP sudah terdaftar. Silakan masuk atau hubungi Admin.');
    }
    logger.error('Surveyor registration failed while saving profile', { npp, error });
    throw new HttpsError('internal', 'Pendaftaran gagal disimpan. Silakan coba kembali.');
  }

  return { email };
});

export const requestPasswordReset = onCall({ region: REGION, maxInstances: 20 }, async (request) => {
  const npp = nppValue(record(request.data).npp);
  const snapshot = await db.collection('employees').doc(npp).get();
  const employee = snapshot.data() as EmployeeData | undefined;
  if (!employee || !employee.isActive || employee.activationStatus !== 'active') return { accepted: true };

  let response: Response;
  try {
    response = await authPasswordRequest({ requestType: 'PASSWORD_RESET', email: employee.email });
  } catch {
    throw new HttpsError('unavailable', 'Layanan reset password sedang tidak dapat dihubungi.');
  }
  if (!response.ok) throw new HttpsError('unavailable', 'Email reset password tidak dapat dikirim. Silakan hubungi Admin.');
  return { accepted: true };
});

export const createEmployee = onCall({ region: REGION }, async (request) => {
  await requireAdmin(request);
  const data = record(request.data);
  const npp = nppValue(data.npp);
  const name = text(data.name, 'Nama', 120);
  const email = text(data.email, 'Email', 254).toLowerCase();
  const role = roleValue(data.role);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'Email tidak valid.');
  if (role === 'ADMIN' || ADMIN_NPPS.has(npp)) {
    throw new HttpsError('permission-denied', 'Admin hanya dapat disiapkan untuk tiga identitas yang telah ditetapkan melalui bootstrap tepercaya.');
  }

  const duplicateEmail = await db.collection('employees').where('email', '==', email).limit(1).get();
  if (!duplicateEmail.empty && duplicateEmail.docs[0].id !== npp) {
    throw new HttpsError('already-exists', 'Email sudah digunakan oleh pegawai lain.');
  }

  const activationCode = randomBytes(18).toString('base64url');
  const employeeRef = db.collection('employees').doc(npp);
  if ((await employeeRef.get()).exists) throw new HttpsError('already-exists', 'NPP sudah terdaftar.');
  const authUser = await auth.createUser({
    email,
    password: randomBytes(32).toString('base64url'),
    displayName: name,
    disabled: true,
  });
  try {
    await employeeRef.create({
      npp,
      name,
      email,
      role,
      isActive: true,
      activationStatus: 'pending',
      activationCodeHash: codeHash(activationCode),
      uid: authUser.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    await auth.deleteUser(authUser.uid);
    if ((error as { code?: number }).code === 6) throw new HttpsError('already-exists', 'NPP sudah terdaftar.');
    throw error;
  }
  return { activationCode };
});

export const listEmployees = onCall({ region: REGION }, async (request) => {
  await requireAdmin(request);
  const snapshot = await db.collection('employees').orderBy('npp').get();
  const employees = snapshot.docs.map((employee) => {
    const data = employee.data() as EmployeeData;
    return {
      npp: data.npp,
      name: data.name,
      email: data.email,
      role: data.role,
      isActive: data.isActive,
      activationStatus: data.activationStatus === 'activating'
        ? 'pending'
        : data.activationStatus === 'active' && !data.isActive ? 'disabled' : data.activationStatus,
    };
  });
  return { employees };
});

export const updateEmployee = onCall({ region: REGION }, async (request) => {
  const admin = await requireAdmin(request);
  const data = record(request.data);
  const npp = nppValue(data.npp);
  const updates = record(data.updates);
  const nextRole = updates.role === undefined ? undefined : roleValue(updates.role);
  const nextIsActive = updates.isActive;
  if (nextIsActive !== undefined && typeof nextIsActive !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Status akun tidak valid.');
  }
  if (nextRole === undefined && nextIsActive === undefined) {
    throw new HttpsError('invalid-argument', 'Tidak ada perubahan untuk disimpan.');
  }
  if (nextRole === 'ADMIN' && !ADMIN_NPPS.has(npp)) {
    throw new HttpsError('permission-denied', 'Role Admin hanya tersedia untuk tiga NPP yang ditetapkan.');
  }
  if (nextRole === 'SURVEYOR' && ADMIN_NPPS.has(npp)) {
    throw new HttpsError('failed-precondition', 'NPP ini dicadangkan khusus untuk role Admin.');
  }
  if (admin.npp === npp && (nextRole !== undefined && nextRole !== 'ADMIN' || nextIsActive === false)) {
    throw new HttpsError('failed-precondition', 'Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri.');
  }

  const employeeRef = db.collection('employees').doc(npp);
  const snapshot = await employeeRef.get();
  const employee = snapshot.data() as EmployeeData | undefined;
  if (!employee) throw new HttpsError('not-found', 'Pegawai tidak ditemukan.');
  if (ADMIN_NPPS.has(npp) && !isConfiguredAdminRecord(employee, npp)) {
    throw new HttpsError('failed-precondition', 'Profil Admin tidak sesuai dengan identitas yang ditetapkan.');
  }
  const resultingRole = nextRole ?? employee.role;
  const resultingActive = nextIsActive ?? employee.isActive;
  if (resultingRole === 'ADMIN' && !ADMIN_NPPS.has(npp)) {
    throw new HttpsError('permission-denied', 'Role Admin hanya tersedia untuk tiga NPP yang ditetapkan.');
  }
  if (ADMIN_NPPS.has(npp) && resultingRole !== 'ADMIN') {
    throw new HttpsError('failed-precondition', 'NPP ini dicadangkan khusus untuk role Admin.');
  }
  if (employee.role === 'ADMIN' && employee.isActive && (resultingRole !== 'ADMIN' || !resultingActive)) {
    const admins = await db.collection('employees')
      .where('role', '==', 'ADMIN')
      .where('isActive', '==', true)
      .get();
    if (admins.size <= 1) throw new HttpsError('failed-precondition', 'Setidaknya satu Admin aktif harus dipertahankan.');
  }

  await employeeRef.update({
    ...(nextRole ? { role: nextRole } : {}),
    ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
    ...(!resultingActive && employee.activationStatus === 'active' ? { activationStatus: 'disabled' } : {}),
    ...(resultingActive && employee.activationStatus === 'disabled' ? { activationStatus: 'active' } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (employee.uid) {
    const activeAccount = resultingActive && employee.activationStatus === 'active';
    await auth.updateUser(employee.uid, { disabled: !activeAccount });
    if (activeAccount) await auth.setCustomUserClaims(employee.uid, { npp, role: resultingRole });
    await auth.revokeRefreshTokens(employee.uid);
  }
  return { updated: true };
});
