import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAuthorizedUser, registerSurveyor, signInWithEmail } from './auth';
import type { User as FirebaseUser } from 'firebase/auth';

const firebaseMocks = vi.hoisted(() => ({
  collection: vi.fn((...parts: unknown[]) => parts),
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  doc: vi.fn((_db: unknown, ...parts: unknown[]) => parts),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  runTransaction: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateDoc: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: firebaseMocks.createUserWithEmailAndPassword,
  deleteUser: firebaseMocks.deleteUser,
  sendPasswordResetEmail: firebaseMocks.sendPasswordResetEmail,
  signInWithEmailAndPassword: firebaseMocks.signInWithEmailAndPassword,
  signOut: firebaseMocks.signOut,
  updateProfile: firebaseMocks.updateProfile,
}));
vi.mock('firebase/firestore', () => ({
  collection: firebaseMocks.collection,
  doc: firebaseMocks.doc,
  getDoc: firebaseMocks.getDoc,
  getDocs: firebaseMocks.getDocs,
  runTransaction: firebaseMocks.runTransaction,
  updateDoc: firebaseMocks.updateDoc,
}));
vi.mock('@/services/firebase', () => ({ auth: {}, db: {} }));

const ADMIN_IDENTITIES = [
  { uid: 'CwDMcx2guUQ5JCAYEYZe4u6Qba92', email: 'andi.p@sucofindo.co.id', name: 'ANDI PRASETIO', npp: 'JP07327' },
  { uid: 'RjGn19VyaYTHMx3kDXtGSbljM422', email: 'm.ashar@sucofindo.co.id', name: 'MUHAMMAD ASHAR', npp: 'JP10362' },
  { uid: 'Fz4o33KHiae9PuOmhG6uiokldwI3', email: 'siti.n@sucofindo.co.id', name: 'SITI NUR AISYAH', npp: '22228' },
] as const;
const [ADMIN_1, ADMIN_2] = ADMIN_IDENTITIES;

function firebaseUser(overrides: Partial<FirebaseUser> = {}, claims: Record<string, unknown> = {}): FirebaseUser {
  return {
    uid: ADMIN_1.uid,
    email: ADMIN_1.email,
    getIdTokenResult: vi.fn().mockResolvedValue({ claims }),
    ...overrides,
  } as FirebaseUser;
}

function snapshot(data: Record<string, unknown> | undefined) {
  return {
    exists: () => data !== undefined,
    data: () => data,
  };
}

function surveyorDocuments(uid = 'surveyor-uid', email = 'surveyor@example.com') {
  const profile = { npp: 'SURV001', name: 'Surveyor CoalTrack', email, role: 'surveyor' };
  const directory = {
    uid,
    npp: profile.npp,
    name: profile.name,
    role: 'surveyor',
    isActive: true,
  };
  firebaseMocks.getDoc
    .mockResolvedValueOnce(snapshot(profile))
    .mockResolvedValueOnce(snapshot(directory));
  return firebaseUser({ uid, email });
}

function adminProfile(identity: typeof ADMIN_IDENTITIES[number]) {
  return {
    uid: identity.uid,
    email: identity.email,
    name: identity.name,
    npp: identity.npp,
    role: 'admin',
    isActive: true,
  };
}

