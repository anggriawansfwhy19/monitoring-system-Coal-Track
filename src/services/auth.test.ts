import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAuthorizedUser, signInWithEmail } from './auth';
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

describe('loadAuthorizedUser Admin provisioning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates or repairs the configured Admin profile with a merge write', async () => {
    const firebaseUser = {
      uid: 'GsVQEw4WejTZlR4OJ31Uyl5qlE72',
      email: 'awannnnnnnnn19@gmail.com',
    } as FirebaseUser;

    await expect(loadAuthorizedUser(firebaseUser)).resolves.toEqual({
      id: 'ADM002',
      uid: firebaseUser.uid,
      name: 'Anggriawan Sifa Wahyusesa',
      role: 'admin',
    });

    expect(firebaseMocks.setDoc).toHaveBeenCalledWith(
      ['users', firebaseUser.uid],
      {
        uid: firebaseUser.uid,
        email: 'awannnnnnnnn19@gmail.com',
        name: 'Anggriawan Sifa Wahyusesa',
        npp: 'ADM002',
        role: 'admin',
        isActive: true,
      },
      { merge: true },
    );
    expect(firebaseMocks.getDoc).not.toHaveBeenCalled();
  });

  it('recognizes the configured Admin identity regardless of email casing or selected role tab', async () => {
    const firebaseUser = {
      uid: 'GsVQEw4WejTZlR4OJ31Uyl5qlE72',
      email: 'Awannnnnnnnn19@GMAIL.com',
    } as FirebaseUser;
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user: firebaseUser });

    await expect(signInWithEmail('awannnnnnnnn19@gmail.com', 'password', 'SURVEYOR'))
      .resolves.toEqual({
        id: 'ADM002',
        uid: firebaseUser.uid,
        name: 'Anggriawan Sifa Wahyusesa',
        role: 'admin',
      });
    expect(firebaseMocks.signOut).not.toHaveBeenCalled();
  });

  it('does not provision an Admin profile for a different UID', async () => {
    firebaseMocks.getDoc.mockResolvedValue({ exists: () => false });
    const firebaseUser = {
      uid: 'different-uid',
      email: 'awannnnnnnnn19@gmail.com',
      getIdTokenResult: async () => ({ claims: {} }),
    } as FirebaseUser;

    await expect(loadAuthorizedUser(firebaseUser)).rejects.toThrow('Identitas Admin tidak cocok');
    expect(firebaseMocks.setDoc).not.toHaveBeenCalled();
    expect(firebaseMocks.getDoc).not.toHaveBeenCalled();
  });

  it('explains that an employees document alone does not grant legacy Admin claims', async () => {
    firebaseMocks.getDoc.mockResolvedValue({ exists: () => false });
    const firebaseUser = {
      uid: 'manual-admin-uid',
      email: 'admin@example.com',
      getIdTokenResult: async () => ({ claims: {} }),
    } as FirebaseUser;

    await expect(loadAuthorizedUser(firebaseUser)).rejects.toThrow(
      'dokumen saja belum cukup: jalankan bootstrap:admin',
    );
  });
});
