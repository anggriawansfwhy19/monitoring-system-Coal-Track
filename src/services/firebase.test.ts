import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firebaseMocks = vi.hoisted(() => ({
  connectAuthEmulator: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  connectStorageEmulator: vi.fn(),
  getApp: vi.fn(() => ({})),
  getApps: vi.fn(() => []),
  getAuth: vi.fn(() => ({})),
  getFirestore: vi.fn(() => ({})),
  getStorage: vi.fn(() => ({})),
  initializeApp: vi.fn(() => ({})),
}));

vi.mock('firebase/app', () => ({
  getApp: firebaseMocks.getApp,
  getApps: firebaseMocks.getApps,
  initializeApp: firebaseMocks.initializeApp,
}));

vi.mock('firebase/auth', () => ({
  connectAuthEmulator: firebaseMocks.connectAuthEmulator,
  getAuth: firebaseMocks.getAuth,
}));

vi.mock('firebase/firestore', () => ({
  connectFirestoreEmulator: firebaseMocks.connectFirestoreEmulator,
  getFirestore: firebaseMocks.getFirestore,
}));

vi.mock('firebase/storage', () => ({
  connectStorageEmulator: firebaseMocks.connectStorageEmulator,
  getStorage: firebaseMocks.getStorage,
}));

describe('Firebase emulator configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'test-api-key');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'test.firebaseapp.com');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'test-project');
    vi.stubEnv('VITE_FIREBASE_APP_ID', 'test-app-id');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('does not connect production builds to emulators even when the flag is enabled', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_USE_FIREBASE_EMULATORS', 'true');

    const { useFirebaseEmulators } = await import('./firebase');

    expect(useFirebaseEmulators).toBe(false);
    expect(firebaseMocks.connectAuthEmulator).not.toHaveBeenCalled();
    expect(firebaseMocks.connectFirestoreEmulator).not.toHaveBeenCalled();
    expect(firebaseMocks.connectStorageEmulator).not.toHaveBeenCalled();
  });

  it('connects development builds to emulators only when enabled', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_USE_FIREBASE_EMULATORS', 'true');

    const { useFirebaseEmulators } = await import('./firebase');

    expect(useFirebaseEmulators).toBe(true);
    expect(firebaseMocks.connectAuthEmulator).toHaveBeenCalledWith(
      expect.anything(),
      'http://127.0.0.1:9099',
      { disableWarnings: true },
    );
    expect(firebaseMocks.connectFirestoreEmulator).toHaveBeenCalledWith(
      expect.anything(),
      '127.0.0.1',
      8080,
    );
    expect(firebaseMocks.connectStorageEmulator).toHaveBeenCalledWith(
      expect.anything(),
      '127.0.0.1',
      9199,
    );
  });
});