describe('Admin and Surveyor authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(ADMIN_IDENTITIES)('accepts only the exact profile for Admin $npp', async (identity) => {
    const user = firebaseUser(identity);
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot(adminProfile(identity)));

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: identity.npp,
      uid: identity.uid,
      name: identity.name,
      role: 'admin',
    });
  });

  it('recognizes a configured Admin identity regardless of selected role tab', async () => {
    const user = firebaseUser();
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot(adminProfile(ADMIN_1)));
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user });

    await expect(signInWithEmail(ADMIN_1.email, 'password', 'SURVEYOR'))
      .resolves.toEqual({
        id: ADMIN_1.npp,
        uid: ADMIN_1.uid,
        name: ADMIN_1.name,
        role: 'admin',
      });

    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledWith({}, ADMIN_1.email, 'password');
    expect(firebaseMocks.signOut).not.toHaveBeenCalled();
  });

  it('rejects a configured email when its Firebase UID differs', async () => {
    const user = firebaseUser({ uid: 'different-uid' });

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Identitas Admin tidak cocok');
  });

  it('rejects a configured UID when its email differs', async () => {
    const user = firebaseUser({ email: 'different@example.com' });

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Identitas Admin tidak cocok');
  });

  it.each([
    ['UID', { uid: 'unlisted-uid' }],
    ['email', { email: 'unlisted@example.com' }],
    ['name', { name: 'Other Name' }],
    ['NPP', { npp: 'B827994' }],
    ['role', { role: 'surveyor' }],
    ['active status', { isActive: false }],
  ])('rejects an Admin profile with a mismatched %s', async (_field, override) => {
    const user = firebaseUser();
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot({
      ...adminProfile(ADMIN_1),
      ...override,
    }));

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Profil Admin tidak valid');
  });

  it('rejects an Admin claim that uses a legacy UID, email, or NPP', async () => {
    const user = firebaseUser(
      { uid: 'GsVQEw4WejTZlR40J31Uyl5qlE72', email: 'awannnnnnnn19@gmail.com' },
      { npp: 'B827994', role: 'ADMIN' },
    );
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot(undefined));

    await expect(loadAuthorizedUser(user)).rejects.toThrow('tidak termasuk dalam daftar UID');
  });

  it('validates Admin UID, email, NPP, role, and activation on legacy employee records', async () => {
    const user = firebaseUser(ADMIN_2, { npp: ADMIN_2.npp, role: 'ADMIN' });
    firebaseMocks.getDoc
      .mockResolvedValueOnce(snapshot(undefined))
      .mockResolvedValueOnce(snapshot({
        uid: ADMIN_2.uid,
        npp: ADMIN_2.npp,
        name: ADMIN_2.name,
        email: ADMIN_2.email,
        role: 'ADMIN',
        isActive: true,
        activationStatus: 'active',
      }));

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: ADMIN_2.npp,
      uid: ADMIN_2.uid,
      name: ADMIN_2.name,
      role: 'admin',
    });
  });

  it.each([
    ['UID', { uid: 'other-uid' }],
    ['email', { email: 'other@example.com' }],
    ['name', { name: 'Other Admin' }],
    ['NPP', { npp: ADMIN_1.npp }],
    ['role', { role: 'SURVEYOR' }],
    ['active status', { isActive: false }],
    ['activation status', { activationStatus: 'disabled' }],
  ])('rejects a legacy Admin record with mismatched %s', async (_field, override) => {
    const user = firebaseUser(ADMIN_2, { npp: ADMIN_2.npp, role: 'ADMIN' });
    firebaseMocks.getDoc
      .mockResolvedValueOnce(snapshot(undefined))
      .mockResolvedValueOnce(snapshot({
        uid: ADMIN_2.uid,
        npp: ADMIN_2.npp,
        name: ADMIN_2.name,
        email: ADMIN_2.email,
        role: 'ADMIN',
        isActive: true,
        activationStatus: 'active',
        ...override,
      }));

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Akun tidak aktif');
  });

  it('continues to authenticate valid Surveyor profiles', async () => {
    const user = surveyorDocuments();
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user });

    await expect(signInWithEmail('surveyor@example.com', 'password', 'SURVEYOR'))
      .resolves.toEqual({
        id: 'SURV001',
        uid: user.uid,
        name: 'Surveyor CoalTrack',
        role: 'surveyor',
      });
    expect(firebaseMocks.signOut).not.toHaveBeenCalled();
  });

  it('does not let a Surveyor enter through the Admin login mode', async () => {
    const user = surveyorDocuments();
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user });

    await expect(signInWithEmail('surveyor@example.com', 'password', 'ADMIN'))
      .rejects.toThrow('Akun ini bukan akun Admin.');
    expect(firebaseMocks.signOut).toHaveBeenCalledWith({});
  });

  it('does not allow public Surveyor registration to reserve an Admin NPP', async () => {
    await expect(registerSurveyor({
      npp: ADMIN_1.npp,
      name: 'Unexpected Admin',
      email: 'admin@example.com',
      password: 'long-enough-password',
    })).rejects.toThrow('NPP tersebut hanya dapat digunakan oleh akun Admin.');
    expect(firebaseMocks.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('continues to validate legacy employee claims and employee records', async () => {
    const user = firebaseUser({
      uid: 'surveyor-uid',
      email: 'surveyor@example.com',
    }, { npp: 'SURV001', role: 'SURVEYOR' });
    const employee = { uid: user.uid, npp: 'SURV001', name: 'Legacy Surveyor', role: 'SURVEYOR', isActive: true, activationStatus: 'active' };
    firebaseMocks.getDoc
      .mockResolvedValueOnce(snapshot(undefined))
      .mockResolvedValueOnce(snapshot(employee));

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: 'SURV001',
      uid: user.uid,
      name: 'Legacy Surveyor',
      role: 'surveyor',
    });
  });
});
