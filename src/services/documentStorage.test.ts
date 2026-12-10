// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((reference: unknown, ...parts: string[]) => ({ reference, parts })),
  deleteDoc: vi.fn(),
  doc: vi.fn((reference: unknown, ...parts: string[]) => ({
    id: parts.length ? parts[parts.length - 1] : 'file-1',
    reference,
    parts,
  })),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock('@/services/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => firestoreMocks);

import {
  deleteShipmentDocument,
  getShipmentDocumentBlob,
  uploadPendingShipmentDocuments,
  uploadShipmentDocument,
} from './documentStorage';

describe('shipment document storage in Firestore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.setDoc.mockResolvedValue(undefined);
    firestoreMocks.updateDoc.mockResolvedValue(undefined);
    firestoreMocks.deleteDoc.mockResolvedValue(undefined);
    firestoreMocks.getDoc.mockImplementation(async (reference: { parts: string[] }) => ({
      exists: () => true,
      data: () => reference.parts[0] === 'chunks'
        ? { index: 0, payload: 'JVBERg==' }
        : { state: 'ready', contentType: 'application/pdf', size: 4, chunkCount: 1 },
      ref: { id: 'chunk-00' },
    }));
  });

  it('splits uploaded file bytes into private Firestore chunks and marks the file ready', async () => {
    const file = new File(['%PDF'], 'report.pdf', { type: 'application/pdf' });

    await expect(uploadShipmentDocument(file, 'owner-1', 'shipment-1', 'doc-1'))
      .resolves.toBe('firestore-files/file-1');
    expect(firestoreMocks.setDoc).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ id: 'file-1' }),
      expect.objectContaining({
        ownerUid: 'owner-1',
        shipmentId: 'shipment-1',
        documentId: 'doc-1',
        fileName: 'report.pdf',
        contentType: 'application/pdf',
        size: 4,
        chunkCount: 1,
        state: 'uploading',
      }),
    );
    expect(firestoreMocks.setDoc).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ parts: expect.arrayContaining(['chunks', 'chunk-00']) }),
      { index: 0, payload: 'JVBERg==' },
    );
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'file-1' }),
      { state: 'ready' },
    );
  });

  it('splits larger files into multiple chunks smaller than the Firestore document limit', async () => {
    const file = new File([new Uint8Array(512 * 1024 + 1)], 'large.pdf', { type: 'application/pdf' });

    await uploadShipmentDocument(file, 'owner-1', 'shipment-1', 'doc-large');

    expect(firestoreMocks.setDoc).toHaveBeenCalledTimes(3);
    expect(firestoreMocks.setDoc.mock.calls[1][1]).toMatchObject({ index: 0 });
    expect(firestoreMocks.setDoc.mock.calls[2][1]).toMatchObject({ index: 1 });
    expect((firestoreMocks.setDoc.mock.calls[1][1] as { payload: string }).payload.length).toBeLessThan(700000);
    expect((firestoreMocks.setDoc.mock.calls[2][1] as { payload: string }).payload.length).toBe(4);
  });

  it('adds Firestore paths only to newly selected shipment documents', async () => {
    const file = new File(['doc bytes'], 'report.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const result = await uploadPendingShipmentDocuments([
      { id: 'new-doc', type: 'COA', fileName: file.name, extension: 'docx' },
      { id: 'old-doc', type: 'BAST_SIGNED', fileName: 'old.pdf', extension: 'pdf' },
    ], new Map([['new-doc', file]]), 'owner-1', 'shipment-1');

    expect(result.documents[0].storagePath).toBe('firestore-files/file-1');
    expect(result.documents[1].storagePath).toBeUndefined();
    expect(result.uploadedPaths).toEqual(['firestore-files/file-1']);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'file-1' }),
      { state: 'ready' },
    );
  });

  it('reconstructs the uploaded document from Firestore chunks', async () => {
    const blob = await getShipmentDocumentBlob('firestore-files/file-1');

    await expect(blob.text()).resolves.toBe('%PDF');
    expect(blob.type).toBe('application/pdf');
    expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid stored paths and incomplete chunk data', async () => {
    await expect(getShipmentDocumentBlob('shipments/owner-1/shipment-1/doc-1'))
      .rejects.toThrow('Pilih ulang dan unggah file agar tersimpan di Firestore.');
    await expect(getShipmentDocumentBlob('shipmentFiles/other/file'))
      .rejects.toThrow('Lokasi dokumen tidak valid.');
    firestoreMocks.getDoc
      .mockImplementationOnce(async () => ({
        exists: () => true,
        data: () => ({ state: 'ready', contentType: 'application/pdf', size: 4, chunkCount: 1 }),
      }))
      .mockImplementationOnce(async () => ({ exists: () => false }));
    await expect(getShipmentDocumentBlob('firestore-files/file-1'))
      .rejects.toThrow('Dokumen tersimpan tidak lengkap. Unggah ulang dokumen.');
  });

  it('deletes chunks before leaving the Firestore file metadata as a tombstone', async () => {
    await deleteShipmentDocument('firestore-files/file-1');

    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'file-1' }),
      { state: 'deleting' },
    );
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith({ id: 'chunk-00' });
  });

  it('rejects invalid files before writing to Firestore', async () => {
    await expect(uploadShipmentDocument(
      new File(['bad'], 'report.exe', { type: 'application/octet-stream' }),
      'owner-1',
      'shipment-1',
      'doc-1',
    )).rejects.toThrow('Format file harus PDF, DOC, atau DOCX.');
    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
  });
});
