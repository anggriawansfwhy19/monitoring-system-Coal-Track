import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { afterEach, describe, expect, it } from 'vitest';

const runStorageRulesTests = process.env.RUN_FIREBASE_STORAGE_RULES === 'true' ? describe : describe.skip;
const projectId = 'demo-coaltrack-system';
let app: FirebaseApp | undefined;

async function seedProfile(collection: string, userId: string, profile: Record<string, string | boolean>): Promise<void> {
  const fields = Object.fromEntries(Object.entries(profile).map(([key, value]) => [
    key,
    typeof value === 'boolean' ? { booleanValue: value } : { stringValue: value },
  ]));
  const response = await fetch(
    `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/${collection}/${userId}`,
    {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    },
  );
  if (!response.ok) throw new Error(`Could not seed ${collection}/${userId}: ${await response.text()}`);
}

runStorageRulesTests('Firebase Storage role rules', () => {
  afterEach(async () => {
    if (app) {
      await signOut(getAuth(app));
      await deleteApp(app);
      app = undefined;
    }
  });

  it('allows the shipment owner and Admin to upload and read, while denying other users', async () => {
    app = initializeApp({
      apiKey: 'emulator-api-key',
      authDomain: `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: `${projectId}.firebasestorage.app`,
    }, `storage-rules-${Date.now()}`);
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(getFirestore(app), '127.0.0.1', 8080);
    const storage = getStorage(app);
    connectStorageEmulator(storage, '127.0.0.1', 9199);

    const surveyorEmail = 'storage-surveyor@example.test';
    const adminEmail = 'storage-admin@example.test';
    const otherEmail = 'storage-other@example.test';
    const password = 'emulator-test-password';
    const surveyor = (await createUserWithEmailAndPassword(auth, surveyorEmail, password)).user;
    await seedProfile('users', surveyor.uid, { uid: surveyor.uid, email: surveyorEmail, role: 'surveyor', isActive: true });
    await seedProfile('userDirectory', surveyor.uid, {
      uid: surveyor.uid, name: 'Test Surveyor', npp: 'SURV001', role: 'surveyor', isActive: true,
    });

    const shipmentId = 'storage-rules-test';
    const surveyorPath = `shipments/${surveyor.uid}/${shipmentId}/surveyor-upload`;
    const uploadDocument = (documentId: string) => uploadBytes(
      ref(storage, `shipments/${surveyor.uid}/${shipmentId}/${documentId}`),
      new Uint8Array([37, 80, 68, 70]),
      {
        contentType: 'application/pdf',
        customMetadata: {
          ownerUid: surveyor.uid,
          shipmentId,
          documentId,
          originalFileName: `${documentId}.pdf`,
        },
      },
    );
    await uploadDocument('surveyor-upload');

    await signOut(auth);
    const admin = (await createUserWithEmailAndPassword(auth, adminEmail, password)).user;
    await seedProfile('users', admin.uid, { uid: admin.uid, email: adminEmail, role: 'admin', isActive: true });
    const adminUploadPath = `shipments/${surveyor.uid}/${shipmentId}/admin-upload`;
    await uploadDocument('admin-upload');
    await expect(getDownloadURL(ref(storage, surveyorPath))).resolves.toContain('token=');

    await signOut(auth);
    await createUserWithEmailAndPassword(auth, otherEmail, password);
    await expect(getDownloadURL(ref(storage, surveyorPath))).rejects.toMatchObject({ code: 'storage/unauthorized' });
    await expect(uploadBytes(
      ref(storage, `shipments/${surveyor.uid}/${shipmentId}/other-upload`),
      new Uint8Array([37, 80, 68, 70]),
      {
        contentType: 'application/pdf',
        customMetadata: {
          ownerUid: surveyor.uid,
          shipmentId,
          documentId: 'other-upload',
          originalFileName: 'other-upload.pdf',
        },
      },
    )).rejects.toMatchObject({ code: 'storage/unauthorized' });

    await signOut(auth);
    await signInWithEmailAndPassword(auth, surveyorEmail, password);
    await expect(getDownloadURL(ref(storage, adminUploadPath))).resolves.toContain('token=');
  });
});
