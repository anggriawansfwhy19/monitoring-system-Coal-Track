import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { afterEach, describe, expect, it } from 'vitest';

const runFirestoreRulesTests = process.env.RUN_FIREBASE_FIRESTORE_RULES === 'true' ? describe : describe.skip;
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

runFirestoreRulesTests('Firestore shipment file rules', () => {
  afterEach(async () => {
    if (app) {
      await signOut(getAuth(app));
      await deleteApp(app);
      app = undefined;
    }
  });

  it('allows the active owner to store file chunks and denies reads to another user', async () => {
    app = initializeApp({
      apiKey: 'emulator-api-key',
      authDomain: `${projectId}.firebaseapp.com`,
      projectId,
    }, `shipment-file-rules-${Date.now()}`);
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const firestore = getFirestore(app);
    connectFirestoreEmulator(firestore, '127.0.0.1', 8080);

    const ownerEmail = 'file-owner@example.test';
    const password = 'emulator-test-password';
    const owner = (await createUserWithEmailAndPassword(auth, ownerEmail, password)).user;
    await seedProfile('users', owner.uid, {
      name: 'File Owner', email: ownerEmail, npp: 'FILE001', role: 'surveyor',
    });
    await seedProfile('userDirectory', owner.uid, {
      uid: owner.uid, name: 'File Owner', npp: 'FILE001', role: 'surveyor', isActive: true,
    });

    const shipmentId = 'shipment-file-rules';
    await setDoc(doc(firestore, 'shipments', shipmentId), {
      id: shipmentId,
      fileNumber: 'FILE-001',
      gar: 4000,
      origin: 'Test Origin',
      tugboat: 'Test Tugboat',
      barge: 'Test Barge',
      initialDraftStart: '2026-12-10T08:00',
      finalDraftStart: null,
      cargoLoadingPortKg: null,
      cargoDischargePortKg: null,
      commencedDischarge: null,
      completedDischarge: null,
      subLots: [],
      status: 'Initial Draft',
      remarks: '',
      revisionNote: '',
      createdBy: 'File Owner',
      createdByUid: owner.uid,
      createdAt: '2026-12-10T08:00',
      updatedAt: '2026-12-10T08:00',
      documents: [],
      timeline: [],
      archivedAt: null,
      archivedBy: null,
      archiveReason: null,
    });

    const fileRef = doc(firestore, 'shipmentFiles', 'owner-file');
    const metadata = {
      ownerUid: owner.uid,
      shipmentId,
      documentId: 'document-1',
      fileName: 'report.pdf',
      contentType: 'application/pdf',
      size: 4,
      chunkCount: 1,
      state: 'uploading',
      createdAt: new Date().toISOString(),
    };
    await expect(setDoc(doc(firestore, 'shipmentFiles', 'invalid-file'), {
      ...metadata,
      chunkCount: 21,
    })).rejects.toMatchObject({ code: 'permission-denied' });

    await setDoc(fileRef, metadata);
    await expect(setDoc(doc(fileRef, 'chunks', 'chunk-01'), { index: 0, payload: 'JVBERg==' }))
      .rejects.toMatchObject({ code: 'permission-denied' });
    await setDoc(doc(fileRef, 'chunks', 'chunk-00'), { index: 0, payload: 'JVBERg==' });
    await updateDoc(fileRef, { state: 'ready' });
    const ownerChunk = await getDoc(doc(fileRef, 'chunks', 'chunk-00'));
    expect(ownerChunk.exists()).toBe(true);
    expect(ownerChunk.data()?.payload).toBe('JVBERg==');
    await updateDoc(fileRef, { state: 'deleting' });
    await updateDoc(fileRef, { state: 'deleting' });
    const deletingChunk = await getDoc(doc(fileRef, 'chunks', 'chunk-00'));
    expect(deletingChunk.exists()).toBe(true);
    await deleteDoc(doc(fileRef, 'chunks', 'chunk-00'));
    const removedChunk = await getDoc(doc(fileRef, 'chunks', 'chunk-00'));
    expect(removedChunk.exists()).toBe(false);

    await signOut(auth);
    const otherEmail = 'file-other@example.test';
    const other = (await createUserWithEmailAndPassword(auth, otherEmail, password)).user;
    await seedProfile('users', other.uid, {
      name: 'Other User', email: otherEmail, npp: 'FILE002', role: 'surveyor',
    });
    await seedProfile('userDirectory', other.uid, {
      uid: other.uid, name: 'Other User', npp: 'FILE002', role: 'surveyor', isActive: true,
    });
    await expect(getDoc(fileRef)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(fileRef, 'chunks', 'chunk-00'))).rejects.toMatchObject({ code: 'permission-denied' });
  }, 30000);
});
