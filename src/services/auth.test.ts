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
  setDoc: vi.fn(),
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
  setDoc: firebaseMocks.setDoc,
  updateDoc: firebaseMocks.updateDoc,
}));
vi.mock('@/services/firebase', () => ({ auth: {}, db: {} }));

const ADMIN_UID = 'GsVQEw4WejTZlR40J31Uyl5qlE72';
const ADMIN_EMAIL = 'awannnnnnnn19@gmail.com';
const ADMIN_NAME = 'Anggriawan Sifa Wahyusesa';

function firebaseUser(overrides: Partial<FirebaseUser> = {}): FirebaseUser {
  return {
    uid: ADMIN_UID,
    email: ADMIN_EMAIL,
    getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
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

describe('Admin and Surveyor authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('provisions the configured Admin using the exact six-field profile and primary NPP', async () => {
    const user = firebaseUser();

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: 'B827994',
      uid: ADMIN_UID,
      name: ADMIN_NAME,
      role: 'admin',
    });

    expect(firebaseMocks.setDoc).toHaveBeenCalledWith(
      ['users', ADMIN_UID],
      {
        uid: ADMIN_UID,
        email: ADMIN_EMAIL,
        name: ADMIN_NAME,
        npp: 'B827994',
        role: 'admin',
        isActive: true,
      },
    );
    expect(firebaseMocks.getDoc).not.toHaveBeenCalled();
  });

  it('recognizes the configured Admin identity regardless of email casing or selected role tab', async () => {
    const user = firebaseUser({ email: ADMIN_EMAIL.toUpperCase() });
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user });

    await expect(signInWithEmail(ADMIN_EMAIL, 'password', 'SURVEYOR'))
      .resolves.toEqual({
        id: 'B827994',
        uid: ADMIN_UID,
        name: ADMIN_NAME,
        role: 'admin',
      });

    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledWith({}, ADMIN_EMAIL, 'password');
    expect(firebaseMocks.signOut).not.toHaveBeenCalled();
  });

  it('rejects the configured email when its UID differs', async () => {
    const user = firebaseUser({ uid: 'different-uid' });

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Identitas Admin tidak cocok');
    expect(firebaseMocks.setDoc).not.toHaveBeenCalled();
    expect(firebaseMocks.getDoc).not.toHaveBeenCalled();
  });

  it('rejects the configured UID when its email differs', async () => {
    const user = firebaseUser({ email: 'different@example.com' });

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Identitas Admin tidak cocok');
    expect(firebaseMocks.setDoc).not.toHaveBeenCalled();
    expect(firebaseMocks.getDoc).not.toHaveBeenCalled();
  });

  it('rejects a manual Admin profile with an NPP outside the allowlist', async () => {
    const user = firebaseUser({ uid: 'manual-admin', email: 'manual@example.com' });
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot({
      uid: user.uid,
      email: user.email,
      name: ADMIN_NAME,
      npp: 'INVALID',
      role: 'admin',
      isActive: true,
    }));

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Profil Admin tidak valid');
  });

  it('rejects an inactive manual Admin profile', async () => {
    const user = firebaseUser({ uid: 'manual-admin', email: 'manual@example.com' });
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot({
      uid: user.uid,
      email: user.email,
      name: ADMIN_NAME,
      npp: 'B827994',
      role: 'admin',
      isActive: false,
    }));

    await expect(loadAuthorizedUser(user)).rejects.toThrow('Profil Admin tidak valid');
  });

  it('accepts a valid manually provisioned Admin profile for an allowed NPP', async () => {
    const user = firebaseUser({ uid: 'manual-admin', email: 'manual@example.com' });
    firebaseMocks.getDoc.mockResolvedValueOnce(snapshot({
      uid: user.uid,
      email: user.email,
      name: ADMIN_NAME,
      npp: 'B827995',
      role: 'admin',
      isActive: true,
    }));

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: 'B827995',
      uid: user.uid,
      name: ADMIN_NAME,
      role: 'admin',
    });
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
      npp: 'B827994',
      name: 'Unexpected Admin',
      email: 'admin@example.com',
      password: 'long-enough-password',
    })).rejects.toThrow('NPP tersebut hanya dapat digunakan oleh akun Admin.');
    expect(firebaseMocks.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('continues to validate legacy employee claims and employee records', async () => {
    const user = firebaseUser({
      uid: 'legacy-admin',
      email: 'legacy-admin@example.com',
      getIdTokenResult: vi.fn().mockResolvedValue({
        claims: { npp: 'B827994', role: 'ADMIN' },
      }),
    });
    firebaseMocks.getDoc
      .mockResolvedValueOnce(snapshot(undefined))
      .mockResolvedValueOnce(snapshot({
        uid: user.uid,
        npp: 'B827994',
        name: ADMIN_NAME,
        email: user.email,
        role: 'ADMIN',
        isActive: true,
        activationStatus: 'active',
      }));

    await expect(loadAuthorizedUser(user)).resolves.toEqual({
      id: 'B827994',
      uid: user.uid,
      name: ADMIN_NAME,
      role: 'admin',
    });
  });
});
